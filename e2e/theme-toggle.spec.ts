import { test, expect, type Page } from '@playwright/test';

// Two named themes (owner, 2026-12-20): Midnight Arena is the default for everyone, whatever the system
// setting says; Daylight Sky is the choice on Home. The choice is kept and set before the first paint.

const MIDNIGHT = { page: '#161b57', chrome: '#080c2e' };
const DAYLIGHT = { page: '#e8f6ff', chrome: '#8fd0ff' };
const KEY = 'pocket-draft-theme';

const pageColour = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--page-solid').trim());
const themeAttr = (page: Page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
const chrome = (page: Page) => page.locator('meta[name="theme-color"]').getAttribute('content');
const option = (page: Page, name: 'Midnight Arena' | 'Daylight Sky') =>
  page.getByRole('group', { name: 'Theme' }).getByRole('button', { name, exact: true });

async function home(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible();
}

async function expectTheme(page: Page, id: 'midnight' | 'daylight') {
  const colours = id === 'midnight' ? MIDNIGHT : DAYLIGHT;
  expect(await themeAttr(page)).toBe(id);
  expect(await pageColour(page)).toBe(colours.page);
  expect(await chrome(page)).toBe(colours.chrome);
}

for (const scheme of ['light', 'dark'] as const) {
  test(`Midnight Arena is the default on a ${scheme} system`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await home(page);
    await expect(option(page, 'Midnight Arena')).toHaveAttribute('aria-pressed', 'true');
    await expect(option(page, 'Daylight Sky')).toHaveAttribute('aria-pressed', 'false');
    await expectTheme(page, 'midnight');
    await expect(page.getByRole('group', { name: 'Theme' }).getByRole('button')).toHaveCount(2);
  });
}

test('Daylight Sky can be chosen, holds on other screens and survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await home(page);
  await option(page, 'Daylight Sky').click();
  await expect(option(page, 'Daylight Sky')).toHaveAttribute('aria-pressed', 'true');
  await expectTheme(page, 'daylight');
  await page.reload();
  await expect(option(page, 'Daylight Sky')).toHaveAttribute('aria-pressed', 'true');
  await expectTheme(page, 'daylight');
  await page.getByRole('button', { name: /Past runs/ }).click();
  await expect(page.getByRole('heading', { name: 'Draft history' })).toBeVisible();
  await expectTheme(page, 'daylight');
  await page.getByRole('button', { name: 'Back' }).click();
  await option(page, 'Midnight Arena').click();
  await expectTheme(page, 'midnight');
  await page.reload();
  await expectTheme(page, 'midnight');
});

for (const [saved, id] of [['light', 'daylight'], ['dark', 'midnight'], ['auto', 'midnight'], ['junk', 'midnight']] as const) {
  test(`an old saved value "${saved}" opens in ${id}`, async ({ page }) => {
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, saved]);
    await home(page);
    await expectTheme(page, id);
  });
}

test('a page whose storage is blocked opens on Midnight Arena and can still switch', async ({ page }) => {
  await page.addInitScript(() => {
    const block = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    const real = { get: Storage.prototype.getItem, set: Storage.prototype.setItem };
    // Only the theme key is blocked, so the draft store (which has its own handling) is unaffected.
    Storage.prototype.getItem = function (k: string) { return k === 'pocket-draft-theme' ? block() : real.get.call(this, k); };
    Storage.prototype.setItem = function (k: string, v: string) { return k === 'pocket-draft-theme' ? block() : real.set.call(this, k, v); };
  });
  await home(page);
  await expectTheme(page, 'midnight');
  await option(page, 'Daylight Sky').click();
  await expectTheme(page, 'daylight');
});

test('no flash: index.html sets the theme and its background before any app script runs', async ({ page }) => {
  await page.route('**/src/main.tsx*', (r) => r.abort()); // no app code, so no stylesheet either
  const paint = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await page.goto('/');
  expect(await themeAttr(page)).toBe('midnight');
  expect(await chrome(page)).toBe(MIDNIGHT.chrome);
  expect(await paint()).toBe('rgb(8, 12, 46)');
  await page.evaluate((k) => localStorage.setItem(k, 'light'), KEY);
  await page.reload();
  expect(await themeAttr(page)).toBe('daylight');
  expect(await chrome(page)).toBe(DAYLIGHT.chrome);
  expect(await paint()).toBe('rgb(143, 208, 255)');
});

// Owner 2026-12: no constant shine on tiles, buttons or panels. Only ex / Mega ex tiles sweep, on hover, with motion allowed.
test.describe('sheen', () => {
test.use({ isMobile: false, hasTouch: false });
test('no tile, button or panel shines at rest; ex tiles sweep on hover only, never under reduced motion', async ({ page }) => {
  const anim = (sel: string) =>
    page.evaluate((q) => {
      const els = [...document.querySelectorAll(q)];
      return els.map((e) => getComputedStyle(e, '::after').animationName).filter((n) => n !== 'none');
    }, sel);
  await page.emulateMedia({ reducedMotion: 'no-preference' }); // the suite runs reduced by default
  await home(page);
  expect(await anim('.home-primary, .btn-primary, .run-btn-primary, .run-summary')).toEqual([]);
  await page.getByRole('button', { name: 'Start draft' }).click();
  await expect(page.locator('.tile-lg').first()).toBeVisible();
  expect(await anim('.tile-lg, .tile-sm, button')).toEqual([]);
  // Real cards: draft on until the packs have shown an ex and a non-ex card.
  const isEx = (t: string) => / ex ·/i.test(t);
  let ex = -1;
  for (let pack = 0; pack < 20 && ex < 0; pack++) {
    const titles = await page.locator('.offer-grid button').evaluateAll((els) => els.map((e) => e.getAttribute('title') ?? ''));
    ex = titles.findIndex(isEx);
    if (ex < 0) await page.locator('.offer-grid button').first().click();
  }
  expect(ex, 'an ex card turned up in the first 20 packs').toBeGreaterThanOrEqual(0);
  const tiles = page.locator('.offer-grid button');
  const titles = await tiles.evaluateAll((els) => els.map((e) => e.getAttribute('title') ?? ''));
  const plain = titles.findIndex((t) => !isEx(t));
  expect(plain).toBeGreaterThanOrEqual(0);
  await expect(tiles.nth(ex)).toHaveAttribute('data-ex', 'true');
  await expect(tiles.nth(plain)).not.toHaveAttribute('data-ex', /.*/);
  expect(await anim('.tile-lg')).toEqual([]);
  await tiles.nth(plain).hover();
  await page.waitForTimeout(150);
  expect(await anim('.tile-lg'), 'a plain card never sweeps').toEqual([]);
  await tiles.nth(ex).hover();
  await expect.poll(() => anim('.tile-lg')).toEqual(['ex-sheen']);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => anim('.tile-lg')).toEqual([]);
});
});
