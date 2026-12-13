import { test, expect, type Page } from '@playwright/test';

// #155: the Gauntlet run-over screen, as a player hits it. Start a run, lose 3 times by Concede, and the
// screen lists the fights; fight 1 replays; Copy list puts the 20-card final deck on the clipboard.

const concede = async (page: Page) => {
  await page.getByTestId('menu').click();
  await page.getByTestId('menu-concede').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('end-result')).toHaveText('Loss');
  await page.getByRole('button', { name: 'Back' }).click();
};

// "2 Bulbasaur A1 1" lines of the Limitless text: the leading numbers add up to the deck size.
const deckSize = (text: string) => text.split('\n').reduce((sum, line) => sum + Number(/^(\d+) \S/.exec(line)?.[1] ?? 0), 0);

test('three Concede losses end the run: the screen lists the fights, replays fight 1, copies the 20-card deck', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as unknown as { __copied: string[] };
    w.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { w.__copied.push(t); } }, configurable: true });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start Gauntlet' }).click();
  await page.getByRole('button', { name: /Grass Starter/ }).click();
  await page.getByRole('button', { name: /^Start run with Grass Starter/ }).click();
  await expect(page.getByRole('heading', { name: 'Fight 1 of 6' })).toBeVisible();

  await page.getByRole('group', { name: 'Opponents' }).getByRole('button').first().click();
  await page.getByRole('button', { name: /^Battle / }).click();
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId('battle-board')).toBeVisible();
    await concede(page);
    if (i < 2) {
      // #152: a loss with lives left brings the consolation pick first; skip it.
      await page.getByRole('button', { name: 'Skip reward' }).click();
      await page.getByRole('button', { name: /^Battle again / }).click();
    }
  }

  await expect(page.getByRole('heading', { name: 'Out of lives' })).toBeVisible();
  const route = page.getByRole('list', { name: 'Route, 0 of 6 stops beaten' });
  await expect(route.getByRole('listitem')).toHaveCount(6);
  await expect(route.getByRole('img', { name: 'Fight 1, lost' })).toBeVisible();
  await expect(route.getByRole('img', { name: 'Fight 2, not reached' })).toBeVisible();
  await expect(page.getByText(/beat you at fight 1 of 6/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Replay Fight 1/ })).toHaveCount(3);

  await page.getByRole('button', { name: /^Replay Fight 1, try 1, Lost/ }).click();
  await expect(page.getByTestId('replay-exit')).toBeVisible();
  await page.getByTestId('replay-exit').click();
  await expect(page.getByRole('heading', { name: 'Out of lives' })).toBeVisible();

  const badges = await page.getByRole('list', { name: 'Final deck' }).locator('b').allTextContents();
  expect(badges.reduce((sum, b) => sum + Number(b.replace('×', '')), 0)).toBe(20);

  await page.getByRole('button', { name: 'Copy list' }).click();
  await expect(page.getByRole('button', { name: 'Copied!' })).toBeVisible();
  const copied = await page.evaluate(() => (window as unknown as { __copied: string[] }).__copied);
  expect(deckSize(copied[0])).toBe(20);

  await page.getByRole('button', { name: 'Start new run' }).click();
  await expect(page.getByRole('heading', { name: 'Pick a starter' })).toBeVisible();
  expect(errors).toEqual([]);
});
