import type { Card, RawCard, SetInfo } from '../types/card';
import {
  keepWorkingText,
  loadDraftPoolFilter,
  loadRawCards,
  loadSets,
  toDraftablePool,
  toFullCardPool,
} from './loader';
import { buildPackComposition, type PackComposition, type PackId } from './packs';
import { setSupportTypes } from '../draft/weights';
import { setFossilLines, setTrainerNeeds } from '../draft/needs';

export type CardPool = {
  allCards: RawCard[];
  draftableCards: Card[]; // pool from which packs are drawn (final-evos only)
  fullCards: Card[]; // includes under-evolutions; used at deckbuild
  // Ids of the cards the engine can play. Shop and deckbuild offer only these,
  // so every deck is 20 working cards (owner 2026-10-19 (1)).
  working: ReadonlySet<string>;
  sets: SetInfo[];
  packs: Record<PackId, PackComposition>;
};

export async function loadCardPool(): Promise<CardPool> {
  const [allCards, sets, poolFilter] = await Promise.all([
    loadRawCards(),
    loadSets(),
    loadDraftPoolFilter(),
  ]);
  if (!poolFilter.supportTypes) console.warn('draft-pool.json has no supportTypes; Trainer type support falls back to the types their text names');
  setSupportTypes(poolFilter.supportTypes ?? null);
  if (!poolFilter.trainerNeeds) console.warn('draft-pool.json has no trainerNeeds; every Trainer is offered');
  setTrainerNeeds(poolFilter.trainerNeeds ?? null);
  setFossilLines(poolFilter.fossilLines ?? null);
  const draftableCards = keepWorkingText(toDraftablePool(allCards), poolFilter);
  const fullCards = toFullCardPool(allCards);
  const working = new Set(poolFilter.working);
  const packs = buildPackComposition(draftableCards, sets);
  return { allCards, draftableCards, fullCards, working, sets, packs };
}

export type { PackComposition, PackId } from './packs';
