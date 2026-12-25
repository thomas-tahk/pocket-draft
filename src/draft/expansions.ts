import type { Card } from '../types/card';
import { distinctFunctionalVariants } from '../data/signature';

// Copies and free expansions at deckbuild (owner 2026-12-24):
//   - One pick is one copy; a shop ticket buys one more.
//   - For each drafted/purchased Pokémon: every under-evolution in the
//     evolves-from chain becomes deckbuild-eligible, as many copies as you hold
//     of the evolutions that bring it. All distinct functional variants surface
//     (so multiple mechanical Eevee printings can all be chosen between).
//   - Never more than 2 of a name.
// copiesOwned is mirrored by server/draft_copies.go.

export type CollectionSource = 'drafted' | 'shop' | 'under-evo';

export type CollectionEntry = {
  card: Card;
  source: CollectionSource;
  copies: number; // most of this printing the deck may hold
  nameCopies: number; // most of this name, over all its printings
};

const COPY_CAP_BY_NAME = 2;
export { COPY_CAP_BY_NAME };

export function indexByName(cards: Card[]): Map<string, Card[]> {
  const byName = new Map<string, Card[]>();
  for (const c of cards) {
    const list = byName.get(c.name) ?? [];
    list.push(c);
    byName.set(c.name, list);
  }
  return byName;
}

// The name and every name below it on its evolution chain, through every
// printing (a fossil Trainer is the bottom of its line).
export function chainNames(name: string, byName: Map<string, Card[]>): string[] {
  const names = [name];
  for (let i = 0; i < names.length; i++) {
    for (const c of byName.get(names[i]) ?? []) {
      if (c.evolvesFrom && !names.includes(c.evolvesFrom)) names.push(c.evolvesFrom);
    }
  }
  return names;
}

// Copies held by name; `held` lists each drafted or bought copy. With no pool,
// only the cards themselves count.
export function copiesOwned(held: Card[], pool: Card[] = []): Map<string, number> {
  const byName = indexByName(pool);
  const owned = new Map<string, number>();
  for (const card of held) {
    for (const name of chainNames(card.name, byName)) {
      owned.set(name, Math.min((owned.get(name) ?? 0) + 1, COPY_CAP_BY_NAME));
    }
  }
  return owned;
}

function countBy(cards: Card[], key: (c: Card) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const c of cards) counts.set(key(c), (counts.get(key(c)) ?? 0) + 1);
  return counts;
}

// Copies that come free with an evolution, by name: what is owned beyond the
// cards of that name actually held.
function freeCopies(held: Card[], fullPool: Card[]): Map<string, number> {
  const byName = indexByName(fullPool);
  const free = new Map<string, number>();
  for (const card of held) {
    for (const name of chainNames(card.name, byName).slice(1)) {
      free.set(name, (free.get(name) ?? 0) + 1);
    }
  }
  return free;
}

export function buildCollection(
  picks: Card[],
  shopPurchases: Card[],
  fullPool: Card[],
): CollectionEntry[] {
  const byName = indexByName(fullPool);
  const held = [...picks, ...shopPurchases];
  const owned = copiesOwned(held, fullPool);
  const free = freeCopies(held, fullPool);
  const byId = countBy(held, (c) => c.id);

  const entries: CollectionEntry[] = [];
  const seenIds = new Set<string>();

  const tryAdd = (card: Card, source: CollectionSource) => {
    if (seenIds.has(card.id)) return;
    seenIds.add(card.id);
    const copies = Math.min(COPY_CAP_BY_NAME, (byId.get(card.id) ?? 0) + (free.get(card.name) ?? 0));
    entries.push({ card, source, copies, nameCopies: owned.get(card.name) ?? 0 });
  };

  // 1. Drafted picks — keep the actual variant the player drafted.
  for (const p of picks) tryAdd(p, 'drafted');

  // 1b. Shop purchases.
  for (const s of shopPurchases) tryAdd(s, 'shop');

  // 2. Under-evolutions of each drafted/purchased Pokémon: every distinct
  //    functional variant of every earlier stage.
  for (const card of held.filter((c) => c.cardType !== 'Trainer')) {
    for (const name of chainNames(card.name, byName).slice(1)) {
      for (const v of distinctFunctionalVariants(byName.get(name) ?? [])) tryAdd(v, 'under-evo');
    }
  }

  return entries;
}

// Room for one more: under both the printing's own count and the name's cap.
export function canAddEntry(entry: CollectionEntry, deck: Record<string, number>, pool: Map<string, Card>): boolean {
  return (deck[entry.card.id] ?? 0) < entry.copies && deckCountByName(deck, pool, entry.card.name) < entry.nameCopies;
}

// Helper: count how many cards in the deck share a given name.
export function deckCountByName(
  deck: Record<string, number>,
  pool: Map<string, Card>,
  name: string,
): number {
  let n = 0;
  for (const [cardId, count] of Object.entries(deck)) {
    const card = pool.get(cardId);
    if (card?.name === name) n += count;
  }
  return n;
}

export function deckSize(deck: Record<string, number>): number {
  return Object.values(deck).reduce((s, n) => s + n, 0);
}
