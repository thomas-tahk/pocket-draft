import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { playBattleToEnd, setUp, state } from './helpers/play';
import { deriveSeed } from '../src/gauntlet/rng';

// #151: the Gauntlet screens, as a player hits them. Home -> pick a starter -> scout both opponents ->
// fight 1 (won against a pinned easy opponent) -> fight 2 (lost, replayed with one life fewer) ->
// reload mid-battle after a real move and resume the same battle with the same pinned deck.

const KEY = 'pocket-draft-gauntlet';
const EASY_ENERGY = ['Water'];

type Pin = { botDeck: string[]; botEnergy: string[]; seed: number };
const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).state.run, KEY);
const apiState = (page: Page) => page.evaluate(async () => (await fetch('/api/state')).json());
// The helpers read the game through `api.get`. Here that goes through the page's own fetch, so the same
// check reads the Go server or, with VITE_WASM=1, the engine running in the page.
const pageApi = (page: Page) => ({ get: async (path: string) => ({ json: () => page.evaluate(async (p) => (await fetch(p)).json(), path) }) }) as unknown as APIRequestContext;

// The test hook: after Battle was pressed, swap the saved battle's opponent for a deck with one 30 HP
// Basic and 19 Trainers, so a plain play loop wins quickly. The reload resumes the game with that pin.
async function pinEasyOpponent(page: Page): Promise<string[]> {
  const deck = await page.evaluate(async () => {
    const cards: { id: string; name: string; cardType: string; hp: number | null; stage: string | null; attacks: { cost: string }[] }[] = await (await fetch('/data/cards.json')).json();
    const magikarp = cards.find((c) => c.name === 'Magikarp' && c.hp === 30 && c.attacks.length === 1 && c.attacks[0].cost === 'C')!;
    const names = new Map<string, string>();
    for (const c of cards.filter((x) => x.cardType === 'Trainer')) if (!names.has(c.name)) names.set(c.name, c.id);
    const trainers = [...names.values()].slice(0, 10);
    return [magikarp.id, ...trainers.flatMap((id) => [id, id])].slice(0, 20);
  });
  await page.evaluate(([k, botDeck, botEnergy]) => {
    const all = JSON.parse(localStorage.getItem(k as string)!);
    Object.assign(all.state.run.inProgress, { botDeck, botEnergy, log: [] });
    localStorage.setItem(k as string, JSON.stringify(all));
  }, [KEY, deck, EASY_ENERGY] as const);
  await page.reload();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await apiState(page)).players[1].energyTypes).toEqual(EASY_ENERGY);
  return deck;
}

const opponentButtons = (page: Page) => page.getByRole('group', { name: 'Opponents' }).getByRole('button');
const shownList = (page: Page) => page.locator('.g-list:visible');

async function startGauntlet(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Draft', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gauntlet', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start Gauntlet' }).click();
  await expect(page.getByRole('heading', { name: 'Pick a starter' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Grass Starter|Fire Starter|Water Starter/ })).toHaveCount(3);
}

async function pickStarter(page: Page) {
  await expect(page.getByRole('button', { name: /^Pick a starter$/ })).toBeDisabled();
  await page.getByRole('button', { name: /Grass Starter/ }).click();
  await expect(shownList(page)).toHaveCount(1);
  await expect(shownList(page)).toContainText('20 cards');
  const rows = shownList(page).locator('.g-rows li');
  expect(await rows.count()).toBeGreaterThan(5);
  expect(await shownList(page).locator('[data-zoom]').count()).toBe(await rows.count());
  await page.getByRole('button', { name: /^Start run with Grass Starter/ }).click();
  await expect(page.getByRole('heading', { name: 'Fight 1 of 6' })).toBeVisible();
}

async function scoutBoth(page: Page) {
  await expect(page.getByRole('img', { name: '3 of 3 lives left' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Route, 6 stops' }).getByRole('listitem')).toHaveCount(6);
  await expect(opponentButtons(page)).toHaveCount(2);
  const names: string[] = [];
  for (let i = 0; i < 2; i++) {
    await opponentButtons(page).nth(i).click();
    await expect(shownList(page)).toHaveCount(1);
    await expect(shownList(page)).toContainText('20 cards');
    const name = (await opponentButtons(page).nth(i).locator('.g-opp-name').textContent())!;
    await expect(shownList(page)).toContainText(`${name}'s list`);
    names.push(name);
  }
  expect(names[0]).not.toBe(names[1]);
  return names;
}

test('a Gauntlet run: win fight 1, lose fight 2 and replay it with a life fewer, reload mid-battle and resume', async ({ page }) => {
  test.setTimeout(240_000);
  const request = pageApi(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startGauntlet(page);
  await pickStarter(page);
  const names = await scoutBoth(page);

  // Fight 1: Battle starts a fresh game through BattleScreen's `bot` prop, the saved battle holds the pinned opponent.
  await opponentButtons(page).nth(0).click();
  await page.getByRole('button', { name: `Battle ${names[0]}` }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await saved(page)).inProgress?.botDeck?.length).toBe(20);
  const pinned: Pin = (await saved(page)).inProgress;
  const runSeed: number = (await saved(page)).seed;
  // The battle starts from the seed the run chose for it, not a random one.
  expect(pinned.seed).toBe(deriveSeed(runSeed, 1000));
  expect((await saved(page)).inProgress.opponentId).toBeTruthy();
  await expect.poll(async () => (await apiState(page)).players[1].energyTypes).toEqual(pinned.botEnergy);

  await pinEasyOpponent(page);
  const view = await playBattleToEnd({ page, api: request, shot: async () => {} });
  expect(view.phase).toBe('over');
  await expect(page.getByTestId('end-result')).toHaveText('Win');
  await expect(page.getByRole('button', { name: /Rematch/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back' }).click();

  // The reward is stubbed (#152): the win goes straight on to fight 2 with all 3 lives.
  await expect(page.getByRole('heading', { name: 'Fight 2 of 6' })).toBeVisible();
  await expect(page.getByRole('img', { name: '3 of 3 lives left' })).toBeVisible();
  await expect(opponentButtons(page)).toHaveCount(2);
  const second = await opponentButtons(page).nth(1).locator('.g-opp-name').textContent();
  await opponentButtons(page).nth(1).click();
  await page.getByRole('button', { name: `Battle ${second}` }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await saved(page)).inProgress?.botDeck?.length).toBe(20);
  const firstTry: { seed: number; opponentId: string } = (await saved(page)).inProgress;
  expect(firstTry.seed).toBe(deriveSeed(runSeed, 1001));

  // Fight 2: concede. One life fewer, the same opponent, a new game.
  await page.getByTestId('menu').click();
  await page.getByTestId('menu-concede').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('end-result')).toHaveText('Loss');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Fight 2 of 6' })).toBeVisible();
  await expect(page.getByRole('img', { name: '2 of 3 lives left' })).toBeVisible();
  await expect(opponentButtons(page)).toHaveCount(0);
  await expect(page.locator('.g-opp-name')).toHaveText(second!);
  await expect(page.getByText('You lost a life. Same opponent, a new game.')).toBeVisible();

  // The replay: a real move (the opening setup), then a reload. The same battle comes back, with the pinned opponent.
  await page.getByRole('button', { name: `Battle again ${second}` }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await saved(page)).inProgress?.botDeck?.length).toBe(20);
  const replayPin: Pin = (await saved(page)).inProgress;
  expect(replayPin.seed).toBe(deriveSeed(runSeed, 1002));
  expect(replayPin.seed).not.toBe(firstTry.seed);
  expect((await saved(page)).inProgress.opponentId).toBe(firstTry.opponentId);
  await setUp({ page, api: request, shot: async () => {} });
  const before = await state(request);
  expect(before.actions.length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await state(request)).actions.length).toBe(before.actions.length);
  const after = await state(request);
  expect(after.players[0].hand.map((c) => c.id)).toEqual(before.players[0].hand.map((c) => c.id));
  expect(after.players[1].energyTypes).toEqual(replayPin.botEnergy);
  expect((await saved(page)).inProgress.seed).toBe(replayPin.seed);
  expect((await saved(page)).inProgress.log.length).toBeGreaterThan(0);

  await page.getByTestId('menu').click();
  await page.getByTestId('menu-concede').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('end-result')).toHaveText('Loss');
  const { record } = await state(request);
  expect(record.bot).toEqual(replayPin.botDeck);
  expect(record.botEnergy).toEqual(replayPin.botEnergy);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('img', { name: '1 of 3 lives left' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('leaving a battle keeps it: the route offers Resume battle and nothing times out', async ({ page }) => {
  await startGauntlet(page);
  await pickStarter(page);
  await page.getByRole('button', { name: /^Battle / }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await page.getByTestId('menu').click();
  await page.getByTestId('menu-leave').click();
  await expect(page.getByRole('heading', { name: 'Fight 1 of 6' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Resume battle / })).toBeVisible();
  expect((await saved(page)).inProgress.leftAt).not.toBeNull();
  await page.getByRole('button', { name: /^Resume battle / }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
});

test('Draft still starts from Home, and a Gauntlet run can be abandoned', async ({ page }) => {
  await startGauntlet(page);
  await pickStarter(page);
  await page.getByRole('button', { name: 'Home' }).click();
  await expect(page.getByRole('button', { name: 'Continue Gauntlet' })).toBeVisible();
  await page.getByRole('button', { name: 'Abandon this Gauntlet run' }).click();
  await page.getByRole('button', { name: 'Abandon run' }).click();
  await expect(page.getByRole('button', { name: 'Start Gauntlet' })).toBeVisible();
  await page.getByRole('button', { name: 'Start draft' }).click();
  await expect(page.getByRole('group', { name: /Pack 1 of/ })).toBeVisible();
});

test('a battle that cannot be resumed can be started over: same opponent, saved again, and a reload resumes it', async ({ page }) => {
  await startGauntlet(page);
  await pickStarter(page);
  await page.getByRole('button', { name: /^Battle / }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await saved(page)).inProgress?.botDeck?.length).toBe(20);
  const first: { seed: number; opponentId: string } = (await saved(page)).inProgress;

  // A log the engine cannot replay: the resume fails.
  await page.evaluate((k) => {
    const all = JSON.parse(localStorage.getItem(k)!);
    all.state.run.inProgress.log = [{ type: 'Bogus', player: 7 }, { type: 'Attack', player: 0, index: 99 }];
    localStorage.setItem(k, JSON.stringify(all));
  }, KEY);
  await page.reload();
  await expect(page.getByText('could not be resumed')).toBeVisible();
  await page.getByRole('button', { name: 'Start a new battle' }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();

  // The new battle is the same fight (same opponent, the run's seed) and is saved again.
  await expect.poll(async () => (await saved(page)).inProgress?.botDeck?.length).toBe(20);
  const again = (await saved(page)).inProgress;
  expect(again.opponentId).toBe(first.opponentId);
  expect(again.seed).toBe(first.seed);
  await page.reload();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await apiState(page)).players[1].energyTypes).toEqual(again.botEnergy);
});
