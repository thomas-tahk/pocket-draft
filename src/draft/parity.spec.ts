import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { toDraftablePool, toFullCardPool, keepWorkingText, type DraftPoolFilter } from '../data/loader';
import type { Card, RawCard } from '../types/card';
import { copiesOwned } from './expansions';
import { generateOffer } from './offer';
import { setFossilLines, setTrainerNeeds } from './needs';
import { indexByTier } from './tiers';
import { setSupportTypes } from './weights';

// TS deals what Go deals: server/draft_parity_test.go writes the file.

type Draft = { seed: number; offers: string[][]; botPicks: string[]; botDeck: string[] };
const read = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const raw = read<RawCard[]>('public/data/cards.json');
const filter = read<DraftPoolFilter>('public/data/draft-pool.json');
const drafts = read<Draft[]>('server/testdata/draft-parity.json');
const full = toFullCardPool(raw);
const byId = new Map(full.map((c) => [c.id, c]));
const byTier = indexByTier(keepWorkingText(toDraftablePool(raw), filter));

// The same sequence as goldenRng in Go.
function goldenRng(seed: number) {
  let i = seed * 1000;
  return () => (++i * 0.6180339887498949) % 1;
}

function offersFor(seed: number): string[][] {
  const rng = goldenRng(seed);
  const picks: Card[] = [];
  return Array.from({ length: 20 }, (_, round) => {
    const offer = generateOffer(byTier, { isPack1: round === 0, picks, rng });
    const held = copiesOwned(picks);
    picks.push(offer.find((c) => held.get(c.name) === 1) ?? offer[(round * seed) % offer.length]);
    return offer.map((c) => c.id);
  });
}

test.beforeAll(() => {
  setSupportTypes(filter.supportTypes ?? null);
  setTrainerNeeds(filter.trainerNeeds ?? null);
  setFossilLines(filter.fossilLines ?? null);
});
test.afterAll(() => {
  setSupportTypes(null);
  setTrainerNeeds(null);
  setFossilLines(null);
});

for (const d of drafts) {
  test(`seed ${d.seed}: the offers match Go`, () => {
    expect(offersFor(d.seed)).toEqual(d.offers);
  });

  test(`seed ${d.seed}: the bot's deck is within the copies TS says it owns`, () => {
    const owned = copiesOwned(d.botPicks.map((id) => byId.get(id)!), full);
    const used = new Map<string, number>();
    for (const id of d.botDeck) {
      const name = byId.get(id)!.name;
      used.set(name, (used.get(name) ?? 0) + 1);
    }
    for (const [name, n] of used) expect(n, name).toBeLessThanOrEqual(owned.get(name) ?? 0);
  });
}
