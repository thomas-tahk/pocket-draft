import { useState } from 'react';
import { announce } from '../announce';
import { applyChange, deadCards, type Deck, type LineContext } from '../draft/evolutionLines';
import { deckSize } from '../draft/expansions';
import { DECK_SIZE } from '../stores/draftStore';
import type { Card } from '../types/card';

export type DeckChange = {
  adds: Card[]; // lower stages first
  tapped?: Card; // the card the player pressed + on; the rest came with it
  fix?: boolean; // a change the player asked for to repair the deck: always reported
};

export type DeckNotice = { text: string; before: Deck; after: Deck };

export const nameList = (names: string[]) =>
  names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

// ["Pinsir", "Pinsir"] -> "Pinsir ×2"
const countedNames = (cards: Card[]) => {
  const counts = new Map<string, number>();
  for (const c of cards) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
  return nameList([...counts].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)));
};

function addedText({ adds, tapped }: DeckChange, next: Deck, ctx: LineContext): string {
  const brought = adds.filter((c) => c !== tapped);
  if (!tapped || brought.length === 0) return `Added ${countedNames(adds)}.`;
  const works = !deadCards(next, ctx).some((d) => d.card.id === tapped.id);
  return `Added ${countedNames(brought)} with ${tapped.name}${works ? ', so the line works' : ''}.`;
}

// Every add goes through here: one that doesn't fit waits for the player to
// choose what comes out, and what it did can be undone in one step.
export function useDeckChanges(deck: Deck, ctx: LineContext, onDeck: (deck: Deck) => void) {
  const [pending, setPending] = useState<DeckChange | null>(null);
  const [notice, setNotice] = useState<DeckNotice | null>(null);

  const apply = (change: DeckChange, removedIds: string[]) => {
    const next = applyChange(deck, change.adds, removedIds);
    const removed = removedIds.map((id) => ctx.cardsById.get(id)!);
    const tookOut = removed.length ? ` Took out ${countedNames(removed)}.` : '';
    const text = addedText(change, next, ctx) + tookOut;
    const worthSaying = change.fix || change.adds.length > 1 || removed.length > 0;
    onDeck(next);
    setPending(null);
    setNotice(worthSaying ? { text, before: deck, after: next } : null);
    announce(text);
  };

  const over = (change: DeckChange) => deckSize(deck) + change.adds.length - DECK_SIZE;

  return {
    pending,
    needOut: pending ? over(pending) : 0,
    // Undo is offered only while the deck is still the one the change left.
    notice: notice && notice.after === deck ? notice : null,
    request: (change: DeckChange) => (over(change) > 0 ? setPending(change) : apply(change, [])),
    confirm: (removedIds: string[]) => pending && apply(pending, removedIds),
    cancel: () => setPending(null),
    dismiss: () => setNotice(null),
    undo: () => {
      if (!notice) return;
      onDeck(notice.before);
      setNotice(null);
      announce('Undone.');
    },
  };
}
