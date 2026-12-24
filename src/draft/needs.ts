import type { Card } from '../types/card';

// What a Trainer needs you to hold before the draft offers it (owner
// 2026-12-24). Go reads it from the card text (server/draft_needs.go) and
// writes into public/data/draft-pool.json the pool Pokémon that unlock each
// Trainer, by id; a Trainer not listed is generic.
type Needs = Readonly<Record<string, readonly string[]>>;

let needs: Needs = {};

// Registers Go's answer (null clears it). Set by src/data/index.ts.
export function setTrainerNeeds(byName: Needs | null): void {
  needs = byName ?? {};
}

export function meetsNeed(trainer: Card, picks: Card[]): boolean {
  const unlockedBy = needs[trainer.name];
  if (!unlockedBy) return true;
  return picks.some((p) => unlockedBy.includes(p.id));
}

let fossilLines: ReadonlySet<string> = new Set();

// Registers the pool Pokémon that field no Basic (Go: fossilLineIDs).
export function setFossilLines(ids: readonly string[] | null): void {
  fossilLines = new Set(ids ?? []);
}

// Whether a pick of this card lets the deck field a Basic Pokémon.
export function givesBasic(card: Card): boolean {
  return card.cardType !== 'Trainer' && !fossilLines.has(card.id);
}
