import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { toDraftablePool, toFullCardPool, keepWorkingText, type DraftPoolFilter } from '../data/loader';
import type { Card, RawCard } from '../types/card';
import { buildShopInventory } from '../shop/inventory';
import { STAPLE_SHELF_IDS } from '../shop/staples';
import { buildCollection, copiesOwned } from './expansions';
import { generateOffer, TRAINER_SLOTS } from './offer';
import { indexByTier } from './tiers';
import { setFossilLines } from './needs';

// Copies, offer balance and the shop shelf (owner 2026-12-24, items 4-6).
// Mirrors server/draft_copies_test.go.

const raw = JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as RawCard[];
const filter = JSON.parse(readFileSync('public/data/draft-pool.json', 'utf8')) as DraftPoolFilter;
const full = toFullCardPool(raw);
const working = new Set(filter.working);
const shopPool = full.filter((c) => working.has(c.id));
const byTier = indexByTier(keepWorkingText(toDraftablePool(raw), filter));
const card = (name: string) => full.find((c) => c.name === name)!;

test('one pick is one copy, and pre-evolutions match the copies that bring them', () => {
  const one = copiesOwned([card('Charizard')], full);
  expect(['Charizard', 'Charmeleon', 'Charmander'].map((n) => one.get(n))).toEqual([1, 1, 1]);
  const three = copiesOwned([card('Vaporeon'), card('Jolteon'), card('Flareon')], full);
  expect(three.get('Eevee')).toBe(2);
  const entries = buildCollection([card('Charizard'), card('Charizard')], [], full);
  expect(entries.filter((e) => e.card.name === 'Charmander').map((e) => e.nameCopies)).toContain(2);
});

test('a drafted Trainer plus a bought one is 2 copies', () => {
  const ball = card('Poké Ball');
  const [entry] = buildCollection([ball], [ball], full);
  expect([entry.copies, entry.nameCopies]).toEqual([2, 2]);
});

test('a card held once can come back, a card held twice never does, and every pack has 2 Trainers', () => {
  let n = 0;
  const rng = () => (++n * 0.6180339887498949) % 1;
  const picks: Card[] = [];
  let repeats = 0;
  for (let pick = 0; pick < 200; pick++) {
    const held = copiesOwned(picks);
    const offer = generateOffer(byTier, { isPack1: picks.length === 0, picks, rng });
    expect(offer.filter((c) => c.cardType === 'Trainer')).toHaveLength(TRAINER_SLOTS);
    expect(new Set(offer.map((c) => c.name)).size).toBe(5);
    for (const c of offer) expect(held.get(c.name) ?? 0, c.name).toBeLessThan(2);
    const again = offer.find((c) => held.has(c.name));
    if (again) repeats++;
    picks.push(again ?? offer[pick % 5]);
    if (picks.length === 20) picks.length = 0;
  }
  expect(repeats).toBeGreaterThan(10);
});

test('every staple on the shelf can be bought, Poké Ball among them', () => {
  const shelf = buildShopInventory(shopPool).staples;
  expect(shelf.map((c) => c.id)).toEqual([...STAPLE_SHELF_IDS]);
  expect(shelf.map((c) => c.name)).toEqual(expect.arrayContaining(['Poké Ball', "Professor's Research", 'Rare Candy']));
});

test('a picker who always takes the Trainer still ends with a Pokémon that fields a Basic', () => {
  setFossilLines(filter.fossilLines ?? []);
  const fossil = new Set(filter.fossilLines);
  let n = 0;
  const rng = () => (++n * 0.6180339887498949) % 1;
  for (let draft = 0; draft < 300; draft++) {
    const picks: Card[] = [];
    for (let pack = 0; pack < 20; pack++) {
      const offer = generateOffer(byTier, { isPack1: pack === 0, picks, rng });
      picks.push(offer.find((c) => c.cardType === 'Trainer') ?? offer[0]);
    }
    expect(picks.some((c) => c.cardType !== 'Trainer' && !fossil.has(c.id))).toBe(true);
  }
  setFossilLines(null);
});
