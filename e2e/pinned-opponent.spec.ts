import { test, expect, type Page } from '@playwright/test';

// #154: a battle started against a pinned opponent (deck + Energy Zone types) keeps that
// opponent across a reload, and its saved result carries both. A resume rebuilds the game
// from the saved log, so the opponent must come from the pin, not from the seed.

const KEY = 'pocket-draft-v0.4';
const BOT_ENERGY = ['Water', 'Grass'];

type View = { phase: string; players: { energyTypes: string[] }[]; record: { bot: string[]; botEnergy?: string[] } };
// The game is asked through the page's own fetch, so the same check reads the Go server or, with
// VITE_WASM=1, the engine running in the page.
const call = <T>(page: Page, path: string, method: 'GET' | 'POST') =>
  page.evaluate(async ([p, m]) => (await fetch(p, { method: m })).json(), [path, method] as const) as Promise<T>;
const state = (page: Page) => call<View>(page, '/api/state', 'GET');

// A run with a saved, pinned, just-started battle; the page opens straight into it.
async function pinnedBattle(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Auto-draft (test)' })).toBeVisible();
  const { deck: botDeck } = await call<{ deck: string[] }>(page, '/api/autodeck', 'POST');
  await page.getByRole('button', { name: 'Auto-draft (test)' }).click();
  await expect(page.getByTestId('run-record')).toBeVisible();
  await page.evaluate(([key, bot, energy]) => {
    const saved = JSON.parse(localStorage.getItem(key as string)!);
    const { run } = saved.state;
    const yourDeck = Object.entries(run.deck as Record<string, number>).flatMap(([id, n]) => Array<string>(n).fill(id));
    run.inProgress = { seed: 4242, yourDeck, botDeck: bot, botEnergy: energy, log: [], leftAt: null, closedAt: null };
    localStorage.setItem(key as string, JSON.stringify(saved));
  }, [KEY, botDeck, BOT_ENERGY] as const);
  await page.reload();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  return botDeck;
}

test('a pinned opponent survives a reload mid-battle and is recorded with its energy', async ({ page }) => {
  const botDeck = await pinnedBattle(page);
  await expect.poll(async () => (await state(page)).players[1].energyTypes).toEqual(BOT_ENERGY);

  await page.reload();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await state(page)).players[1].energyTypes).toEqual(BOT_ENERGY);

  await page.getByTestId('menu').click();
  await page.getByTestId('menu-concede').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('end-screen')).toBeVisible();
  const { record } = await state(page);
  expect(record.bot).toEqual(botDeck);
  expect(record.botEnergy).toEqual(BOT_ENERGY);

  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state.run.battles[0], KEY);
  expect(saved.botDeck).toEqual(botDeck);
  expect(saved.botEnergy).toEqual(BOT_ENERGY);
});
