import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { ALL_CARDS, FIXTURE_DATA, FIXTURE_DECKS } from './fixture';
import {
  applySwap, chooseEnergy, chooseOpponent, newGauntlet, recordResult, skipReward, type GauntletRun,
} from './run';
import { rewardOffers, rewardSeed, type Offer } from './offers';
import { tierOf } from '../draft/tiers';

const opp = (r: GauntletRun) => (r.phase === 'fight' ? r.opponentId : null);
const D = FIXTURE_DATA;
const byId = new Map(ALL_CARDS.map((c) => [c.id, c]));
const nameOf = (id: string) => byId.get(id)!.name;

const moveOn = (r: GauntletRun) => {
  r = skipReward(r, D);
  return r.phase === 'energy' ? chooseEnergy(r, null, D) : r;
};

// A run at the reward after beating its (fightsBefore+1)th fight, deck = the starter.
function atReward(seed: number, fightsBefore = 0, starter = 'grass'): GauntletRun {
  let r = newGauntlet(seed, starter, D);
  for (let i = 0; i < fightsBefore; i++) r = moveOn(recordResult(chooseOpponent(r, r.options[0]), 'win'));
  return recordResult(chooseOpponent(r, r.options[0]), 'win');
}
// The same, but after losing the first fight (the consolation reward).
const afterLoss = (seed: number) => recordResult(chooseOpponent(newGauntlet(seed, 'grass', D), newGauntlet(seed, 'grass', D).options[0]), 'loss');

const copiesByName = (deck: Record<string, number>) => {
  const m = new Map<string, number>();
  for (const [id, n] of Object.entries(deck)) m.set(nameOf(id), (m.get(nameOf(id)) ?? 0) + n);
  return m;
};
const offersFor = (r: GauntletRun, seed = 5) => rewardOffers(r, seed, D);
const faced = (r: GauntletRun) => FIXTURE_DECKS.opponents.find((o) => o.id === r.results[r.results.length - 1].opponentId)!;
const leavingFor = (r: GauntletRun, offer: Offer) =>
  Object.entries(r.deck).flatMap(([id, n]) => (offer.cards.includes(id) ? [] : Array<string>(n).fill(id))).slice(0, offer.cards.length);

// A deck with no Trainers and no Pokémon of the opponent's type.
const GRASS_NO_TRAINERS: Record<string, number> = {
  'grass-b1': 2, 'grass-b2': 2, 'grass-b3': 2, 'grass-b6': 2, 'grass-pup': 2, 'grass-dog': 2,
  'grass-kit': 2, 'grass-cat': 2, 'cl-b1': 2, 'cl-b2': 2,
};
const withLast = (r: GauntletRun, opponentId: string): GauntletRun => ({
  ...r, deck: GRASS_NO_TRAINERS, results: [{ ...r.results[r.results.length - 1], opponentId }],
});

test('3 offers: one from the deck faced, two from the energy zone', () => {
  const offers = offersFor(atReward(1));
  assert.equal(offers.length, 3);
  assert.equal(offers.filter((o) => o.source === 'beaten').length, 1);
  assert.equal(offers.filter((o) => o.source === 'zone').length, 2);
});

test('an offer is two copies of a card or a 2+2 line, never a lone 1-1 line', () => {
  let sawLine = false;
  for (let seed = 1; seed <= 150; seed++) {
    for (const o of offersFor(atReward(seed, seed % 3), seed)) {
      const c = o.cards;
      if (c.length === 2) {
        assert.equal(c[0], c[1]);
        continue;
      }
      sawLine = true;
      assert.equal(c.length, 4);
      assert.ok(c[0] === c[1] && c[2] === c[3] && c[0] !== c[2], c.join());
      assert.equal(byId.get(c[2])!.evolvesFrom, nameOf(c[0]));
    }
  }
  assert.ok(sawLine);
});

test('the win-swap offer comes from the deck faced', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const r = atReward(seed);
    const o = offersFor(r).find((x) => x.source === 'beaten')!;
    assert.ok(o.cards.some((id) => faced(r).cards.includes(id)), `seed ${seed}`);
  }
});

test('win-swap picks a Pokémon you can power, Colorless counts', () => {
  const r = withLast(atReward(1), 't1-grass-a');
  for (let seed = 1; seed <= 40; seed++) {
    const card = byId.get(offersFor(r, seed).find((x) => x.source === 'beaten')!.cards.at(-1)!)!;
    assert.ok(card.cardType === 'Grass' || card.cardType === 'Colorless', card.name);
  }
});

test('win-swap picks a Trainer when there is no Pokémon you can power', () => {
  const r = withLast(atReward(1), 't1-fire-a');
  for (let seed = 1; seed <= 40; seed++) {
    const card = byId.get(offersFor(r, seed).find((x) => x.source === 'beaten')!.cards[0])!;
    assert.equal(card.cardType, 'Trainer');
  }
});

test('offers are reproducible from the seed, and differ across seeds', () => {
  const r = atReward(2);
  assert.deepEqual(offersFor(r, 9), offersFor(r, 9));
  assert.ok(new Set(Array.from({ length: 10 }, (_, i) => JSON.stringify(offersFor(r, i)))).size > 1);
});

test('rewardSeed is stable for a run and point in it', () => {
  const r = atReward(2);
  assert.equal(rewardSeed(r), rewardSeed({ ...r }));
  assert.notEqual(rewardSeed(r), rewardSeed(atReward(3)));
});

test('never a 3rd copy: a deck holding 1 copy is not offered 2 more', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const base = atReward(seed, seed % 3);
    const r = { ...base, deck: { ...base.deck, 'grass-b1': 1 } }; // 1 copy of Basic 1
    for (const o of offersFor(r, seed)) assert.ok(!o.cards.some((id) => nameOf(id) === 'Grass Basic 1'), `seed ${seed}`);
  }
});

test('a deck holding 1 copy of a lower stage gets no 2+2 line for it', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const base = atReward(seed, 3);
    const r = { ...base, deck: { ...base.deck, 'grass-b1': 1, 'fire-kit': 1, 'grass-b2': 1 } };
    for (const o of offersFor(r, seed)) assert.ok(!o.cards.some((id) => nameOf(id) === 'Fire Cat'), `seed ${seed}`);
  }
});

test('the three offers never share a card name', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const perOffer = offersFor(atReward(seed), seed).map((o) => new Set(o.cards.map(nameOf)));
    assert.equal(new Set(perOffer.flatMap((s) => [...s])).size, perOffer.reduce((n, s) => n + s.size, 0));
  }
});

test('an evolution alone is offered only when you hold two of its lower stage', () => {
  let sawAlone = false;
  for (let seed = 1; seed <= 200; seed++) {
    const r = atReward(seed, 3);
    for (const o of offersFor(r, seed)) {
      const evo = byId.get(o.cards[0])!;
      if (o.cards.length !== 2 || !evo.evolvesFrom) continue;
      sawAlone = true;
      assert.ok((copiesByName(r.deck).get(evo.evolvesFrom) ?? 0) >= 2, `${evo.name} (seed ${seed})`);
    }
  }
  assert.ok(sawAlone);
});

test('a line offer brings both lower stages when you hold none', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = atReward(seed, 3);
    for (const o of offersFor(r, seed).filter((x) => x.cards.length === 4)) {
      assert.equal(copiesByName(r.deck).get(nameOf(o.cards[0])) ?? 0, 0);
    }
  }
});

test('zone offers lean to the Energy Zone types', () => {
  const grassShare = (energy: string[]) => shareOf('Grass', energy);
  assert.ok(grassShare(['Grass']) > 2 * grassShare(['Fire']));
});

function shareOf(type: string, energy: string[]): number {
  let hit = 0;
  let total = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const r = { ...atReward(seed), energy };
    for (const o of offersFor(r, seed).filter((x) => x.source === 'zone')) {
      total++;
      if (byId.get(o.cards[o.cards.length - 1])!.cardType === type) hit++;
    }
  }
  return hit / total;
}

test('a second energy type only shapes offers once taken', () => {
  let r = atReward(1, 2);
  assert.equal(r.results[r.results.length - 1].stop, 2);
  r = skipReward(r, D);
  assert.equal(r.phase, 'energy');
  assert.deepEqual(r.energy, ['Grass']);
  assert.ok(shareOf('Water', ['Grass', 'Water']) > 2 * shareOf('Water', ['Grass']));
});

const exCount = (r: GauntletRun, seeds: number) =>
  Array.from({ length: seeds }, (_, s) => offersFor(r, s + 1).filter((o) => o.source === 'zone'))
    .flat()
    .filter((o) => o.cards.some((id) => tierOf(byId.get(id)!) === 1)).length;

test('strength rises by stage: no ex in fights 1-2, ex after the Leader', () => {
  assert.equal(exCount(atReward(1, 0), 100), 0);
  assert.equal(exCount(atReward(1, 1), 100), 0);
  assert.ok(exCount(atReward(1, 2), 100) > 0);
  assert.ok(exCount(atReward(1, 3), 100) > 0);
});

test('consolation after a loss: a normal reward from the deck that beat you', () => {
  const r = afterLoss(4);
  assert.equal(r.phase, 'reward');
  const offers = offersFor(r);
  assert.equal(offers.length, 3);
  assert.ok(offers.find((o) => o.source === 'beaten')!.cards.some((id) => faced(r).cards.includes(id)));
});

test('a consolation swap goes back to the same opponent, with the new deck', () => {
  const r = afterLoss(4);
  const offer = offersFor(r)[1];
  const out = applySwap(r, offer, leavingFor(r, offer), D);
  assert.ok(out.ok);
  if (!out.ok) return;
  assert.equal(out.run.phase, 'fight');
  assert.equal(opp(out.run), r.results[r.results.length - 1].opponentId);
  assert.equal(out.run.lives, 2);
});

test('applySwap keeps the deck exactly 20, for a pair and for a line', () => {
  let sizes = new Set<number>();
  for (let seed = 1; seed <= 100 && sizes.size < 2; seed++) {
    const r = atReward(seed, 3);
    for (const offer of offersFor(r, seed)) {
      const out = applySwap(r, offer, leavingFor(r, offer), D);
      assert.ok(out.ok, JSON.stringify(out));
      if (!out.ok) return;
      assert.equal(Object.values(out.run.deck).reduce((a, b) => a + b, 0), 20);
      sizes = new Set([...sizes, offer.cards.length]);
    }
  }
  assert.deepEqual([...sizes].sort(), [2, 4]);
});

test('applySwap refuses the wrong number leaving', () => {
  const r = atReward(1);
  const offer = offersFor(r)[0];
  const ids = Object.keys(r.deck);
  assert.equal(applySwap(r, offer, [ids[0]], D).ok, false);
  assert.equal(applySwap(r, offer, [], D).ok, false);
  assert.equal(applySwap(r, offer, [ids[0], ids[0], ids[1]], D).ok, false);
});

test('applySwap refuses a line unless 4 leave', () => {
  const r = atReward(1);
  const line: Offer = { source: 'zone', cards: ['fire-kit', 'fire-kit', 'fire-cat', 'fire-cat'] };
  assert.equal(applySwap(r, line, ['grass-b1', 'grass-b1'], D).ok, false);
  assert.ok(applySwap(r, line, ['grass-b1', 'grass-b1', 'grass-b2', 'grass-b2'], D).ok);
});

test('applySwap refuses a card not in the deck, or more copies than you own', () => {
  const r = atReward(1);
  const offer = offersFor(r)[0];
  assert.equal(applySwap(r, offer, ['fire-b1', 'fire-b2'], D).ok, false);
  const oneCopy = { ...r, deck: { ...r.deck, 'grass-b1': 1, 'grass-b6': 1 } };
  assert.equal(applySwap(oneCopy, offer, ['grass-b1', 'grass-b1'], D).ok, false);
});

test('applySwap refuses a swap that would leave a 3rd copy', () => {
  const r = atReward(1);
  const bad: Offer = { source: 'zone', cards: ['grass-b1', 'grass-b1'] }; // the deck already holds 2
  assert.equal(applySwap(r, bad, ['grass-b2', 'grass-b2'], D).ok, false);
});

test('applySwap only works at a reward', () => {
  const r = newGauntlet(1, 'grass', D);
  assert.equal(applySwap(r, { source: 'zone', cards: ['grass-b6', 'grass-b6'] }, ['grass-b1', 'grass-b1'], D).ok, false);
});

test('skipping the reward keeps the deck and moves on', () => {
  const r = atReward(1);
  const out = skipReward(r, D);
  assert.deepEqual(out.deck, r.deck);
  assert.equal(out.phase, 'choose');
});

test('after a Leader: reward, then an energy choice, then choosing the next opponent', () => {
  let r = atReward(1, 2);
  assert.equal(r.phase, 'reward');
  r = skipReward(r, D);
  assert.equal(r.phase, 'energy');
  r = chooseEnergy(r, 'Water', D);
  assert.deepEqual(r.energy, ['Grass', 'Water']);
  assert.equal(r.phase, 'choose');
  assert.equal(r.stop, 3);
});

test('after a Leader: keeping one type is allowed', () => {
  const r = chooseEnergy(skipReward(atReward(1, 2), D), null, D);
  assert.deepEqual(r.energy, ['Grass']);
  assert.equal(r.phase, 'choose');
});

test('energy choice refuses a duplicate, Colorless, or a third type', () => {
  const r = skipReward(atReward(1, 2), D);
  assert.equal(chooseEnergy(r, 'Grass', D), r);
  assert.equal(chooseEnergy(r, 'Colorless', D), r);
  assert.equal(chooseEnergy(r, 'Dragon', D), r); // not a choosable Energy Zone type: the engine refuses it
  const two = chooseEnergy(r, 'Fire', D);
  assert.equal(chooseEnergy(two, 'Water', D), two);
});

test('a non-Leader reward has no energy choice', () => {
  assert.equal(skipReward(atReward(1, 0), D).phase, 'choose');
  assert.equal(chooseEnergy(atReward(1, 0), 'Fire', D).energy.length, 1);
});

test('a swap after a Leader also goes to the energy choice', () => {
  const r = atReward(1, 2);
  const offer = offersFor(r)[0];
  const out = applySwap(r, offer, leavingFor(r, offer), D);
  assert.ok(out.ok && out.run.phase === 'energy');
});

test('applySwap refuses a deck left with no Basic Pokémon', () => {
  const r = atReward(1);
  const deck = {
    'grass-b1': 2, 'grass-dog': 2, 'grass-wolf': 2, 'fire-dog': 2, 'fire-wolf': 2,
    'water-dog': 2, 'water-wolf': 2, 'lightning-dog': 2, 'tr-potion': 2, 'tr-research': 2,
  };
  const offer: Offer = { source: 'zone', cards: ['tr-ball', 'tr-ball'] };
  const lastBasic = applySwap({ ...r, deck }, offer, ['grass-b1', 'grass-b1'], D);
  assert.equal(lastBasic.ok, false);
  assert.ok(applySwap({ ...r, deck }, offer, ['grass-dog', 'grass-dog'], D).ok);
});

test('no win-swap offer when neither a Pokémon you can power nor a Trainer fits', () => {
  const r = withLast(atReward(1), 't1-fire-a');
  const deck = { ...r.deck, 'tr-ball': 2, 'tr-potion': 2, 'tr-research': 2 }; // every Trainer they run is capped
  for (let seed = 1; seed <= 20; seed++) {
    const offers = offersFor({ ...r, deck }, seed);
    assert.equal(offers.length, 3);
    assert.equal(offers.filter((o) => o.source === 'beaten').length, 0);
  }
});

// A line offer's Basics come from cards the engine can play, not just the first printing by id.
test('a 2+2 line never brings a Basic the engine cannot play', () => {
  const unsupported = { ...byId.get('fire-kit')!, id: 'a-fire-kit' }; // sorts before the working printing
  const allCards = [...ALL_CARDS, unsupported];
  const working = new Set(ALL_CARDS.map((c) => c.id));
  const lineBasics = (data: typeof D) => {
    const ids = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      for (const o of rewardOffers(atReward(seed, 3), seed, data).filter((x) => x.cards.length === 4)) o.cards.forEach((id) => ids.add(id));
    }
    return ids;
  };
  assert.ok(lineBasics({ ...D, allCards }).has('a-fire-kit'), 'without the working set the first printing is taken');
  const safe = lineBasics({ ...D, allCards, working });
  assert.ok(safe.has('fire-kit'));
  assert.ok(!safe.has('a-fire-kit'));
});
