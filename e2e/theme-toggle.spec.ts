import { test, expect, type Page } from '@playwright/test';

// #131: dark is an option, never forced. Auto follows the phone (prefers-color-scheme); the toggle on
// Home (Auto / Light / Dark) overrides it via data-theme on <html> and survives a reload.

const LIGHT_PAGE = '#ecd9a6'; // parchment table
const DARK_PAGE = '#430819'; // oxblood felt

// The page colour token the blended look is drawn with right now.
const pageColour = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--page-solid').trim());
const themeAttr = (page: Page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
const option = (page: Page, name: 'Auto' | 'Light' | 'Dark') =>
  page.getByRole('group', { name: 'Theme' }).getByRole('button', { name, exact: true });

async function home(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible();
}

test('Auto follows the emulated colour scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await home(page);
  await expect(option(page, 'Auto')).toHaveAttribute('aria-pressed', 'true');
  expect(await themeAttr(page)).toBeNull();
  expect(await pageColour(page)).toBe(LIGHT_PAGE);

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => pageColour(page)).toBe(DARK_PAGE);
  // Dark body: near-black background, light text (the same check as pocket-look's dark test).
  const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bodyBg).toBe('rgb(67, 8, 25)');
});

test('the toggle overrides the phone setting and survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await home(page);
  expect(await pageColour(page)).toBe(DARK_PAGE);

  // Light on a dark phone.
  await option(page, 'Light').click();
  await expect(option(page, 'Light')).toHaveAttribute('aria-pressed', 'true');
  await expect(option(page, 'Auto')).toHaveAttribute('aria-pressed', 'false');
  expect(await themeAttr(page)).toBe('light');
  expect(await pageColour(page)).toBe(LIGHT_PAGE);
  await page.reload();
  await expect(option(page, 'Light')).toHaveAttribute('aria-pressed', 'true');
  expect(await themeAttr(page)).toBe('light');
  expect(await pageColour(page)).toBe(LIGHT_PAGE);

  // Dark on a light phone, and it holds on other screens too.
  await page.emulateMedia({ colorScheme: 'light' });
  await option(page, 'Dark').click();
  expect(await pageColour(page)).toBe(DARK_PAGE);
  await page.reload();
  await expect(option(page, 'Dark')).toHaveAttribute('aria-pressed', 'true');
  expect(await pageColour(page)).toBe(DARK_PAGE);
  await page.getByRole('button', { name: /Past runs/ }).click();
  await expect(page.getByRole('heading', { name: 'Draft history' })).toBeVisible();
  expect(await pageColour(page)).toBe(DARK_PAGE);
  await page.getByRole('button', { name: 'Back' }).click();

  // Back to Auto: the override and its saved value are gone; the phone (light) decides again.
  await option(page, 'Auto').click();
  expect(await themeAttr(page)).toBeNull();
  expect(await pageColour(page)).toBe(LIGHT_PAGE);
  expect(await page.evaluate(() => localStorage.getItem('pocket-draft-theme'))).toBeNull();
  await page.reload();
  await expect(option(page, 'Auto')).toHaveAttribute('aria-pressed', 'true');
  expect(await pageColour(page)).toBe(LIGHT_PAGE);
});

test('a page whose storage is blocked still opens, on Auto, and the toggle still works', async ({ page }) => {
  await page.addInitScript(() => {
    const block = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    const real = { get: Storage.prototype.getItem, set: Storage.prototype.setItem };
    // Only the theme key is blocked, so the draft store (which has its own handling) is unaffected.
    Storage.prototype.getItem = function (k: string) { return k === 'pocket-draft-theme' ? block() : real.get.call(this, k); };
    Storage.prototype.setItem = function (k: string, v: string) { return k === 'pocket-draft-theme' ? block() : real.set.call(this, k, v); };
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await home(page);
  await expect(option(page, 'Auto')).toHaveAttribute('aria-pressed', 'true');
  await option(page, 'Dark').click();
  expect(await pageColour(page)).toBe(DARK_PAGE);
});

test('a saved choice is set by index.html before any app script runs', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('pocket-draft-theme', 'dark'));
  await page.route('**/src/main.tsx*', (r) => r.abort()); // no app code at all
  await page.goto('/');
  expect(await themeAttr(page)).toBe('dark');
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
