import type { Card } from '../types/card';
import { STAPLE_SHELF_IDS } from './staples';

// The shop sells Trainers only: the fixed staple shelf (rules.md §2 backstop).
// 1 ticket buys 1 copy. A staple you already drafted stays on the shelf, so you
// can buy the second copy; the 2-per-name cap is enforced on purchase.
//
// Pokémon-specific Trainers (Blaine → Ninetales/Rapidash/Magmar, etc.) are
// deferred until a hand-curated trainer→target table exists.

export type ShopInventory = {
  staples: Card[];
};

export function buildShopInventory(fullPool: Card[]): ShopInventory {
  const byId = new Map(fullPool.map((c) => [c.id, c]));
  const staples = STAPLE_SHELF_IDS.map((id) => byId.get(id)).filter((c): c is Card => Boolean(c));
  return { staples };
}

// The shelf, plus anything bought that has since left it (an older saved draft),
// so it can still be refunded.
export function withBought(shelf: Card[], bought: Card[]): Card[] {
  const retired = new Map(bought.filter((c) => !shelf.some((s) => s.id === c.id)).map((c) => [c.id, c]));
  return [...shelf, ...retired.values()];
}
