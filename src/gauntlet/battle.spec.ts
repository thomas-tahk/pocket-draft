import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { FIXTURE_DATA, FIXTURE_DECKS } from './fixture';
import { beginBattle, chooseOpponent, inProgressOf, newGauntlet, recordResult, skipReward, updateBattle, type GauntletRun } from './run';
import { GAUNTLET_KEY, createGauntletStore } from './store';

const D = FIXTURE_DATA;
const fresh = () => {
  const r = newGauntlet(11, 'grass', D);
  return chooseOpponent(r, r.options[1]);
};
const opponentOf = (r: GauntletRun) => FIXTURE_DECKS.opponents.find((o) => o.id === (r.phase === 'fight' ? r.opponentId : null))!;

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    raw: m,
  };
}

test('beginBattle pins the chosen opponent deck, energy and your deck', () => {
  const r = beginBattle(fresh(), FIXTURE_DECKS);
  const opp = opponentOf(r);
  assert.deepEqual(inProgressOf(r)?.bot, { deck: opp.cards, energy: opp.energy });
  assert.equal(inProgressOf(r)?.yourDeck.length, 20);
  assert.deepEqual(inProgressOf(r)?.energy, ['Grass']);
});

test('beginBattle needs a chosen opponent', () => {
  const r = newGauntlet(11, 'grass', D);
  assert.equal(beginBattle(r, FIXTURE_DECKS), r);
});

test('beginBattle on a battle in progress resumes it, even if the decks file has changed', () => {
  const r = beginBattle(fresh(), FIXTURE_DECKS);
  const changed = { ...FIXTURE_DECKS, opponents: FIXTURE_DECKS.opponents.map((o) => ({ ...o, cards: [...o.cards].reverse() })) };
  assert.equal(beginBattle(r, changed), r);
});

test('updateBattle saves the log and leave time; a result clears the battle', () => {
  let r = beginBattle(fresh(), FIXTURE_DECKS);
  r = updateBattle(r, { log: [{ bot: 1 }], leftAt: '2026-12-10T00:00:00Z' });
  assert.deepEqual(inProgressOf(r)?.log, [{ bot: 1 }]);
  assert.equal(inProgressOf(recordResult(r, 'tie')), undefined);
});

test('the replay after a loss or tie gets a new battle seed, same opponent', () => {
  const a = beginBattle(fresh(), FIXTURE_DECKS);
  const afterTie = beginBattle(recordResult(a, 'tie'), FIXTURE_DECKS);
  const afterLoss = beginBattle(skipReward(recordResult(afterTie, 'loss'), D), FIXTURE_DECKS);
  const seeds = [a, afterTie, afterLoss].map((r) => inProgressOf(r)?.seed);
  assert.equal(new Set(seeds).size, 3);
  assert.equal(afterLoss.phase === 'fight' && afterLoss.opponentId, a.phase === 'fight' && a.opponentId);
});

test('the battle seed is reproducible from the run seed', () => {
  assert.equal(inProgressOf(beginBattle(fresh(), FIXTURE_DECKS))?.seed, inProgressOf(beginBattle(fresh(), FIXTURE_DECKS))?.seed);
});

test('a run survives JSON exactly', () => {
  const r = beginBattle(fresh(), FIXTURE_DECKS);
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
});

test('store: a reload resumes the run and the pinned opponent deck', async () => {
  const storage = memoryStorage();
  const first = createGauntletStore(storage);
  first.getState().setRun(beginBattle(fresh(), FIXTURE_DECKS));
  const pinned = inProgressOf(first.getState().run)?.bot?.deck;
  assert.ok(storage.raw.has(GAUNTLET_KEY));

  const reloaded = createGauntletStore(storage);
  await reloaded.persist.rehydrate();
  assert.deepEqual(inProgressOf(reloaded.getState().run)?.bot?.deck, pinned);
  assert.deepEqual(reloaded.getState().run, first.getState().run);
});

test('store: no run until one starts; clearing forgets it', async () => {
  const storage = memoryStorage();
  const store = createGauntletStore(storage);
  assert.equal(store.getState().run, null);
  store.getState().setRun(fresh());
  store.getState().setRun(null);
  const reloaded = createGauntletStore(storage);
  await reloaded.persist.rehydrate();
  assert.equal(reloaded.getState().run, null);
});

test('store uses its own key, not the draft run key', () => {
  assert.equal(GAUNTLET_KEY, 'pocket-draft-gauntlet');
});

// A stored run from before the phase union (a status field, no outcome) or any other shape the app
// does not know must not crash the load: the player starts fresh.
const OLD = { seed: 1, starterId: 'grass', deck: {}, energy: [], weakTo: [], stop: 0, options: [], lives: 3, results: [] };
const MALFORMED: [string, unknown][] = [
  ['an old finished run with a status and no outcome', { ...OLD, stop: 6, lives: 0, status: 'lost', phase: 'over' }],
  ['an old fight without an opponent', { ...OLD, opponentId: null, status: 'active', phase: 'fight' }],
  ['a battle saved with botDeck and no bot', { ...OLD, phase: 'fight', opponentId: 'x', inProgress: { seed: 1, yourDeck: [], log: [], leftAt: null, botDeck: [] } }],
  ['a string', 'nonsense'],
  ['an empty object', {}],
];
for (const [name, stored] of MALFORMED) {
  test(`store: ${name} loads as no run`, async () => {
    const storage = memoryStorage();
    storage.setItem(GAUNTLET_KEY, JSON.stringify({ state: { run: stored }, version: 1 }));
    const store = createGauntletStore(storage);
    await store.persist.rehydrate();
    assert.equal(store.getState().run, null);
  });
}
