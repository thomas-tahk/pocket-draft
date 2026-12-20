import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { encodeDeck } from '../src/share/deckCode';

// Draft screen, round 4: Abandon reachable past an enlarged card, one enlarged card at a time, layered Escape,
// the tray costs the offers only the room that is really short, a click meant for an old pack picks nothing,
// the drafted-types label, a mouse that rested on "Start draft", the tray's wheel, a visible ex sheen.

const CDN = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350"><rect width="250" height="350" fill="#f4f1e6"/></svg>`;
const KEY = 'pocket-draft-v0.4';
const offers = (page: Page) => page.locator('.offer-grid button');
const box = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;
type B = { x: number; y: number; width: number; height: number };
const overlaps = (a: B, b: B) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
const centre = (b: B) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

async function startDraft(page: Page, size?: { width: number; height: number }) {
  await page.route(CDN, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }));
  if (size) await page.setViewportSize(size);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start draft' }).click();
  await expect(offers(page)).toHaveCount(5);
}
async function pickOne(page: Page) {
  await offers(page).first().click();
  await expect(page.getByText('Pack 2 / 20')).toBeVisible();
}
async function grow(page: Page, n: number) {
  const b = await box(offers(page).nth(n));
  await page.mouse.move(centre(b).x, centre(b).y, { steps: 4 });
  await expect(offers(page).nth(n)).toHaveAttribute('data-grown', 'true');
}

test.describe('desktop', () => {
  test.use({ isMobile: false, hasTouch: false });

  for (const vp of [{ width: 1440, height: 790 }, { width: 1280, height: 600 }, { width: 1024, height: 768 }]) {
    test(`Abandon draft opens its dialog after hovering the last card, and no enlarged card covers it at ${vp.width}x${vp.height}`, async ({ page }) => {
      await startDraft(page, vp);
      const abandon = page.getByRole('button', { name: 'Abandon draft' });
      for (let i = 0; i < 5; i++) {
        await grow(page, i);
        expect(overlaps(await box(offers(page).nth(i)), await box(abandon)), `enlarged offer ${i} over Abandon`).toBe(false);
        const heading = await box(page.locator('.offer-heading'));
        expect((await box(offers(page).nth(i))).y, `enlarged offer ${i} over the heading`).toBeGreaterThanOrEqual(heading.y + heading.height - 1);
      }
      await grow(page, 4);
      const a = centre(await box(abandon));
      await page.mouse.move(a.x, a.y, { steps: 12 }); // the straight path from the last card
      await page.mouse.click(a.x, a.y);
      await expect(page.getByTestId('abandon-confirm')).toBeVisible();
      await expect(page.getByText('Pack 1 / 20')).toBeVisible();
    });
  }

  for (const vp of [{ width: 768, height: 1024 }, { width: 811, height: 900 }, { width: 390, height: 844 }]) {
    test(`up to a portrait tablet the offers are three over two, all on screen, at least 110px, Abandon below at ${vp.width}x${vp.height}`, async ({ page }) => {
      await startDraft(page, vp);
      const bs = await Promise.all((await offers(page).all()).map(box));
      expect(bs[0].width).toBeGreaterThanOrEqual(110);
      expect(Math.abs(bs[0].y - bs[2].y)).toBeLessThan(2);
      expect(bs[3].y).toBeGreaterThan(bs[0].y + bs[0].height - 2);
      const last = Math.max(...bs.map((b) => b.y + b.height));
      const abandon = await box(page.getByRole('button', { name: 'Abandon draft' }));
      expect(abandon.y, 'Abandon below the cards').toBeGreaterThanOrEqual(last);
      expect(abandon.y + abandon.height, 'no scrolling needed').toBeLessThanOrEqual(vp.height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width);
    });
  }

  test('only one offer is ever enlarged, with the keyboard first or the mouse first', async ({ page }) => {
    await startDraft(page, { width: 1280, height: 800 });
    await offers(page).nth(0).focus();
    await page.keyboard.press('Tab');
    await expect(offers(page).nth(1)).toHaveAttribute('data-grown', 'true');
    await grow(page, 3);
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(1);
    await expect(offers(page).nth(3)).toHaveAttribute('data-grown', 'true');
    // Mouse first, then the keyboard.
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(1);
    await page.keyboard.press('Tab');
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(1);
  });

  test('tabbing to the card the mouse already enlarged does not move it, even against the window edge', async ({ page }) => {
    await startDraft(page, { width: 600, height: 800 });
    await grow(page, 0);
    await page.waitForTimeout(250);
    const before = await box(offers(page).first());
    await page.getByRole('button', { name: /^Drafted/ }).focus(); // the control just before the first offer
    await page.keyboard.press('Tab');
    await expect(offers(page).first()).toBeFocused();
    await page.waitForTimeout(250);
    const after = await box(offers(page).first());
    expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
  });

  test('Escape closes one layer at a time: the enlarged card, then the tray; the dialog still closes after a click behind it', async ({ page }) => {
    await startDraft(page, { width: 1280, height: 800 });
    await pickOne(page);
    const tray = page.getByTestId('drafted-panel');
    await page.getByRole('button', { name: /^Drafted/ }).click();
    await expect(tray).toBeVisible();
    await grow(page, 2);
    await page.keyboard.press('Escape');
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(0);
    await expect(tray, 'the first Escape leaves the tray').toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tray).toBeHidden();
    // A tray card's preview is a layer too.
    await page.getByRole('button', { name: /^Drafted/ }).click();
    const tile = tray.locator('.tile-sm').first();
    const t = centre(await box(tile));
    await page.mouse.move(t.x, t.y, { steps: 4 });
    await expect(page.getByTestId('card-preview')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('card-preview')).toBeHidden();
    await expect(tray).toBeVisible();
    // The dialog: click the page behind it, Escape still closes it.
    await page.getByRole('button', { name: 'Abandon draft' }).click();
    const dialog = page.getByTestId('abandon-confirm');
    await expect(dialog).toBeVisible();
    await page.mouse.click(700, 300);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(tray).toBeVisible();
  });

  test('a resting mouse where "Start draft" was enlarges nothing until it moves', async ({ page }) => {
    await page.route(CDN, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    const start = page.getByRole('button', { name: 'Start draft' });
    const s = centre(await box(start));
    await page.mouse.move(s.x, s.y, { steps: 3 });
    await start.click();
    await expect(offers(page)).toHaveCount(5);
    await page.waitForTimeout(500);
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(0);
    await page.mouse.move(s.x + 20, s.y + 20, { steps: 4 });
    await page.waitForTimeout(400);
    // moved: whichever card is under it (if any) may now enlarge, and nothing is stuck
    expect(await page.locator('.offer-grid [data-grown]').count()).toBeLessThanOrEqual(1);
  });

  for (const vp of [{ width: 1440, height: 790 }, { width: 1280, height: 800 }]) {
    test(`opening the tray keeps the offers at their closed width at ${vp.width}x${vp.height}`, async ({ page }) => {
      await startDraft(page, vp);
      await pickOne(page);
      await page.mouse.move(2, 2);
      const closed = (await box(offers(page).first())).width;
      await page.getByRole('button', { name: /^Drafted/ }).click();
      const open = (await box(offers(page).first())).width;
      expect(open, 'width with the tray open').toBeCloseTo(closed, 0);
      const tray = await box(page.getByTestId('drafted-panel'));
      for (const o of await offers(page).all()) expect(overlaps(tray, await box(o))).toBe(false);
    });
  }

  test('in a short window the offers shrink only when the room runs out, never under 140px, and the tray never covers them', async ({ page }) => {
    await startDraft(page, { width: 1280, height: 560 });
    await pickOne(page);
    await page.mouse.move(2, 2);
    await page.getByRole('button', { name: /^Drafted/ }).click();
    expect((await box(offers(page).first())).width).toBeGreaterThanOrEqual(139);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const tray = await box(page.getByTestId('drafted-panel'));
    for (const [i, o] of (await Promise.all((await offers(page).all()).map(box))).entries()) expect(overlaps(tray, o), `tray covers offer ${i}`).toBe(false);
  });

  test('a plain mouse wheel over the tray scrolls its row sideways', async ({ page }) => {
    await startDraft(page, { width: 1280, height: 800 });
    for (let i = 2; i <= 19; i++) {
      await offers(page).first().click();
      await expect(page.getByText(`Pack ${i} / 20`)).toBeVisible();
    }
    await page.getByRole('button', { name: /^Drafted/ }).click();
    const row = page.locator('.drafted-row');
    const r = centre(await box(row));
    await page.mouse.move(r.x, r.y);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => row.evaluate((e) => e.scrollLeft)).toBeGreaterThan(100);
  });

  test('the ex sheen sweeps on hover, and is off under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await startDraft(page, { width: 1280, height: 800 });
    // any ex tile: look through a few packs
    let ex = page.locator('.offer-grid [data-ex="true"]');
    for (let i = 0; i < 19 && (await ex.count()) === 0; i++) {
      await offers(page).first().click();
      await expect(page.getByText(`Pack ${i + 2} / 20`)).toBeVisible();
      ex = page.locator('.offer-grid [data-ex="true"]');
    }
    test.skip((await ex.count()) === 0, 'no ex card was offered');
    const tile = ex.first();
    const t = centre(await box(tile));
    await page.mouse.move(2, 2);
    const sheen = () => tile.evaluate((e) => { const s = getComputedStyle(e, '::after'); return { name: s.animationName, opacity: s.opacity }; });
    await page.mouse.move(t.x, t.y, { steps: 3 });
    expect(await sheen()).toEqual({ name: 'ex-sheen', opacity: '1' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.mouse.move(2, 2);
    await page.mouse.move(t.x, t.y, { steps: 3 });
    expect((await sheen()).name).toBe('none');
  });

  test('the enlarge delay is short, and the move is animated only without reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await startDraft(page, { width: 1280, height: 800 });
    const tile = offers(page).nth(2);
    const t = centre(await box(tile));
    await page.mouse.move(2, 2);
    await page.mouse.move(t.x, t.y, { steps: 3 });
    await page.waitForTimeout(450);
    expect(await tile.getAttribute('data-grown'), 'grown within 450ms, no retrying').toBe('true');
    expect(await tile.evaluate((e) => getComputedStyle(e).transitionDuration)).toBe('0.12s');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await tile.evaluate((e) => getComputedStyle(e).transitionDuration)).toBe('0s');
  });

  test('a click on a card the next pack offers again does not draft it twice', async ({ page }) => {
    await page.addInitScript(() => (Math.random = () => 0.5)); // every pack is the same cards, minus the picked name
    await startDraft(page, { width: 1280, height: 800 });
    const before = await offers(page).evaluateAll((els) => els.map((e) => e.getAttribute('title')));
    await offers(page).evaluateAll((els) => els.forEach((e) => (e as HTMLElement).click())); // one of them is offered again
    await expect(page.getByText('Pack 2 / 20')).toBeVisible();
    const after = await offers(page).evaluateAll((els) => els.map((e) => e.getAttribute('title')));
    expect(after.filter((t) => before.includes(t)).length, 'the next pack repeats cards of the last').toBeGreaterThan(0);
    const picks = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).state.pickIds.length, KEY);
    expect(picks).toBe(1);
  });
});

// ---- a fixed draft: no luck involved ----
const TRAINERS = ['A1-216', 'A1-217', 'A1-218', 'A1-219', 'A1-220', 'A1-221', 'A1-222', 'A1-223', 'A1-224', 'A1-225'];
const COLORLESS = ['A1-198', 'A1-204', 'A1-211', 'A2a-069', 'A3a-059'];
async function atDeckbuild(page: Page, ids: string[]) {
  const pickIds = ids.flatMap((i) => [i, i]);
  await page.addInitScript(
    ([k, p]) => {
      if (localStorage.getItem(k)) return;
      localStorage.setItem(k, JSON.stringify({ version: 2, state: { pickIds: p, offerIds: [], packOffers: [], shopPurchasedIds: [], shopFinalized: true, deck: {}, deckFinalized: false, history: [], run: null } }));
    },
    [KEY, pickIds] as const,
  );
  await page.route(CDN, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
}

test.describe('deckbuild types', () => {
  test.use({ isMobile: false, hasTouch: false });

  test('20 Trainers drafted: "Types you drafted" says Trainers only, never Colorless only or none yet', async ({ page }) => {
    await atDeckbuild(page, TRAINERS);
    const tally = page.getByTestId('types-so-far');
    await expect(tally).toContainText('Types you drafted');
    await expect(tally).toContainText('Trainers only');
    await expect(tally).not.toContainText('Colorless only');
    await expect(tally).not.toContainText('none yet');
  });

  test('20 Colorless Pokémon and Trainers drafted: the energy summary says Colorless and the tally says Colorless only', async ({ page }) => {
    await atDeckbuild(page, [...COLORLESS, ...TRAINERS.slice(0, 5)]);
    await expect(page.getByTestId('types-so-far')).toContainText('Colorless only');
    const add = page.locator('.shelf-grid > *').filter({ has: page.locator('[data-type="Colorless"]') }).locator('button[aria-label^="+ Add"]').first();
    await add.click();
    await expect(page.getByTestId('energy-summary')).toHaveAttribute('aria-label', /^Energy Zone: Colorless\. Choose$/);
  });
});

test.describe('phone: scroll padding matches the sticky header', () => {
  const padding = (page: Page) => page.evaluate(() => ({ pad: parseFloat(document.documentElement.style.scrollPaddingTop || '0'), head: document.querySelector('.screen-header')!.getBoundingClientRect().height }));

  test('the Shop and the shared deck keep keyboard focus out from under the header', async ({ page }) => {
    await page.route(CDN, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }));
    await page.addInitScript(
      ([k, p]) => {
        if (localStorage.getItem(k)) return;
        localStorage.setItem(k, JSON.stringify({ version: 2, state: { pickIds: p, offerIds: [], packOffers: [], shopPurchasedIds: [], shopFinalized: false, deck: {}, deckFinalized: false, history: [], run: null } }));
      },
      [KEY, TRAINERS.concat(COLORLESS, COLORLESS, TRAINERS.slice(0, 5)).slice(0, 20)] as const,
    );
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
    const shop = await padding(page);
    expect(shop.pad, 'Shop scroll padding').toBeGreaterThanOrEqual(shop.head);
    const ids = (JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as { id: string }[]).slice(0, 10);
    await page.goto(`/?deck=${encodeURIComponent(encodeDeck(Object.fromEntries(ids.map((c) => [c.id, 2]))))}`);
    await expect(page.getByRole('heading', { name: 'Shared deck' })).toBeVisible();
    const shared = await padding(page);
    expect(shared.pad, 'shared deck scroll padding').toBeGreaterThanOrEqual(shared.head);
  });
});
