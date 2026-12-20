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

// A narrow replay lays its panel over the board: pointing at a control must not pop up the card hidden under it.
for (const [width, height] of [[700, 900], [390, 844]]) {
  test(`replay at ${width}: a mouse on Exit, Back, Play or the caption shows no card`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await draftRealDeck(page);
    await page.getByRole('button', { name: 'Next battle' }).click();
    await expect(page.getByTestId('battle-board')).toBeVisible();
    await page.getByTestId('menu').click();
    await page.getByTestId('menu-concede').click();
    await page.getByTestId('confirm-ok').click();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Replay' }).first().click();
    await expect(page.getByTestId('battle-board')).toBeVisible();
    for (let i = 0; i < 80 && (await page.getByTestId('replay-forward').isEnabled()); i++) await page.getByTestId('replay-forward').click();
    const targets = ['replay-exit', 'replay-back', 'replay-play', 'replay-forward', 'replay-step'];
    for (const id of targets) {
      const b = await page.getByTestId(id).boundingBox();
      if (!b) continue;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(150);
      await expect(page.getByTestId('hover-preview'), `mouse on ${id}`).toHaveCount(0);
    }
    const log = await page.getByTestId('replay-narration').boundingBox();
    if (log) {
      await page.mouse.move(log.x + log.width / 2, log.y + log.height / 2);
      await page.waitForTimeout(150);
      await expect(page.getByTestId('hover-preview'), 'mouse on the caption').toHaveCount(0);
    }
    await page.screenshot({ path: `verify-evidence/readable/replay-exit-hover-${width}.png` });
  });
}
