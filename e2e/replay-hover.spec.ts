import { test, expect } from '@playwright/test';
import { draftRealDeck } from './helpers/draft';

// Replay is read-only (its zones take no pointer events), yet a mouse hover still previews a card, and a click does nothing.
test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

test('replay: hovering a card previews it, clicking opens nothing', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await draftRealDeck(page);
  await page.getByRole('button', { name: 'Next battle' }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await page.getByTestId('menu').click();
  await page.getByTestId('menu-concede').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('end-result')).toHaveText('Loss');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Replay' }).first().click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  // step to the end so both sides have cards on the board
  for (let i = 0; i < 80 && (await page.getByTestId('replay-forward').isEnabled()); i++) await page.getByTestId('replay-forward').click();
  const card = page.locator('[data-testid="hand-card"] .bt-card').first();
  const b = (await card.boundingBox())!;
  await page.mouse.move(b.x + 12, b.y + b.height / 2);
  await expect(page.getByTestId('hover-preview')).toBeVisible();
  await page.screenshot({ path: 'verify-evidence/readable/replay-hover-1280.png' });
  await page.mouse.click(b.x + 12, b.y + b.height / 2);
  await expect(page.getByTestId('active-sheet')).toHaveCount(0);
  await page.mouse.move(2, 2);
  await expect(page.getByTestId('hover-preview')).toBeHidden();
});
