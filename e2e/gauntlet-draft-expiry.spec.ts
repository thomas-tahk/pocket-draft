import { test, expect, type Page } from '@playwright/test';

// A Draft battle left for 90 s is lost, but not while a Gauntlet battle is the live game: the timeout
// must not start a new server game (the server holds one) nor record anything on the Gauntlet run.

const KEY = 'pocket-draft-gauntlet';
const savedRun = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).state.run, KEY);
const serverState = (page: Page) => page.evaluate(async () => (await fetch('/api/state')).json());

test('a Draft leave-timeout during a Gauntlet battle leaves the Gauntlet game and run alone', async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: 'Auto-draft (test)' }).click();
  await expect(page.getByTestId('run-record')).toBeVisible();
  await page.getByRole('button', { name: 'Next battle' }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('menu').click();
  await page.getByTestId('menu-leave').click();
  await expect(page.getByTestId('leave-countdown')).toBeVisible();
  await page.getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Start Gauntlet' }).click();
  await page.getByRole('button', { name: /Grass Starter/ }).click();
  await page.getByRole('button', { name: /^Start run with/ }).click();
  await page.getByRole('button', { name: /^Battle / }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await savedRun(page)).inProgress?.bot?.deck?.length ?? (await savedRun(page)).inProgress?.bot?.deck?.length).toBe(20);

  await page.clock.fastForward(91_000);
  await page.waitForTimeout(2000);

  const server = await serverState(page);
  expect(server.phase, 'the server game is still the live one, not a conceded copy').not.toBe('over');
  const run = await savedRun(page);
  expect(run.results, 'no Gauntlet result recorded').toEqual([]);
  expect(run.lives).toBe(3);
  await expect(page.getByTestId('battle-board')).toBeVisible();
});
