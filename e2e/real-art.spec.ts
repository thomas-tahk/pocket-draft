import { test, expect, type Page } from '@playwright/test';
import { draftTwenty } from './helpers/draft';

// Screenshots with the real card art from the CDN (no stubbing). Off by default: needs the network.
// Run with REAL_ART=1. Writes to verify-evidence/real-art/.
test.skip(!process.env.REAL_ART, 'set REAL_ART=1 to load real card art');

const OUT = 'verify-evidence/real-art';
const offers = (page: Page) => page.locator('.offer-grid button');
const loaded = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).length), { timeout: 20_000 })
    .toBe(0);
async function start(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start draft' }).click();
  await expect(offers(page)).toHaveCount(5);
  await loaded(page);
}

test.describe('desktop', () => {
  test.use({ isMobile: false, hasTouch: false });
  for (const vp of [{ width: 1280, height: 800 }, { width: 1920, height: 1080 }]) {
    test(`draft ${vp.width}x${vp.height}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await start(page);
      await offers(page).first().click(); // so the tray has a card
      await expect(page.getByText('Pack 2 / 20')).toBeVisible();
      await loaded(page);
      const tag = `${vp.width}x${vp.height}`;
      await page.screenshot({ path: `${OUT}/${tag}-tray-closed.png` });
      for (const [name, i] of [['hover1', 0], ['hover5', 4]] as const) {
        await offers(page).nth(i).hover();
        await expect(page.getByTestId('card-preview')).toBeVisible();
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${OUT}/${tag}-closed-${name}.png` });
      }
      await page.mouse.move(5, 5);
      await page.getByRole('button', { name: /^Drafted/ }).click();
      await loaded(page);
      for (const [name, i] of [['hover1', 0], ['hover5', 4]] as const) {
        await offers(page).nth(i).hover();
        await expect(page.getByTestId('card-preview')).toBeVisible();
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${OUT}/${tag}-open-${name}.png` });
      }
    });
  }
});

test('phone draft and deckbuild at 390x844', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  await page.screenshot({ path: `${OUT}/390x844-draft.png` });
  await draftTwenty(page);
  await page.getByRole('button', { name: 'Skip shop' }).click();
  await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
  await page.waitForTimeout(4000); // lazy images below the fold stay unloaded; the fold is what we shoot
  await page.screenshot({ path: `${OUT}/390x844-deckbuild.png` });
});
