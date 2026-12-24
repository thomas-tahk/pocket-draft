import { expect, type Page } from '@playwright/test';

// A draft saved at the deckbuilding step: a Stage 2, two Stage 1s, Rare Candy and 16 Basics.

export const BLASTOISE = 'C1-031'; // Squirtle -> Wartortle -> Blastoise
export const RAICHU = 'B4-050'; // Pikachu -> Raichu
export const BASICS = [
  'C1-006', 'C1-036', 'C1-046', 'C1-061', 'C1-072', 'C1-112', 'B4a-001', 'B4a-029',
  'B4-015', 'B4-029', 'B4-048', 'B4-104', 'B3b-005', 'B3b-018', 'A3-044', 'A1-204', 'A1-211',
];
// One pick is one copy: two of each evolution so that both can be run.
export const PICKS = [BLASTOISE, BLASTOISE, RAICHU, RAICHU, 'B3b-030', ...BASICS];
// Twenty picks (what reaches deckbuilding) with no Raichu, so no Pikachu is in the collection.
export const NO_RAICHU_PICKS = [...BASICS, 'A1-001', 'A1-033', 'A1-053'];

export type Seed = { picks?: string[]; bought?: string[] };

export async function seed(page: Page, deck: Record<string, number> = {}, { picks = PICKS, bought = [] }: Seed = {}) {
  const state = {
    pickIds: picks, offerIds: [], packOffers: [], shopPurchasedIds: bought, shopFinalized: true,
    deck, deckFinalized: false, energy: [], history: [], run: null, doubledPicks: 0,
  };
  await page.addInitScript((s) => {
    if (!localStorage.getItem('pocket-draft-v0.4')) localStorage.setItem('pocket-draft-v0.4', JSON.stringify({ state: s, version: 3 }));
  }, state);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
}
