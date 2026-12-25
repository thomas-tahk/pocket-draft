import type { Card } from '../types/card';

// Search and filters over the cards a deck can be built from.

export type Filters = { query: string; type: string; kind: string }; // '' = no filter

export const NO_FILTERS: Filters = { query: '', type: '', kind: '' };

const KIND_ORDER = ['Basic', 'Stage 1', 'Stage 2', 'Item', 'Supporter', 'Tool', 'Stadium'];

// A Pokémon's stage, or the Trainer's kind. The card data names Items and Supporters only; the
// rest are told apart as the engine does it (server/carddata.go trainerKind).
export function kindOf(card: Card): string {
  if (card.cardType !== 'Trainer') return card.stage ?? '';
  if (card.trainerKind) return card.trainerKind;
  if (card.trainerText?.startsWith('Play this card as if it were')) return 'Item'; // a Fossil
  return card.trainerText?.includes('this card is attached to') ? 'Tool' : 'Stadium';
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function matches(card: Card, { query, type, kind }: Filters): boolean {
  if (type && card.cardType !== type) return false;
  if (kind && kindOf(card) !== kind) return false;
  return fold(card.name).includes(fold(query.trim()));
}

// Only choices that leave something, given the other filter; the chosen one always stays listed.
export function filterOptions(cards: Card[], filters: Filters): { types: string[]; kinds: string[] } {
  const ofKind = cards.filter((c) => !filters.kind || kindOf(c) === filters.kind);
  const ofType = cards.filter((c) => !filters.type || c.cardType === filters.type);
  const types = new Set(ofKind.filter((c) => c.cardType !== 'Trainer').map((c) => c.cardType as string));
  const kinds = new Set(ofType.map(kindOf));
  if (filters.type) types.add(filters.type);
  if (filters.kind) kinds.add(filters.kind);
  return { types: [...types].sort(), kinds: KIND_ORDER.filter((k) => kinds.has(k)) };
}
