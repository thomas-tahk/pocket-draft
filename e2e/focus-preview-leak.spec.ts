import { test, expect, type Page } from '@playwright/test';
import { draftTwenty } from './helpers/draft';

// #156: a keyboard focus preview must not outlive its focus. Pressing Enter on "+ Add" until it disables drops
// focus to the body without a blur; hover previews must work normally afterwards.

test.use({ hasTouch: false, isMobile: false, viewport: { width: 1280, height: 800 } });

const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350"><rect width="250" height="350" fill="#f4f1e6"/></svg>`;

async function toShop(page: Page) {
  await page.route('**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Start draft' }).click();
  await draftTwenty(page);
  await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
}

test('after "+ Add" disables, a mouse click on "- Remove" and a key press leave hover previews working', async ({ page }) => {
  await toShop(page);
  const add = page.locator('button[aria-label^="+ Add"]');
  const preview = page.getByTestId('card-preview');

  await page.keyboard.press('Shift');
  await add.nth(0).focus();
  while (await add.nth(0).isEnabled()) await page.keyboard.press('Enter');
  await expect(add.nth(0)).toBeDisabled();
  await page.locator('button[aria-label^="− Remove"]').first().click();
  await page.keyboard.press('Shift');

  await page.waitForTimeout(1200);
  const tile = page.locator('.tile-lg').nth(3);
  await tile.scrollIntoViewIfNeeded();
  const b = (await tile.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  await expect(preview, 'hover preview after click then key').toBeVisible();
});

test('after "+ Add" disables under the keyboard, mouse hover previews show and clear normally', async ({ page }) => {
  await toShop(page);
  const add = page.locator('button[aria-label^="+ Add"]');
  const preview = page.getByTestId('card-preview');

  await page.keyboard.press('Shift');
  await add.nth(0).focus();
  await expect(preview).toBeVisible();
  while (await add.nth(0).isEnabled()) await page.keyboard.press('Enter');
  await expect(add.nth(0)).toBeDisabled();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);

  // Mouse hover is ignored for 1 s after any tile pointer-up (draft picks); let that pass.
  await page.waitForTimeout(1200);
  const tile = page.locator('.tile-lg').nth(3);
  await tile.scrollIntoViewIfNeeded();
  const b = (await tile.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  await expect(preview, 'hover preview after the focus drop').toBeVisible();
  await page.mouse.move(2, 2, { steps: 4 });
  await expect(preview, 'preview clears when the pointer leaves').toHaveCount(0);
});
