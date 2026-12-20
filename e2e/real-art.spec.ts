import { test, expect, type Page } from '@playwright/test';
import { draftTwenty } from './helpers/draft';

// Screenshots with the real card art from the CDN (no stubbing). Off by default: needs the network.
// Run with REAL_ART=1. Writes to verify-evidence/real-art-r5/.
test.skip(!process.env.REAL_ART, 'set REAL_ART=1 to load real card art');

const OUT = 'verify-evidence/real-art-r5';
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
async function hoverOffer(page: Page, i: number) {
  await page.mouse.move(2, 2);
  await offers(page).nth(i).hover();
  await expect(offers(page).nth(i)).toHaveAttribute('data-grown', 'true');
  await expect(offers(page).nth(i).locator('img.card-img-hot')).toHaveJSProperty('complete', true, { timeout: 20_000 });
  await page.waitForTimeout(300);
}

test.describe('desktop', () => {
  test.use({ isMobile: false, hasTouch: false, reducedMotion: 'no-preference' });

  for (const vp of [{ width: 1440, height: 790 }, { width: 1280, height: 680 }, { width: 768, height: 1024 }, { width: 844, height: 390 }]) {
    test(`draft at rest ${vp.width}x${vp.height}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await start(page);
      await page.mouse.move(2, 2);
      await page.screenshot({ path: `${OUT}/${vp.width}x${vp.height}-rest.png` });
    });
  }

  for (const vp of [{ width: 1440, height: 790 }, { width: 1280, height: 800 }, { width: 1280, height: 680 }, { width: 844, height: 390 }]) {
    test(`tray closed and open ${vp.width}x${vp.height}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize(vp);
      await start(page);
      for (let n = 2; n <= 8; n++) {
        await offers(page).first().click();
        await expect(page.getByText(`Pack ${n} / 20`)).toBeVisible();
      }
      await loaded(page);
      await page.mouse.move(2, 2);
      await page.screenshot({ path: `${OUT}/${vp.width}x${vp.height}-closed.png` });
      await page.getByRole('button', { name: /^Drafted/ }).click();
      await page.mouse.move(2, 2);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${OUT}/${vp.width}x${vp.height}-open.png` });
    });
  }

  test('Abandon dialog open at 1440x790 after the mouse touched card 5', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 790 });
    await start(page);
    await page.getByRole('button', { name: /^Drafted/ }).click();
    await page.getByRole('button', { name: 'Abandon draft' }).click();
    await hoverOffer(page, 4);
    await page.screenshot({ path: `${OUT}/1440x790-dialog-card5.png` });
  });

  test('draft hover on the middle and last offer at 1440x790', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 790 });
    await start(page);
    for (const [name, i] of [['middle', 2], ['last', 4]] as const) {
      await hoverOffer(page, i);
      await page.screenshot({ path: `${OUT}/1440x790-hover-${name}.png` });
    }
  });

  test('tray open with 19 cards and one hovered at 1440x790', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 790 });
    await start(page);
    for (let n = 2; n <= 20; n++) {
      await offers(page).first().click();
      await expect(page.getByText(`Pack ${n} / 20`)).toBeVisible();
    }
    await page.getByRole('button', { name: /^Drafted/ }).click();
    await loaded(page).catch(() => undefined);
    await page.mouse.move(2, 2);
    await page.screenshot({ path: `${OUT}/1440x790-tray-19.png` });
    await page.locator('.drafted-row > *').nth(3).hover();
    await expect(page.getByTestId('card-preview').locator('img')).toHaveJSProperty('complete', true, { timeout: 20_000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/1440x790-tray-19-hover.png` });
  });

  test('an ex card hovered shows the sheen', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 790 });
    await start(page);
    for (let n = 2; n <= 20 && (await page.locator('.offer-grid [data-ex="true"]').count()) === 0; n++) {
      await offers(page).first().click();
      await expect(page.getByText(`Pack ${n} / 20`)).toBeVisible();
      await expect(offers(page)).toHaveCount(5);
    }
    const ex = page.locator('.offer-grid [data-ex="true"]').first();
    await expect(ex).toBeVisible();
    await page.mouse.move(2, 2);
    await ex.hover();
    await expect(ex).toHaveAttribute('data-grown', 'true');
    await expect(ex.locator('img.card-img-hot')).toHaveJSProperty('complete', true, { timeout: 20_000 });
    await page.waitForTimeout(450); // mid-sweep
    await page.screenshot({ path: `${OUT}/1440x790-ex-sheen.png` });
  });

  test('deckbuild at 1440x790', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 790 });
    await start(page);
    await draftTwenty(page);
    await page.getByRole('button', { name: 'Skip shop' }).click();
    await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${OUT}/1440x790-deckbuild.png` });
  });
});

test('phone closed and open at 390x844', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  for (let n = 2; n <= 5; n++) {
    await offers(page).first().click();
    await expect(page.getByText(`Pack ${n} / 20`)).toBeVisible();
  }
  await loaded(page);
  await page.screenshot({ path: `${OUT}/390x844-closed.png` });
  await page.getByRole('button', { name: /^Drafted/ }).tap();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/390x844-open.png` });
});

test('phone draft and deckbuild at 390x844', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  await page.screenshot({ path: `${OUT}/390x844-rest.png` });
  await draftTwenty(page);
  await page.getByRole('button', { name: 'Skip shop' }).click();
  await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
  await page.waitForTimeout(4000); // lazy images below the fold stay unloaded; the fold is what we shoot
  await page.screenshot({ path: `${OUT}/390x844-deckbuild.png` });
});
