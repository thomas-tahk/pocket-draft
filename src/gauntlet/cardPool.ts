import type { Card, RawCard } from '../types/card';
import type { DeckFile } from './decks';

// The draft's full pool leaves out cosmetic variants, yet the decks file names some of them (a starter's
// crown Poké Ball). Those are added back, so every card a run can hold has a face and a name.
export function gauntletCards(fullCards: Card[], raw: RawCard[], decks: DeckFile): Card[] {
  const have = new Set(fullCards.map((c) => c.id));
  const used = new Set([...decks.starters, ...decks.opponents].flatMap((d) => d.cards));
  const extra = raw
    .filter((c) => used.has(c.id) && !have.has(c.id))
    .map((c): Card => ({ ...c, draftRarity: '◊', isEx: c.exKind === 'ex' || c.exKind === 'mega-ex', isMegaEx: c.exKind === 'mega-ex' }));
  return [...fullCards, ...extra];
}
