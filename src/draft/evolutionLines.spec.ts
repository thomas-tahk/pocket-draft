import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Card, RawCard } from '../types/card';
import { toFullCardPool } from '../data/loader';
import { buildCollection } from './expansions';
import { applyChange, deadCards, fixAllAdds, lineAdds, lineContext, lineStatus, lowerStages } from './evolutionLines';

const pool = toFullCardPool(JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as RawCard[]);
const byId = new Map(pool.map((c) => [c.id, c]));

function card(name: string): Card {
  const found = pool.find((c) => c.name === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
}

const context = (owned: string[]) => lineContext(byId, owned.map(card));
const deckOf = (...names: string[]) => applyChange({}, names.map(card), []);
const names = (cards: Card[]) => cards.map((c) => c.name);
const reasons = (deck: Record<string, number>, owned: string[] = []) =>
  deadCards(deck, context(owned)).map((d) => `${d.card.name}: ${d.reason}`);

test('a Stage 1 needs the card it evolves from', () => {
  expect(reasons(deckOf('Gyarados'))).toEqual(['Gyarados: No Magikarp']);
  expect(reasons(deckOf('Gyarados', 'Magikarp'))).toEqual([]);
});

test('a Stage 2 needs its Basic, and its Stage 1 or Rare Candy', () => {
  expect(reasons(deckOf('Blastoise'))).toEqual(['Blastoise: No Squirtle, and no Wartortle or Rare Candy']);
  expect(reasons(deckOf('Blastoise', 'Rare Candy'))).toEqual(['Blastoise: No Squirtle']);
  expect(reasons(deckOf('Blastoise', 'Rare Candy', 'Squirtle'))).toEqual([]);
  expect(reasons(deckOf('Blastoise', 'Squirtle'))).toEqual(['Blastoise: No Wartortle or Rare Candy']);
});

test('a Stage 1 without its Basic is itself dead even when a Stage 2 uses it', () => {
  expect(reasons(deckOf('Blastoise', 'Wartortle'))).toEqual(['Blastoise: No Squirtle', 'Wartortle: No Squirtle']);
});

test('a Fossil starts its line, with or without Rare Candy', () => {
  expect(reasons(deckOf('Omanyte'))).toEqual(['Omanyte: No Helix Fossil']);
  expect(reasons(deckOf('Omanyte', 'Helix Fossil'))).toEqual([]);
  expect(reasons(deckOf('Omastar', 'Rare Candy', 'Helix Fossil'))).toEqual([]);
});

test('Eevee ex stands in for Eevee', () => {
  expect(reasons(deckOf('Vaporeon', 'Eevee ex'))).toEqual([]);
});

test('a fix needs every missing card to be owned', () => {
  const [unfixable] = deadCards(deckOf('Blastoise'), context(['Squirtle']));
  expect(unfixable.fix).toBeNull();
  const [fixable] = deadCards(deckOf('Blastoise'), context(['Squirtle', 'Rare Candy']));
  expect(names(fixable.fix!)).toEqual(['Squirtle', 'Rare Candy']);
});

test('the Stage 1 is preferred to Rare Candy, and the first owned printing wins', () => {
  const eevees = pool.filter((c) => c.name === 'Eevee').slice(0, 2);
  const ctx = lineContext(byId, [eevees[1], eevees[0]]);
  expect(lowerStages(card('Vaporeon'), {}, ctx)).toEqual([eevees[1]]);
  const both = context(['Rare Candy', 'Wartortle', 'Squirtle']);
  expect(names(lowerStages(card('Blastoise'), {}, both))).toEqual(['Squirtle', 'Wartortle']);
});

test('Fix all adds each missing card once', () => {
  const ctx = context(['Squirtle', 'Wartortle', 'Magikarp']);
  const deck = deckOf('Blastoise', 'Wartortle', 'Gyarados', 'Gyarados');
  expect(names(fixAllAdds(deck, ctx)).sort()).toEqual(['Magikarp', 'Squirtle']);
});

test('a change takes out only the chosen copies', () => {
  const deck = deckOf('Gyarados', 'Gyarados', 'Pinsir');
  const next = applyChange(deck, [card('Magikarp')], [card('Gyarados').id]);
  expect(next).toEqual({ [card('Gyarados').id]: 1, [card('Pinsir').id]: 1, [card('Magikarp').id]: 1 });
});

test('the collection already holds the Fossil of a drafted Fossil line', () => {
  const owned = buildCollection([card('Omastar')], [], pool);
  expect(owned.map((e) => e.card.name)).toContain('Helix Fossil');
});

// "+" brings lower stages until each has as many copies as the card will.
const added = (name: string, deck: string[], caps: Record<string, number> = {}) => {
  const owned = ['Squirtle', 'Wartortle', 'Blastoise', 'Rare Candy'].map(card);
  const canAdd = (c: Card, held: Record<string, number>) =>
    Object.entries(held).reduce((n, [id, k]) => n + (byId.get(id)!.name === c.name ? k : 0), 0) < (caps[c.name] ?? 2);
  return names(lineAdds(card(name), deckOf(...deck), lineContext(byId, owned, canAdd)));
};

test('the 2nd copy brings 2nd copies of the lower stages', () => {
  expect(added('Blastoise', ['Blastoise', 'Squirtle', 'Wartortle'])).toEqual(['Squirtle', 'Wartortle']);
});

test('one owned copy of a lower stage is never brought twice', () => {
  expect(added('Blastoise', ['Blastoise', 'Squirtle', 'Wartortle'], { Squirtle: 1 })).toEqual(['Wartortle']);
});

test('Rare Candy fills the middle when the Stage 1 has no copy left', () => {
  expect(added('Blastoise', ['Blastoise', 'Squirtle', 'Squirtle', 'Wartortle'], { Wartortle: 1 })).toEqual(['Rare Candy']);
});

test('a deck built on Rare Candy gets another Rare Candy', () => {
  expect(added('Blastoise', ['Blastoise', 'Squirtle', 'Rare Candy'])).toEqual(['Squirtle', 'Rare Candy']);
});

test('a line that already has enough brings nothing', () => {
  expect(added('Blastoise', ['Squirtle', 'Squirtle', 'Wartortle', 'Wartortle'])).toEqual([]);
});

const demand = (name: string, deck: string[], owned: string[]) =>
  names(lineAdds(card(name), deckOf(...deck), lineContext(byId, owned.map(card))));

test('two evolutions of one Basic ask for two of it', () => {
  expect(demand('Leafeon ex', ['Vaporeon', 'Eevee'], ['Eevee'])).toEqual(['Eevee']);
});

test('a Stage 1 and its own Stage 2 share one Basic', () => {
  expect(demand('Blastoise', ['Wartortle', 'Squirtle'], ['Squirtle', 'Wartortle'])).toEqual([]);
});

test('one Rare Candy is not counted for two lines', () => {
  const deck = ['Blastoise', 'Squirtle', 'Rare Candy'];
  expect(demand('Charizard', deck, ['Charmander', 'Rare Candy'])).toEqual(['Charmander', 'Rare Candy']);
});

test('the line status lists what the deck runs of each lower stage', () => {
  const deck = deckOf('Blastoise', 'Squirtle', 'Squirtle', 'Wartortle', 'Rare Candy');
  expect(lineStatus(card('Blastoise'), deck, context([]))).toEqual(['2 Squirtle', '1 Wartortle', '1 Rare Candy']);
});
