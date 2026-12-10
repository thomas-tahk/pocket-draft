import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { FIXTURE_DATA, FIXTURE_DECKS } from './fixture';
import { beginBattle, chooseOpponent, newGauntlet, recordResult, skipReward, updateBattle, type GauntletRun } from './run';
import { GAUNTLET_KEY, createGauntletStore } from './store';

const D = FIXTURE_DATA;
const fresh = () => {
  const r = newGauntlet(11, 'grass', D);
  return chooseOpponent(r, r.options[1]);
};
const opponentOf = (r: GauntletRun) => FIXTURE_DECKS.opponents.find((o) => o.id === r.opponentId)!;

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
  assert.deepEqual(r.inProgress?.botDeck, opp.cards);
  assert.deepEqual(r.inProgress?.botEnergy, opp.energy);
  assert.equal(r.inProgress?.opponentId, opp.id);
  assert.equal(r.inProgress?.yourDeck.length, 20);
  assert.deepEqual(r.inProgress?.energy, ['Grass']);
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

test('a battle never times out: one left long ago still resumes', () => {
  let r = beginBattle(fresh(), FIXTURE_DECKS);
  r = updateBattle(r, { leftAt: '2020-01-01T00:00:00Z', closedAt: '2020-01-01T00:00:00Z' });
  assert.equal(beginBattle(r, FIXTURE_DECKS), r);
  assert.equal(r.lives, 3);
  assert.equal(r.status, 'active');
});

test('updateBattle saves the log and leave time; a result clears the battle', () => {
  let r = beginBattle(fresh(), FIXTURE_DECKS);
  r = updateBattle(r, { log: [{ bot: 1 }], leftAt: '2026-12-10T00:00:00Z' });
  assert.deepEqual(r.inProgress?.log, [{ bot: 1 }]);
  assert.equal(recordResult(r, 'tie').inProgress, undefined);
});

test('the replay after a loss or tie gets a new battle seed, same opponent', () => {
  const a = beginBattle(fresh(), FIXTURE_DECKS);
  const afterTie = beginBattle(recordResult(a, 'tie'), FIXTURE_DECKS);
  const afterLoss = beginBattle(skipReward(recordResult(afterTie, 'loss'), D), FIXTURE_DECKS);
  const seeds = [a, afterTie, afterLoss].map((r) => r.inProgress?.seed);
  assert.equal(new Set(seeds).size, 3);
  assert.equal(afterLoss.inProgress?.opponentId, a.inProgress?.opponentId);
});

test('the battle seed is reproducible from the run seed', () => {
  assert.equal(beginBattle(fresh(), FIXTURE_DECKS).inProgress?.seed, beginBattle(fresh(), FIXTURE_DECKS).inProgress?.seed);
});

test('a run survives JSON exactly', () => {
  const r = beginBattle(fresh(), FIXTURE_DECKS);
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
});

test('store: a reload resumes the run and the pinned opponent deck', async () => {
  const storage = memoryStorage();
  const first = createGauntletStore(storage);
  first.getState().setRun(beginBattle(fresh(), FIXTURE_DECKS));
  const pinned = first.getState().run?.inProgress?.botDeck;
  assert.ok(storage.raw.has(GAUNTLET_KEY));

  const reloaded = createGauntletStore(storage);
  await reloaded.persist.rehydrate();
  assert.deepEqual(reloaded.getState().run?.inProgress?.botDeck, pinned);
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
