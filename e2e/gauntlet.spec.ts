import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { playBattleToEnd, setUp, state } from './helpers/play';
import { deriveSeed } from '../src/gauntlet/rng';
import { drawOptions } from '../src/gauntlet/run';
import { loadDeckFile } from '../src/gauntlet/decksFile';

// #151: the Gauntlet screens, as a player hits them. Home -> pick a starter -> scout both opponents ->
// fight 1 (won against a pinned easy opponent) -> fight 2 (lost, replayed with one life fewer) ->
// reload mid-battle after a real move and resume the same battle with the same pinned deck.

const KEY = 'pocket-draft-gauntlet';
const EASY_ENERGY = ['Water'];

type Pin = { bot: { deck: string[]; energy: string[] }; seed: number };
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
    Object.assign(all.state.run.inProgress, { bot: { deck: botDeck, energy: botEnergy }, log: [] });
    localStorage.setItem(k as string, JSON.stringify(all));
  }, [KEY, deck, EASY_ENERGY] as const);
  await page.reload();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await apiState(page)).players[1].energyTypes).toEqual(EASY_ENERGY);
  return deck;
}

const opponentButtons = (page: Page) => page.getByRole('group', { name: 'Opponents' }).getByRole('button');
const shownList = (page: Page) => page.locator('.g-list:visible');

// A run seed that gives fight 1 an opponent whose deck yields a win-swap offer for the Grass starter (the
// offer is skipped when every card of theirs would break the 2-copy cap). The seed is chosen by the test, not the app.
const WIN_SWAP_SEED = 1;
async function fixRunSeed(page: Page, seed: number) {
  await page.evaluate(([k, sd, options]) => {
    const all = JSON.parse(localStorage.getItem(k as string)!);
    Object.assign(all.state.run, { seed: sd, options });
    localStorage.setItem(k as string, JSON.stringify(all));
  }, [KEY, seed, drawOptions({ ...(await saved(page)), seed }, loadDeckFile())] as const);
  await page.reload();
  await page.getByRole('button', { name: 'Continue Gauntlet' }).click();
  await expect(page.getByRole('heading', { name: 'Fight 1 of 6' })).toBeVisible();
}

async function startGauntlet(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Draft', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gauntlet', exact: true })).toBeVisible();
  await expect(page.locator('.home-gauntlet').getByText('Early version')).toBeVisible();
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
  await expect.poll(async () => (await saved(page)).inProgress?.bot?.deck?.length).toBe(20);
  const pinned: Pin = (await saved(page)).inProgress;
  const runSeed: number = (await saved(page)).seed;
  // The battle starts from the seed the run chose for it, not a random one.
  expect(pinned.seed).toBe(deriveSeed(runSeed, 1000));
  expect((await saved(page)).opponentId).toBeTruthy();
  await expect.poll(async () => (await apiState(page)).players[1].energyTypes).toEqual(pinned.bot.energy);

  await pinEasyOpponent(page);
  const view = await playBattleToEnd({ page, api: request, shot: async () => {} });
  expect(view.phase).toBe('over');
  await expect(page.getByTestId('end-result')).toHaveText('Win');
  await expect(page.getByRole('button', { name: /Rematch/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back' }).click();

  // The win's reward: skipped here (the swap has its own test), so the deck stays and fight 2 follows with all 3 lives.
  await expect(page.getByRole('heading', { name: 'Pick a reward' })).toBeVisible();
  const deckBefore = (await saved(page)).deck;
  await page.getByRole('button', { name: 'Skip reward' }).click();
  await expect(page.getByRole('heading', { name: 'Fight 2 of 6' })).toBeVisible();
  expect((await saved(page)).deck).toEqual(deckBefore); // skipping leaves the deck as it was
  await expect(page.getByRole('img', { name: '3 of 3 lives left' })).toBeVisible();
  await expect(opponentButtons(page)).toHaveCount(2);
  const second = await opponentButtons(page).nth(1).locator('.g-opp-name').textContent();
  await opponentButtons(page).nth(1).click();
  await page.getByRole('button', { name: `Battle ${second}` }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await saved(page)).inProgress?.bot?.deck?.length).toBe(20);
  const firstRun = await saved(page);
  const firstTry = { seed: firstRun.inProgress.seed as number, opponentId: firstRun.opponentId as string };
  expect(firstTry.seed).toBe(deriveSeed(runSeed, 1001));

  // Fight 2: concede. One life fewer, the same opponent, a new game.
  await page.getByTestId('menu').click();
  await page.getByTestId('menu-concede').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('end-result')).toHaveText('Loss');
  await page.getByRole('button', { name: 'Back' }).click();
  // A loss shows the consolation pick before the replay.
  await expect(page.getByRole('heading', { name: 'Take a pair anyway' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip reward' }).click();
  await expect(page.getByRole('heading', { name: 'Fight 2 of 6' })).toBeVisible();
  await expect(page.getByRole('img', { name: '2 of 3 lives left' })).toBeVisible();
  await expect(opponentButtons(page)).toHaveCount(0);
  await expect(page.locator('.g-opp-name')).toHaveText(second!);
  await expect(page.getByText('You lost a life. Same opponent, a new game.')).toBeVisible();

  // The replay: a real move (the opening setup), then a reload. The same battle comes back, with the pinned opponent.
  await page.getByRole('button', { name: `Battle again ${second}` }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await saved(page)).inProgress?.bot?.deck?.length).toBe(20);
  const replayPin: Pin = (await saved(page)).inProgress;
  expect(replayPin.seed).toBe(deriveSeed(runSeed, 1002));
  expect(replayPin.seed).not.toBe(firstTry.seed);
  expect((await saved(page)).opponentId).toBe(firstTry.opponentId);
  await setUp({ page, api: request, shot: async () => {} });
  const before = await state(request);
  expect(before.actions.length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await state(request)).actions.length).toBe(before.actions.length);
  const after = await state(request);
  expect(after.players[0].hand.map((c) => c.id)).toEqual(before.players[0].hand.map((c) => c.id));
  expect(after.players[1].energyTypes).toEqual(replayPin.bot.energy);
  expect((await saved(page)).inProgress.seed).toBe(replayPin.seed);
  expect((await saved(page)).inProgress.log.length).toBeGreaterThan(0);

  await page.getByTestId('menu').click();
  await page.getByTestId('menu-concede').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('end-result')).toHaveText('Loss');
  const { record } = await state(request);
  expect(record.bot).toEqual(replayPin.bot.deck);
  expect(record.botEnergy).toEqual(replayPin.bot.energy);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Skip reward' }).click();
  await expect(page.getByRole('img', { name: '1 of 3 lives left' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a win: pick the win-swap offer, swap out 2 starter cards, and the new cards are in the next battle\'s legal 20', async ({ page }) => {
  test.setTimeout(240_000);
  const request = pageApi(page);
  await startGauntlet(page);
  await pickStarter(page);
  await fixRunSeed(page, WIN_SWAP_SEED);
  const before: Record<string, number> = (await saved(page)).deck;
  const names = await scoutBoth(page);
  await opponentButtons(page).nth(0).click();
  await page.getByRole('button', { name: `Battle ${names[0]}` }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await saved(page)).inProgress?.bot?.deck?.length).toBe(20);
  await pinEasyOpponent(page);
  await playBattleToEnd({ page, api: request, shot: async () => {} });
  await expect(page.getByTestId('end-result')).toHaveText('Win');
  await page.getByRole('button', { name: 'Back' }).click();

  // Reward: 3 offers, every face holdable to zoom, one marked as from the beaten opponent.
  await expect(page.getByRole('heading', { name: 'Pick a reward' })).toBeVisible();
  const offers = page.locator('.g-offer');
  await expect(offers).toHaveCount(3);
  for (let i = 0; i < 3; i++) expect(await offers.nth(i).locator('[data-zoom]').count()).toBeGreaterThan(0);
  const winSwap = page.locator('.g-offer', { hasText: `from ${names[0]}` });
  await expect(winSwap).toHaveCount(1);
  const shown = await winSwap.locator('[data-zoom]').evaluateAll((els) => els.map((e) => e.getAttribute('data-zoom')!));
  const copies = await winSwap.locator('.g-n').allTextContents();
  const incomingIds = shown.flatMap((id, i) => Array<string>(Number(copies[i].replace('×', ''))).fill(id));
  // A hold on a face (touch down, 450 ms, then the click the browser sends on release) must not also pick the offer.
  const face = winSwap.locator('[data-zoom]').first();
  await face.dispatchEvent('pointerdown', { pointerType: 'touch', bubbles: true });
  await page.waitForTimeout(450);
  await face.dispatchEvent('click');
  await expect(page.getByRole('heading', { name: 'Pick a reward' })).toBeVisible();
  await winSwap.getByRole('button').click();

  // Swap: Confirm waits for the count, then the chosen starter cards leave.
  const need = incomingIds.length;
  await expect(page.getByRole('heading', { name: `Pick ${need} cards to cut` })).toBeFocused();
  const slots = page.locator('.g-slot');
  await expect(slots).toHaveCount(20);
  // A hold on a deck face (touch down, 450 ms, then the click on release) must not mark it as leaving.
  const slotFace = slots.first().locator('[data-zoom]');
  await slotFace.dispatchEvent('pointerdown', { pointerType: 'touch', bubbles: true });
  await page.waitForTimeout(450);
  await slotFace.dispatchEvent('click');
  await expect(page.getByText(`0 of ${need}`)).toBeVisible();
  await expect(slots.first()).toHaveAttribute('aria-pressed', 'false');
  const confirm = page.getByRole('button', { name: 'Confirm swap' });
  await expect(confirm).toBeDisabled();
  const startIds = await slots.evaluateAll((els) => els.map((e) => e.querySelector('[data-zoom]')!.getAttribute('data-zoom')!));
  const leaving: string[] = [];
  for (let i = 0; i < 20 && leaving.length < need; i++) {
    if (incomingIds.includes(startIds[i])) continue;
    await slots.nth(i).click();
    leaving.push(startIds[i]);
    if (leaving.length < need) await expect(confirm).toBeDisabled();
  }
  await expect(page.getByText(`${need} of ${need}`)).toBeVisible();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByRole('heading', { name: 'Fight 2 of 6' })).toBeVisible();

  const after: Record<string, number> = (await saved(page)).deck;
  const expected = { ...before };
  for (const id of leaving) expected[id] -= 1;
  for (const id of incomingIds) expected[id] = (expected[id] ?? 0) + 1;
  for (const id of Object.keys(expected)) if (!expected[id]) delete expected[id];
  expect(after).toEqual(expected);

  // The swapped deck is saved: it is still there after a reload.
  await page.reload();
  await page.getByRole('button', { name: 'Continue Gauntlet' }).click();
  await expect(page.getByRole('heading', { name: 'Fight 2 of 6' })).toBeVisible();
  expect((await saved(page)).deck).toEqual(expected);

  // The next battle is played with exactly that deck: 20 cards, none more than twice by name.
  await opponentButtons(page).nth(0).click();
  await page.getByRole('button', { name: /^Battle / }).click();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => { const me = (await state(request)).players[0]; return me.handCount + me.deckCount; }).toBe(20);
  const deck: string[] = (await saved(page)).inProgress.yourDeck;
  expect(deck).toHaveLength(20);
  expect((await state(request)).players[0].hand.every((c: { id: string }) => deck.includes(c.id))).toBe(true);
  expect([...deck].sort()).toEqual(Object.entries(after).flatMap(([id, n]) => Array<string>(n).fill(id)).sort());
  for (const id of new Set(incomingIds)) expect(deck).toContain(id);
  const byId: Record<string, string> = await page.evaluate(async () => Object.fromEntries((await (await fetch('/data/cards.json')).json()).map((c: { id: string; name: string }) => [c.id, c.name])));
  const perName = new Map<string, number>();
  for (const id of deck) perName.set(byId[id], (perName.get(byId[id]) ?? 0) + 1);
  expect(Math.max(...perName.values())).toBeLessThanOrEqual(2);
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
  await expect.poll(async () => (await saved(page)).inProgress?.bot?.deck?.length).toBe(20);
  const firstRun = await saved(page);
  const first = { seed: firstRun.inProgress.seed as number, opponentId: firstRun.opponentId as string };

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
  await expect.poll(async () => (await saved(page)).inProgress?.bot?.deck?.length).toBe(20);
  const againRun = await saved(page);
  const again: Pin = againRun.inProgress;
  expect(againRun.opponentId).toBe(first.opponentId);
  expect(again.seed).toBe(first.seed);
  await page.reload();
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect.poll(async () => (await apiState(page)).players[1].energyTypes).toEqual(again.bot.energy);
});
