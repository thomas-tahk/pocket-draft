import { test, expect, type Page } from '@playwright/test';
import { draftTwenty } from './helpers/draft';

// Draft screen, round 3: offer sizes in short windows, a 19-card tray that scrolls, one Escape per layer,
// readable minimum previews for every small card, plain-word energy labels.

const CDN = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350"><rect width="250" height="350" fill="#f4f1e6"/></svg>`;
const offers = (page: Page) => page.locator('.offer-grid button');
const box = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;
const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

async function stub(page: Page) {
  await page.route(CDN, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }));
}
async function startDraft(page: Page) {
  await stub(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start draft' }).click();
  await expect(offers(page)).toHaveCount(5);
}
async function pick(page: Page, n: number) {
  for (let i = 1; i <= n; i++) {
    await offers(page).first().click();
    await expect(page.getByText(`Pack ${i + 1} / 20`)).toBeVisible();
  }
}

test.describe('desktop', () => {
  test.use({ isMobile: false, hasTouch: false });

  for (const vp of [
    { width: 1280, height: 600 },
    { width: 1280, height: 680 },
    { width: 1440, height: 790 },
    { width: 844, height: 390 },
  ]) {
    test(`offers keep a readable width at ${vp.width}x${vp.height}`, async ({ page }, info) => {
      await page.setViewportSize(vp);
      await startDraft(page);
      const widths = await Promise.all((await offers(page).all()).map(async (o) => (await box(o)).width));
      info.annotations.push({ type: 'offer-width', description: `${vp.width}x${vp.height}: ${widths.map(Math.round).join(',')}` });
      console.log(`OFFER-WIDTH ${vp.width}x${vp.height}: ${widths.map(Math.round).join(',')}`);
      for (const w of widths) expect(w).toBeGreaterThanOrEqual(139);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll').toBe(true);
      // The page scrolls when the window is too short; every card is reachable.
      await offers(page).last().scrollIntoViewIfNeeded();
      await expect(offers(page).last()).toBeInViewport();
    });
  }

  test('19 drafted cards stay full width in the tray, which scrolls sideways; its cards take focus', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    await pick(page, 19);
    await page.getByRole('button', { name: /^Drafted \(19\)/ }).click();
    const row = page.locator('.drafted-row');
    await expect(row.locator('> *')).toHaveCount(19);
    const widths = await row.locator('> *').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    for (const w of widths) expect(w, 'tray tile width').toBeGreaterThanOrEqual(83);
    expect(await row.evaluate((e) => e.scrollWidth > e.clientWidth + 100), 'the row really overflows').toBe(true);
    await row.evaluate((e) => (e.scrollLeft = e.scrollWidth));
    expect(await row.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0);
    // Cards are focus stops, and focus by keyboard previews at a readable size beside the card.
    await page.mouse.move(2, 2);
    await page.keyboard.press('Shift');
    const last = row.locator('> *').last();
    await last.focus();
    await expect(last).toBeFocused();
    const preview = page.getByTestId('card-preview');
    await expect(preview).toBeVisible();
    const p = await box(preview);
    expect(p.width).toBeGreaterThanOrEqual(280);
    expect(overlaps(p, await box(last)), 'preview over its tray card').toBe(false);
    await page.screenshot({ path: 'verify-evidence/draft-front/tray-19-1280x800.png' });
  });

  test('a hovered tray card previews at a readable width', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    await pick(page, 2);
    await page.getByRole('button', { name: /^Drafted/ }).click();
    const tile = page.locator('.drafted-row > *').first();
    const t = await box(tile);
    await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 4 });
    const preview = page.getByTestId('card-preview');
    await expect(preview).toBeVisible();
    const p = await box(preview);
    expect(p.width).toBeGreaterThanOrEqual(280);
    expect(overlaps(p, t)).toBe(false);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.y + p.height).toBeLessThanOrEqual(800);
  });

  test('one Escape closes one thing: the Abandon dialog first, then the tray', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    const toggle = page.getByRole('button', { name: /^Drafted/ });
    await toggle.click();
    const tray = page.getByTestId('drafted-panel');
    await expect(tray).toBeVisible();
    await page.getByRole('button', { name: 'Abandon draft' }).click();
    const dialog = page.getByTestId('abandon-confirm');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(tray, 'the tray stays open for the first Escape').toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tray).toBeHidden();
  });

  test('a Gauntlet card previews at a readable width', async ({ page }) => {
    await stub(page);
    await page.goto('/');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Start Gauntlet' }).click();
    await page.getByRole('button', { name: /Grass Starter/ }).click();
    const face = page.locator('#g-starter-list .g-face .tile-sm').first();
    const t = await box(face);
    await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 4 });
    const preview = page.getByTestId('card-preview');
    await expect(preview).toBeVisible();
    const p = await box(preview);
    expect(p.width).toBeGreaterThanOrEqual(280);
    expect(overlaps(p, t)).toBe(false);
    expect(p.x + p.width).toBeLessThanOrEqual(1280);
  });
});

async function toDeckbuild(page: Page, vp: { width: number; height: number }) {
  await page.setViewportSize(vp);
  await startDraft(page);
  await draftTwenty(page);
  await page.getByRole('button', { name: 'Skip shop' }).click();
  await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
}

test.describe('desktop deckbuild', () => {
  test.use({ isMobile: false, hasTouch: false });

  test('a deck-panel card previews at a readable width; the summary says Choose, then Change', async ({ page }) => {
    test.setTimeout(150_000);
    await toDeckbuild(page, { width: 1280, height: 800 });
    const summary = page.getByTestId('energy-summary');
    await expect(summary).toContainText('Choose');
    await expect(summary).not.toContainText('Change');
    await expect(page.getByTestId('types-so-far')).toContainText('Your types so far');
    await page.getByTestId('energy-picker').getByRole('button', { name: 'Fire', exact: true }).click();
    await expect(summary).toContainText('Change');
    await page.locator('button[aria-label^="+ Add"]').first().click();
    const tile = page.locator('.screen-aside .tile-sm').first();
    const t = await box(tile);
    await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 4 });
    const preview = page.getByTestId('card-preview');
    await expect(preview).toBeVisible();
    const p = await box(preview);
    expect(p.width).toBeGreaterThanOrEqual(280);
    expect(overlaps(p, t)).toBe(false);
  });

  test('a deck with only Colorless or Trainer cards says Colorless, and the tally says so too', async ({ page }) => {
    test.setTimeout(150_000);
    await stub(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    for (let pack = 1; pack <= 20; pack++) {
      await expect(page.getByText(`Pack ${pack} / 20`)).toBeVisible();
      await expect(offers(page)).toHaveCount(5);
      const plain = offers(page).and(page.locator('[data-type="Colorless"], [data-type="Trainer"]'));
      await ((await plain.count()) > 0 ? plain.first() : offers(page).first()).click();
    }
    await page.getByRole('button', { name: 'Skip shop' }).click();
    await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
    const summary = page.getByTestId('energy-summary');
    const adds = page.locator('.shelf-grid > *').filter({ has: page.locator('[data-type="Trainer"], [data-type="Colorless"]') }).locator('button[aria-label^="+ Add"]');
    test.skip((await adds.count()) === 0, 'this draft offered no Trainer or Colorless card');
    await adds.first().click(); // no zone choice was made: read the summary before touching any chip
    await expect(summary).toHaveAttribute('aria-label', /^Energy Zone: Colorless\. Choose$/);
    await expect(page.getByTestId('types-so-far')).toContainText('Colorless only');
  });
});

test('phone draft: "Choose a card" is a visible heading and Abandon is not above the cards', async ({ page }) => {
  await startDraft(page);
  const heading = page.getByRole('heading', { name: 'Choose a card' });
  await expect(heading).toBeVisible();
  const h = await box(heading);
  const first = await box(offers(page).first());
  expect(h.y + h.height).toBeLessThanOrEqual(first.y);
  const ab = await box(page.getByRole('button', { name: 'Abandon draft' }));
  expect(ab.y, 'Abandon sits below the cards').toBeGreaterThan(first.y + first.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('phone draft with the tray open: nothing shows through or from under the panel', async ({ page }) => {
  test.setTimeout(120_000);
  await startDraft(page);
  await pick(page, 6);
  await page.getByRole('button', { name: /^Drafted/ }).click();
  const panel = page.getByTestId('drafted-panel');
  await expect(panel).toBeVisible();
  const pb = await box(panel);
  const ab = await box(page.getByRole('button', { name: 'Abandon draft' }));
  if (overlaps(pb, ab)) {
    const top = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('#drafted-panel'), [ab.x + ab.width / 2, Math.max(ab.y, pb.y) + 2]);
    expect(top, 'the panel is on top of Abandon').toBe(true);
  }
  // No part of the Abandon button peeks out beside or under the panel's edge.
  const edge = await page.evaluate(([bottom]) => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Abandon draft')!;
    const r = btn.getBoundingClientRect();
    return r.top < bottom && r.bottom > bottom;
  }, [pb.y + pb.height]);
  expect(edge, 'Abandon straddles the panel edge').toBe(false);
  await page.screenshot({ path: 'verify-evidence/draft-front/phone-tray-open.png' });
});
