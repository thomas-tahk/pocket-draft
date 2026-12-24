import { useState } from 'react';
import { announce } from '../announce';
import { applyChange, deadCards, type Deck, type LineContext } from '../draft/evolutionLines';
import { deckSize } from '../draft/expansions';
import { focusHeading } from '../focus';
import { DECK_SIZE } from '../stores/draftStore';
import type { Card } from '../types/card';

export type DeckChange = {
  adds: Card[]; // lower stages first
  tapped?: Card; // the card the player pressed + on; the rest came with it
  fix?: boolean; // a change the player asked for to repair the deck: always reported
};

type Started = DeckChange & { from: Element | null }; // where focus was when it was asked for

export type DeckNotice = { text: string; before: Deck; after: Deck; from: Element | null };

export const nameList = (names: string[]) =>
  names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

// ["Pinsir", "Pinsir"] -> "Pinsir ×2"
const countedNames = (cards: Card[]) => {
  const counts = new Map<string, number>();
  for (const c of cards) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
  return nameList([...counts].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)));
};

function addedText({ adds, tapped }: DeckChange, next: Deck, ctx: LineContext): string {
  if (adds.length === 0) return '';
  const brought = adds.filter((c) => c !== tapped);
  if (!tapped || brought.length === 0) return `Added ${countedNames(adds)}.`;
  const works = !deadCards(next, ctx).some((d) => d.card.id === tapped.id);
  return `Added ${countedNames(brought)} with ${tapped.name}${works ? ', so the line works' : ''}.`;
}

function changeText(change: DeckChange, next: Deck, removed: Card[], ctx: LineContext): string {
  const tookOut = removed.length ? `Took out ${countedNames(removed)}.` : '';
  return [addedText(change, next, ctx), tookOut].filter(Boolean).join(' ');
}

// The notice's buttons go away with it: focus returns to where the change started, or the heading.
function returnFocus(from: Element | null) {
  window.setTimeout(() => {
    if (from instanceof HTMLElement && from !== document.body && from.isConnected && !from.matches(':disabled')) {
      from.focus({ preventScroll: true });
    } else focusHeading();
  }, 0);
}

// Every add goes through here: one that doesn't fit waits for the player to
// choose what comes out, and what it did can be undone in one step.
export function useDeckChanges(deck: Deck, ctx: LineContext, onDeck: (deck: Deck) => void) {
  const [pending, setPending] = useState<Started | null>(null);
  const [notice, setNotice] = useState<DeckNotice | null>(null);

  const apply = (change: Started, removedIds: string[]) => {
    const next = applyChange(deck, change.adds, removedIds);
    const removed = removedIds.map((id) => ctx.cardsById.get(id)!);
    const text = changeText(change, next, removed, ctx);
    const worthSaying = change.fix || change.adds.length > 1 || removed.length > 0;
    onDeck(next);
    setPending(null);
    setNotice(worthSaying ? { text, before: deck, after: next, from: change.from } : null);
    announce(text);
  };

  const over = (change: DeckChange) => deckSize(deck) + change.adds.length - DECK_SIZE;
  const close = (from: Element | null) => {
    setNotice(null);
    returnFocus(from);
  };

  return {
    pending,
    needOut: pending ? over(pending) : 0,
    // Undo is offered only while the deck is still the one the change left.
    notice: notice && notice.after === deck ? notice : null,
    request: (change: DeckChange) => {
      const started = { ...change, from: document.activeElement };
      if (over(change) > 0) setPending(started);
      else apply(started, []);
    },
    // Every copy of one card, out at once.
    drop: (cardId: string) =>
      apply({ adds: [], fix: true, from: document.activeElement }, Array<string>(deck[cardId] ?? 0).fill(cardId)),
    confirm: (removedIds: string[]) => pending && apply(pending, removedIds),
    cancel: () => setPending(null),
    dismiss: () => close(notice?.from ?? null),
    undo: () => {
      if (!notice) return;
      onDeck(notice.before);
      announce('Undone.');
      close(notice.from);
    },
  };
}
