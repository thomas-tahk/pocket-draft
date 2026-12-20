import { test, expect, type Page } from '@playwright/test';

// Draft screen, round 5: the Abandon dialog is never covered by an enlarged card, Escape holds with a resting mouse,
// the open tray does not move the offers, Tab right after a hover, Ctrl+wheel, and the guards that stayed green.

const CDN = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350"><rect width="250" height="350" fill="#f4f1e6"/></svg>`;
const KEY = 'pocket-draft-v0.4';
const offers = (page: Page) => page.locator('.offer-grid button');
const box = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;
type B = { x: number; y: number; width: number; height: number };
const overlaps = (a: B, b: B) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
const centre = (b: B) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const toggle = (page: Page) => page.getByRole('button', { name: /^Drafted/ });

async function startDraft(page: Page, size: { width: number; height: number }) {
  await page.route(CDN, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }));
  await page.setViewportSize(size);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start draft' }).click();
  await expect(offers(page)).toHaveCount(5);
}
async function grow(page: Page, n: number) {
  // An open tray covers the page's bottom edge: scroll to the end, where the page keeps the offers clear of it.
  if (await page.getByTestId('drafted-panel').isVisible()) await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await offers(page).nth(n).scrollIntoViewIfNeeded();
  const c = centre(await box(offers(page).nth(n)));
  await page.mouse.move(c.x, c.y, { steps: 4 });
  await expect(offers(page).nth(n)).toHaveAttribute('data-grown', 'true');
}
// Move onto a point of offer n that nothing else covers (the header or the dialog may hide its middle). False if no such point.
async function hoverVisible(page: Page, n: number) {
  const b = await box(offers(page).nth(n));
  for (const fy of [0.5, 0.7, 0.85, 0.3, 0.15, 0.95]) {
    for (const fx of [0.5, 0.2, 0.8]) {
      const x = b.x + b.width * fx, y = b.y + b.height * fy;
      const hit = await page.evaluate(({ x, y, n }) => document.elementFromPoint(x, y)?.closest('.offer-grid button') === document.querySelectorAll('.offer-grid button')[n], { x, y, n });
      if (!hit) continue;
      await page.mouse.move(x, y, { steps: 4 });
      // The very first draft of a cold dev server can be slow to hydrate: nudge the mouse and look again.
      await expect(async () => {
        await page.mouse.move(x + 4, y + 4, { steps: 2 });
        await page.mouse.move(x, y, { steps: 2 });
        await expect(offers(page).nth(n)).toHaveAttribute('data-grown', 'true', { timeout: 1500 });
      }).toPass({ timeout: 15_000 });
      return true;
    }
  }
  return false;
}
const picks = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{"state":{"pickIds":[]}}').state.pickIds.length, KEY);

test.describe('desktop', () => {
  test.use({ isMobile: false, hasTouch: false });

  const SIZES = [
    { width: 1440, height: 790 },
    { width: 1280, height: 680 },
    { width: 1280, height: 600 },
    { width: 1280, height: 560 },
    { width: 844, height: 390 },
  ];
  for (const vp of SIZES) {
    for (const trayOpen of [false, true]) {
      test(`an enlarged card never covers the Abandon dialog or catches its clicks, tray ${trayOpen ? 'open' : 'closed'}, ${vp.width}x${vp.height}`, async ({ page }) => {
        test.setTimeout(120_000);
        for (const [button, card] of [['cancel', 3], ['cancel', 4], ['ok', 3], ['ok', 4]] as const) {
          await startDraft(page, vp);
          if (trayOpen) await toggle(page).click();
          await page.getByRole('button', { name: 'Abandon draft' }).click();
          const dialog = page.getByTestId('abandon-confirm');
          await expect(dialog).toBeVisible();
          const d = await box(dialog);
          expect(d.x, 'dialog inside the window').toBeGreaterThanOrEqual(0);
          expect(d.x + d.width).toBeLessThanOrEqual(vp.width);
          expect(d.y).toBeGreaterThanOrEqual(0);
          expect(d.y + d.height).toBeLessThanOrEqual(vp.height);
          if (trayOpen) await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          const hovered = await hoverVisible(page, card);
          expect(hovered || vp.height < 400, `no point of card ${card} to rest on at ${vp.width}x${vp.height}`).toBe(true);
          const target = page.getByTestId(`abandon-${button}`);
          const t = centre(await box(target));
          const top = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-testid^="abandon-"]')?.getAttribute('data-testid') ?? 'covered', t);
          expect(top, `${button} button covered by enlarged card ${card}`).toBe(`abandon-${button}`);
          await page.mouse.move(t.x, t.y, { steps: 12 });
          await page.mouse.click(t.x, t.y);
          if (button === 'cancel') {
            await expect(dialog).toBeHidden();
            await expect(page.getByText('Pack 1 / 20')).toBeVisible();
          } else {
            await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible();
          }
          expect(await picks(page), `a card was drafted (${button}, card ${card})`).toBe(0);
          await page.evaluate(() => localStorage.clear());
        }
      });
    }
  }

  test('Escape with a resting mouse: the card stays closed, the second Escape closes the tray, a mouse move enlarges again', async ({ page }) => {
    await startDraft(page, { width: 1280, height: 800 });
    await toggle(page).click();
    const rest = centre(await box(offers(page).nth(2))); // where grow() puts the mouse: the card's resting centre
    await grow(page, 2);
    await page.keyboard.press('Escape');
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(0);
    await page.mouse.move(rest.x, rest.y); // the browser re-sends the pointer's position: same spot, no movement
    await page.waitForTimeout(600);
    await expect(page.locator('.offer-grid [data-grown]'), 'the resting mouse enlarged it again').toHaveCount(0);
    await expect(page.getByTestId('drafted-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('drafted-panel')).toBeHidden();
    await grow(page, 3);
  });

  test('Escape on a Shop preview stays closed under a resting mouse, and a move brings it back', async ({ page }) => {
    await page.route(CDN, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }));
    const ids = ['A1-216', 'A1-217', 'A1-218', 'A1-219', 'A1-220', 'A1-221', 'A1-222', 'A1-223', 'A1-224', 'A1-225'].flatMap((i) => [i, i]);
    await page.addInitScript(
      ([k, p]) => {
        if (localStorage.getItem(k)) return;
        localStorage.setItem(k, JSON.stringify({ version: 2, state: { pickIds: p, offerIds: [], packOffers: [], shopPurchasedIds: [], shopFinalized: false, deck: {}, deckFinalized: false, history: [], run: null } }));
      },
      [KEY, ids] as const,
    );
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
    const tile = page.locator('.shelf-cell .tile-lg').first();
    const c = centre(await box(tile));
    await page.mouse.move(c.x, c.y, { steps: 3 });
    const preview = page.getByTestId('card-preview');
    await expect(preview).toBeVisible();
    await page.keyboard.press('Shift');
    await page.locator('.shelf-cell button[aria-label^="+ Add"]').first().focus();
    await expect(preview).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(preview).toHaveCount(0);
    await page.mouse.move(c.x, c.y); // a browser re-sends the pointer's position after the layout changed: same spot, no movement
    await page.waitForTimeout(600);
    await expect(preview, 'the resting mouse brought the preview back').toHaveCount(0);
    await page.mouse.move(c.x + 12, c.y + 12, { steps: 3 });
    await expect(preview).toBeVisible();
  });

  for (const vp of [{ width: 1440, height: 790 }, { width: 1280, height: 800 }, { width: 1024, height: 700 }, { width: 1920, height: 1080 }, { width: 1440, height: 780 }, { width: 1280, height: 750 }]) {
    test(`opening the tray leaves the heading and offers where they were, and reserves their height, at ${vp.width}x${vp.height}`, async ({ page }) => {
      await startDraft(page, vp);
      await page.mouse.move(2, 2);
      const where = async () => ({ heading: (await box(page.locator('.offer-heading'))).y, grid: await box(page.locator('.offer-grid')), cap: (await box(page.locator('.card-cap').last())) });
      const blend = vp.height < 790 && vp.width >= 1280 || vp.height === 780; // just past the cutoff the nudge fades out over a few px of height, so the screen never jumps
      const closed = await where();
      await toggle(page).click();
      await expect(page.getByTestId('drafted-panel')).toBeVisible();
      const open = await where(); // before any scrolling
      expect(Math.abs(open.heading - closed.heading), 'heading moved').toBeLessThanOrEqual(blend ? 15 : 2);
      expect(Math.abs(open.grid.y - closed.grid.y), 'offers moved').toBeLessThanOrEqual(blend ? 15 : 2);
      expect(Math.abs(open.grid.width - closed.grid.width), 'offers resized').toBeLessThanOrEqual(blend ? 30 : 1);
      const tray = await box(page.getByTestId('drafted-panel'));
      expect(open.cap.y + open.cap.height, 'captions run under the tray').toBeLessThanOrEqual(tray.y);
      expect(closed.heading, 'closed screen top-heavy: heading too near the toolbar').toBeGreaterThan(140);
    });
  }

  test('closed heading moves smoothly with window height, 10px steps from 700 to 820', async ({ page }) => {
    await startDraft(page, { width: 1280, height: 700 });
    await page.mouse.move(2, 2);
    let prev = (await box(page.locator('.offer-heading'))).y;
    for (let h = 710; h <= 820; h += 10) {
      await page.setViewportSize({ width: 1280, height: h });
      await page.waitForTimeout(60);
      const y = (await box(page.locator('.offer-heading'))).y;
      expect(Math.abs(y - prev), `heading jumped ${prev} to ${y} at height ${h}`).toBeLessThanOrEqual(10);
      prev = y;
    }
  });

  for (const vp of [{ width: 1366, height: 650 }, { width: 1280, height: 680 }, { width: 1280, height: 600 }]) {
    test(`short window with the tray open: captions end above it, cards keep the 140px floor, at ${vp.width}x${vp.height}`, async ({ page }) => {
      await startDraft(page, vp);
      await page.mouse.move(2, 2);
      await toggle(page).click();
      await expect(page.getByTestId('drafted-panel')).toBeVisible();
      const tray = await box(page.getByTestId('drafted-panel'));
      for (const [i, cap] of (await page.locator('.card-cap').all()).entries()) {
        const c = await box(cap);
        expect(c.y + c.height, `caption ${i} runs under the tray`).toBeLessThanOrEqual(tray.y);
      }
      for (const [i, o] of (await offers(page).all()).entries()) expect((await box(o)).width, `offer ${i} under the floor`).toBeGreaterThanOrEqual(139);
    });
  }

  test('a card that is enlarged stays enlarged, at the same size, while the mouse rests', async ({ page }) => {
    await startDraft(page, { width: 1280, height: 800 });
    await grow(page, 1);
    await page.waitForTimeout(300);
    const a = await box(offers(page).nth(1));
    await page.waitForTimeout(1200);
    const b = await box(offers(page).nth(1));
    await expect(offers(page).nth(1)).toHaveAttribute('data-grown', 'true');
    expect(Math.abs(a.width - b.width) + Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
    expect(b.width).toBeGreaterThan((await box(offers(page).nth(0))).width * 1.1);
  });

  test('offer tiles are keyed by pack number, so a new pack never reuses a tile', async ({ page }) => {
    await startDraft(page, { width: 1280, height: 800 });
    const keys = () => offers(page).evaluateAll((els) => els.map((e) => {
      const f = Object.keys(e).find((k) => k.startsWith('__reactFiber'))!;
      type Fiber = { key: string | null; return: Fiber | null };
      let fiber = (e as unknown as Record<string, Fiber>)[f];
      while (fiber && fiber.key === null) fiber = fiber.return as Fiber; // the tile's component carries the key
      return String(fiber.key);
    }));
    expect((await keys()).every((k) => k.startsWith('0-'))).toBe(true);
    await offers(page).first().click();
    await expect(page.getByText('Pack 2 / 20')).toBeVisible();
    expect((await keys()).every((k) => k.startsWith('1-'))).toBe(true);
  });

  test('Tab pressed right after the mouse moved onto a card leaves one enlarged card: the focused one', async ({ page }) => {
    await startDraft(page, { width: 1280, height: 800 });
    await page.keyboard.press('Shift');
    await offers(page).first().focus();
    const c = centre(await box(offers(page).nth(3)));
    await page.mouse.move(c.x, c.y);
    await page.keyboard.press('Tab'); // well inside the 150ms hover delay
    await page.waitForTimeout(500);
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(1);
    await expect(offers(page).nth(1)).toBeFocused();
    await expect(offers(page).nth(1)).toHaveAttribute('data-grown', 'true');
  });

  test('the tray wheel: Ctrl leaves it to the browser, and at either end the wheel passes on', async ({ page }) => {
    await startDraft(page, { width: 1280, height: 800 });
    for (let i = 2; i <= 19; i++) {
      await offers(page).first().click();
      await expect(page.getByText(`Pack ${i} / 20`)).toBeVisible();
    }
    await toggle(page).click();
    const wheel = (opts: { dy: number; ctrl?: boolean }) =>
      page.locator('.drafted-row').evaluate((row, o) => {
        const e = new WheelEvent('wheel', { deltaY: o.dy, ctrlKey: !!o.ctrl, bubbles: true, cancelable: true });
        row.dispatchEvent(e);
        return { prevented: e.defaultPrevented, left: row.scrollLeft };
      }, opts);
    const ctrl = await wheel({ dy: 300, ctrl: true });
    expect(ctrl, 'Ctrl+wheel must not scroll or be cancelled').toEqual({ prevented: false, left: 0 });
    expect((await wheel({ dy: -300 })).prevented, 'at the start, scrolling back passes on').toBe(false);
    const mid = await wheel({ dy: 300 });
    expect(mid.prevented).toBe(true);
    expect(mid.left).toBeGreaterThan(0);
    await page.locator('.drafted-row').evaluate((r) => (r.scrollLeft = r.scrollWidth));
    expect((await wheel({ dy: 300 })).prevented, 'at the end, scrolling on passes on').toBe(false);
  });
});
