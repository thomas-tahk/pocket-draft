import type { Card } from '../types/card';
import type { Offer } from './offers';

// The small label on a zone offer, only when it is true: "Trainer" for Trainers, "fits your Energy"
// when every Pokémon in it is one of your Energy types or Colorless, else nothing.
export function zoneTag(offer: Offer, byId: Map<string, Card>, energy: string[]): string | null {
  const cards = offer.cards.flatMap((id) => byId.get(id) ?? []);
  if (cards.length === 0) return null;
  if (cards.every((c) => c.cardType === 'Trainer')) return 'Trainer';
  const fits = cards.every((c) => c.cardType === 'Trainer' || c.cardType === 'Colorless' || energy.includes(c.cardType));
  return fits ? 'fits your Energy' : null;
}
