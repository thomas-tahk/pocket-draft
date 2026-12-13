import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { FIXTURE_DATA, FIXTURE_DECKS } from './fixture';
import {
  LIVES, ROUTE_SHAPE, beatenIds, chooseEnergy, chooseOpponent, newGauntlet, quitGauntlet, recordResult, skipReward, type GauntletRun,
} from './run';
import type { RunBattle } from '../stores/run';

const D = FIXTURE_DATA;
const opp = (r: GauntletRun) => (r.phase === 'fight' ? r.opponentId : null);
const fresh = (seed = 1) => newGauntlet(seed, 'grass', D);
const typeOf = (id: string) => FIXTURE_DECKS.opponents.find((o) => o.id === id)!.type;
const tierOf = (id: string) => FIXTURE_DECKS.opponents.find((o) => o.id === id)!.tier;
const battle = (seed: number, result: RunBattle['result']): RunBattle => ({
  result, seed, yourDeck: [], botDeck: [], actions: [], endedAt: '2026-12-10T00:00:00Z',
});

// At the fight with the first option chosen.
const atFight = (r: GauntletRun) => chooseOpponent(r, r.options[0]);

// Win the fight at hand and pass the reward (and energy choice) without taking anything.
function winAndMoveOn(r: GauntletRun): GauntletRun {
  r = skipReward(recordResult(atFight(r), 'win'), D);
  return r.phase === 'energy' ? chooseEnergy(r, null, D) : r;
}

function reachStop(stop: number, seed = 1): GauntletRun {
  let r = fresh(seed);
  while (r.stop < stop) r = winAndMoveOn(r);
  return r;
}

test('a run has 6 fights: t1, t1, leader, t2, t2, champion', () => {
  assert.deepEqual(ROUTE_SHAPE, ['t1', 't1', 'leader', 't2', 't2', 'champion']);
});

test('every stop shows 2 opponents of that stop\'s tier', () => {
  for (let seed = 1; seed <= 30; seed++) {
    let r = fresh(seed);
    for (let stop = 0; stop < 6; stop++) {
      assert.equal(r.options.length, 2, `seed ${seed} stop ${stop}`);
      assert.equal(r.phase, 'choose');
      for (const id of r.options) assert.equal(tierOf(id), ROUTE_SHAPE[stop]);
      r = winAndMoveOn(r);
    }
  }
});

test('the two options at a stop are different opponents', () => {
  for (let seed = 1; seed <= 30; seed++) assert.notEqual(fresh(seed).options[0], fresh(seed).options[1]);
});

test('same seed, same options; seeds differ', () => {
  assert.deepEqual(fresh(7).options, fresh(7).options);
  assert.deepEqual(reachStop(4, 7).options, reachStop(4, 7).options);
  assert.ok(new Set(Array.from({ length: 20 }, (_, i) => fresh(i + 1).options.join())).size > 1);
});

test('a beaten opponent never comes back', () => {
  for (let seed = 1; seed <= 40; seed++) {
    let r = fresh(seed);
    for (let stop = 0; stop < 6; stop++) {
      for (const id of r.options) assert.ok(!beatenIds(r).includes(id), `seed ${seed} stop ${stop}`);
      r = winAndMoveOn(r);
    }
  }
});

test('an opponent passed over may come back', () => {
  // t2 has 4 opponents and 2 stops: the 2 passed over at stop 3 are candidates again at stop 4
  let back = false;
  for (let seed = 1; seed <= 60 && !back; seed++) {
    const r = reachStop(3, seed);
    const passed = r.options.find((id) => id !== r.options[0])!;
    const next = winAndMoveOn(r);
    back = next.options.includes(passed);
  }
  assert.ok(back);
});

test('fights 1-2 never show a type the starter is weak to', () => {
  for (let seed = 1; seed <= 60; seed++) {
    let r = fresh(seed);
    assert.deepEqual(r.weakTo, ['Fire']);
    for (let stop = 0; stop < 2; stop++) {
      for (const id of r.options) assert.notEqual(typeOf(id), 'Fire', `seed ${seed} stop ${stop}`);
      r = winAndMoveOn(r);
    }
  }
});

test('later stops may show a type the starter is weak to', () => {
  const fire = (seed: number) => reachStop(3, seed).options.some((id) => typeOf(id) === 'Fire');
  assert.ok(Array.from({ length: 40 }, (_, i) => fire(i + 1)).some(Boolean));
});

const withTier1 = (ids: string[]) => ({ ...D, decks: { ...D.decks, opponents: D.decks.opponents.filter((o) => o.tier !== 't1' || ids.includes(o.id)) } });

test('a pool too thin to avoid the weak type relaxes that rule only', () => {
  const thin = withTier1(['t1-fire-a', 't1-fire-b', 't1-water-a']);
  assert.equal(newGauntlet(3, 'grass', thin).options.length, 2);
});

test('with fewer than 2 unbeaten left a stop shows 1, never a beaten one', () => {
  const thin = withTier1(['t1-water-a', 't1-water-b']);
  let r = newGauntlet(3, 'grass', thin);
  const first = r.options[0];
  r = skipReward(recordResult(chooseOpponent(r, first), 'win'), thin);
  assert.equal(r.options.length, 1);
  assert.notEqual(r.options[0], first);
});

test('weakTo counts only the starter Pokémon of its own Energy type', () => {
  const cl = { ...D.allCards.find((c) => c.id === 'cl-b1')!, weakness: 'Fighting' as const };
  const data = {
    ...D,
    allCards: D.allCards.map((c) => (c.id === 'cl-b1' ? cl : c)),
    decks: { ...D.decks, starters: [{ ...D.decks.starters[0], cards: [...D.decks.starters[0].cards.slice(2), 'cl-b1', 'cl-b1'] }] },
  };
  assert.deepEqual(newGauntlet(1, 'grass', data).weakTo, ['Fire']);
});

test('only an offered opponent can be chosen', () => {
  const r = fresh();
  assert.equal(chooseOpponent(r, 'champ-fire'), r);
  const chosen = chooseOpponent(r, r.options[1]);
  assert.equal(chosen.phase, 'fight');
  assert.equal(opp(chosen), r.options[1]);
  assert.equal(chooseOpponent(chosen, r.options[0]), chosen);
});

test('new run: 3 lives, starter deck and energy, choosing the first opponent', () => {
  const r = fresh();
  assert.equal(r.lives, LIVES);
  assert.equal(LIVES, 3);
  assert.equal(r.stop, 0);
  assert.equal(r.phase, 'choose');
  assert.notEqual(r.phase, 'over');
  assert.equal(Object.values(r.deck).reduce((a, b) => a + b, 0), 20);
  assert.deepEqual(r.energy, ['Grass']);
});

test('new run: unknown starter throws', () => {
  assert.throws(() => newGauntlet(1, 'nope', D), /starter/i);
});

test('win goes to the reward, then on to choosing the next opponent', () => {
  let r = recordResult(atFight(fresh()), 'win');
  assert.equal(r.phase, 'reward');
  assert.equal(r.stop, 1);
  assert.equal(r.lives, 3);
  assert.deepEqual(r.results.map((x) => [x.stop, x.result]), [[0, 'win']]);
  r = skipReward(r, D);
  assert.equal(r.phase, 'choose');
  assert.equal(r.options.length, 2);
  assert.equal(opp(r), null);
});

test('loss costs a life, then a consolation reward, then the same opponent again', () => {
  const start = atFight(fresh());
  let r = recordResult(start, 'loss');
  assert.equal(r.lives, 2);
  assert.equal(r.stop, 0);
  assert.equal(r.phase, 'reward');
  assert.notEqual(r.phase, 'over');
  r = skipReward(r, D);
  assert.equal(r.phase, 'fight');
  assert.equal(opp(r), opp(start));
  assert.equal(r.stop, 0);
});

test('tie replays the same opponent at no cost, no reward', () => {
  const start = atFight(fresh());
  const r = recordResult(start, 'tie');
  assert.equal(r.lives, 3);
  assert.equal(r.phase, 'fight');
  assert.equal(opp(r), opp(start));
  assert.equal(r.results[0].result, 'tie');
});

test('0 lives = run lost, no consolation, nothing more is recorded', () => {
  let r = atFight(fresh());
  for (let i = 0; i < 2; i++) r = skipReward(recordResult(r, 'loss'), D);
  r = recordResult(r, 'loss');
  assert.equal(r.lives, 0);
  assert.equal(r.phase === 'over' && r.outcome, 'lost');
  assert.equal(r.phase, 'over');
  assert.equal(recordResult(r, 'win'), r);
});

test('beating the Champion wins the run', () => {
  const r = recordResult(atFight(reachStop(5)), 'win');
  assert.equal(r.phase === 'over' && r.outcome, 'won');
  assert.equal(r.phase, 'over');
});

test('a result is only taken at a fight', () => {
  const r = recordResult(atFight(fresh()), 'win');
  assert.equal(recordResult(r, 'loss'), r);
  const choosing = fresh();
  assert.equal(recordResult(choosing, 'win'), choosing);
});

test('the same battle recorded twice counts once', () => {
  const r = recordResult(atFight(fresh()), 'tie', battle(99, 'tie'));
  assert.equal(recordResult(r, 'tie', battle(99, 'tie')), r);
});

test('quit ends an active run', () => {
  const r = quitGauntlet(fresh());
  assert.equal(r.phase === 'over' && r.outcome, 'quit');
  assert.equal(r.phase, 'over');
});
