import { test, expect, type Page } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { buildFromDraft, draftTwenty } from './helpers/draft';
import { encodeDeck } from '../src/share/deckCode';
import { THEMES, useTheme } from './helpers/theme';

// #149: every menu screen in the Playmat v2 look, at 390x844 and 1280x800.
// Saves docs/chief/look/m5/built/<screen>-<phone|desktop>.png and checks the audit fixes
// (whole pack above the fold, sticky deck-build header, no horizontal scroll, one main button per screen).
// Card images are answered with a local placeholder (the CDN is blocked in the sandbox).

// Committed PNGs are rewritten only with PD_SHOTS=1; otherwise shots go to scratch test-results/.
const OUT = process.env.PD_SHOTS === '1' ? 'docs/chief/look/m5/built' : 'test-results/menu-shots';
const IMAGE_HOST = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350">
<rect width="250" height="350" rx="14" fill="#f4f1e6"/>
<rect x="10" y="10" width="230" height="330" rx="10" fill="#fff8d8" stroke="#c9b458" stroke-width="4"/>
<rect x="24" y="48" width="202" height="150" rx="6" fill="#bfe3f2"/>
<circle cx="125" cy="123" r="42" fill="#7fc4e0"/>
<rect x="24" y="22" width="120" height="14" rx="7" fill="#8a8466"/>
<rect x="24" y="214" width="150" height="10" rx="5" fill="#8a8466"/>
<rect x="24" y="236" width="202" height="8" rx="4" fill="#bdb58f"/>
<rect x="24" y="254" width="180" height="8" rx="4" fill="#bdb58f"/>
</svg>`;
const KEY = 'pocket-draft-v0.4';

const stubImages = (page: Page) =>
  page.route(IMAGE_HOST, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER }));

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const vp of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 800 },
]) for (const theme of THEMES) {
  test.describe(`menu screens at ${vp.width}x${vp.height}, ${theme}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.width < 700, hasTouch: vp.width < 700, deviceScaleFactor: 1 });
    test.beforeEach(({ page }) => useTheme(page, theme));

    async function shot(page: Page, name: string, fullPage = false) {
      await page.waitForFunction(() =>
        [...document.images].every((i) => {
          const r = i.getBoundingClientRect();
          return !(r.bottom > 0 && r.top < innerHeight) || (i.complete && i.naturalWidth > 0);
        }),
      );
      await page.waitForTimeout(250);
      expect(await noHorizontalScroll(page), `${name}: horizontal scroll`).toBe(true);
      mkdirSync(`${OUT}/${theme}`, { recursive: true });
      await page.screenshot({ path: `${OUT}/${theme}/${name}-${vp.name}.png`, fullPage });
    }

    test('loading and error', async ({ page }) => {
      await stubImages(page);
      await page.route('**/data/cards.json', async (route) => {
        await new Promise((r) => setTimeout(r, 1500));
        await route.fulfill({ status: 500, body: 'nope' });
      });
      await page.goto('/');
      await expect(page.locator('.state-panel')).toContainText('Loading card data');
      await shot(page, 'loading');
      await expect(page.locator('.state-panel[role="alert"]')).toContainText('Error');
      await shot(page, 'error');
    });

    test('every menu screen', async ({ page }) => {
      test.setTimeout(240_000);
      await stubImages(page);

      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Start Gauntlet' })).toBeEnabled();
      await shot(page, 'home');

      await page.getByRole('button', { name: 'Start draft' }).click();
      const offers = page.locator('.offer-grid button');
      await expect(offers).toHaveCount(5);
      // The whole pack is on screen at once: no scrolling to see the fifth card.
      const fifth = await offers.nth(4).boundingBox();
      expect(fifth!.y + fifth!.height, 'fifth offer fully above the fold').toBeLessThanOrEqual(vp.height);
      await page.mouse.move(0, 0);
      await shot(page, 'draft');
      // A two-line name must not push the rarity out of its tile.
      const cap = page.locator('.card-cap-name').first();
      await cap.evaluate((el) => { el.textContent = "Team Rocket's Mr. Mime of the Extremely Long Name"; });
      const tag = page.locator('.card-cap-tag').first();
      const tagBox = await tag.boundingBox();
      const tileBox = await tag.locator('xpath=ancestor::*[contains(@class,"tile-lg")][1]').boundingBox();
      expect(tagBox, 'rarity visible under a long name').not.toBeNull();
      expect(tagBox!.height).toBeGreaterThan(0);
      expect(tagBox!.y + tagBox!.height).toBeLessThanOrEqual(tileBox!.y + tileBox!.height + 1);
      await draftTwenty(page);

      await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
      await shot(page, 'shop');
      await page.getByRole('button', { name: 'Skip shop' }).click();

      await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
      await shot(page, 'deckbuild');
      // The header bar stays put while the page scrolls.
      const header = page.locator('.screen-header');
      await page.mouse.wheel(0, 1500);
      await page.waitForTimeout(200);
      expect((await header.boundingBox())!.y, 'deckbuild header is sticky').toBeLessThanOrEqual(1);
      await shot(page, 'deckbuild-scrolled');
      await page.evaluate(() => window.scrollTo(0, 0));
      await buildFromDraft(page);

      await expect(page.getByTestId('run-record')).toHaveText('Run: 0–0');
      await shot(page, 'run');
      await page.getByRole('button', { name: 'Next battle' }).click();
      await expect(page.getByTestId('battle-board')).toBeVisible();
      await page.getByTestId('menu').click();
      await page.getByTestId('menu-concede').click();
      await page.getByTestId('confirm-ok').click();
      await expect(page.getByTestId('end-result')).toHaveText('Loss');
      await page.getByRole('button', { name: 'Back' }).click();
      await expect(page.getByTestId('run-battles').locator('li')).toHaveCount(1);
      await page.mouse.move(0, 0);
      await shot(page, 'run-after-battle');

      await page.getByRole('button', { name: 'Replay' }).click();
      await expect(page.getByTestId('replay-exit')).toBeVisible();
      await shot(page, 'replay');
      await page.getByTestId('replay-exit').click();

      await page.getByRole('button', { name: 'Quit run' }).click();
      await shot(page, 'run-quit-confirm');
      await page.getByTestId('quit-confirm').click();
      await expect(page.getByRole('main', { name: 'Run summary' })).toBeVisible();
      await shot(page, 'summary');

      await page.getByRole('button', { name: 'Home' }).click();
      await expect(page.getByRole('button', { name: 'Practice' })).toBeEnabled();
      await shot(page, 'home-with-deck');
      await page.getByRole('button', { name: /Past runs/ }).click();
      await expect(page.getByRole('heading', { name: 'Draft history' })).toBeVisible();
      await shot(page, 'history');
      await page.getByRole('button', { name: 'View' }).first().click();
      await shot(page, 'history-open');

      const saved = await page.evaluate((k) => localStorage.getItem(k), KEY);
      expect(saved).not.toBeNull();
      const ids = (JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as { id: string }[]).slice(0, 10);
      const code = encodeDeck(Object.fromEntries(ids.map((c) => [c.id, 2])));
      await page.goto(`/?deck=${encodeURIComponent(code)}`);
      await expect(page.getByRole('heading', { name: 'Shared deck' })).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(page.locator('.card-zoom, .card-preview')).toHaveCount(0);
      await shot(page, 'shared');
    });
  });
}
