import { TypeTally } from '../battle/energy';
import type { Card } from '../types/card';

// What to say when the picks add no type: Colorless Pokémon and Trainers add none.
export function noTypeText(cards: Card[]): string {
  if (cards.length === 0) return 'none yet';
  return cards.every((c) => c.cardType === 'Trainer') ? 'Trainers only' : 'Colorless only';
}

// The Pokémon types of a set of cards, in plain words.
export function TypesSoFar({ entries, cards, label = 'Your types so far' }: { entries: [string, number][]; cards: Card[]; label?: string }) {
  return (
    <span className="types-so-far" data-testid="types-so-far">
      <span className="types-so-far-label">{label}</span>
      {entries.length > 0 ? <TypeTally entries={entries} /> : <span className="types-so-far-none">{noTypeText(cards)}</span>}
    </span>
  );
}
