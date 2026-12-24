import type { Card, EnergyType } from '../types/card';

// What a Trainer needs you to hold before the draft offers it (owner
// 2026-12-24). Go reads it from the card text (server/draft_needs.go) and
// writes it into public/data/draft-pool.json; a Trainer not listed is generic.
export type TrainerNeed = {
  types?: EnergyType[]; // a pick of one of these types
  pokemon: string[] | null; // or one of these pool Pokémon, by id
};

let needs: Readonly<Record<string, TrainerNeed>> = {};

// Registers Go's answer (null clears it). Set by src/data/index.ts.
export function setTrainerNeeds(byName: Readonly<Record<string, TrainerNeed>> | null): void {
  needs = byName ?? {};
}

export function meetsNeed(trainer: Card, picks: Card[]): boolean {
  const need = needs[trainer.name];
  if (!need) return true;
  return picks.some(
    (p) => p.cardType !== 'Trainer' && (need.types?.includes(p.cardType) || need.pokemon?.includes(p.id)),
  );
}
