import type { Card } from '../types/card';
import { COPY_CAP_BY_NAME } from './expansions';

// Which deck cards can never be played, and what would fix them. Presence only:
// one of each needed card makes a line playable ("+" brings more: lineAdds). Rules as the engine has them:
//   - a Stage 1 needs the card it evolves from (engine checkEvolve), or a card
//     whose Ability takes its evolutions (Eevee ex);
//   - a Stage 2 needs the Basic of its line, and its Stage 1 or Rare Candy
//     (engine RareCandy);
//   - a Fossil Trainer is the "Basic" of its line, Rare Candy included.

export const RARE_CANDY = 'Rare Candy';

export type Deck = Record<string, number>;

export type LineContext = {
  cardsById: ReadonlyMap<string, Card>;
  owned: readonly Card[]; // cards that may be added, preferred printing first
  stage1From: ReadonlyMap<string, string>; // Stage 1 name -> what it evolves from
  capOf: (card: Card) => number; // copies of this card's name the player may run
};

export type DeadCard = {
  card: Card;
  count: number;
  reason: string;
  fix: Card[] | null; // cards that would make it playable; null if one isn't owned
};

export function lineContext(
  cardsById: ReadonlyMap<string, Card>,
  owned: readonly Card[],
  capOf: (card: Card) => number = () => COPY_CAP_BY_NAME,
): LineContext {
  const stage1From = new Map<string, string>();
  for (const c of cardsById.values()) {
    if (c.stage === 'Stage 1' && c.evolvesFrom) stage1From.set(c.name, c.evolvesFrom);
  }
  return { cardsById, owned, stage1From, capOf };
}

// Each slot is a list of names, any one of which fills it, preferred first.
function lineSlots(card: Card, ctx: LineContext): string[][] {
  if (!card.evolvesFrom) return [];
  if (card.stage !== 'Stage 2') return [[card.evolvesFrom]];
  const basic = ctx.stage1From.get(card.evolvesFrom);
  const middle = [card.evolvesFrom, RARE_CANDY];
  return basic ? [[basic], middle] : [middle];
}

const takesEvolutionsOf = (card: Card, name: string) =>
  card.ability?.effect.includes(`can evolve into any Pokémon that evolves from ${name} `) ?? false;

function fills(held: Card, card: Card, slot: string[]): boolean {
  if (slot.includes(held.name)) return true;
  return card.stage === 'Stage 1' && takesEvolutionsOf(held, slot[0]);
}

export function deckCards(deck: Deck, ctx: LineContext): Card[] {
  return Object.keys(deck)
    .map((id) => ctx.cardsById.get(id))
    .filter((c): c is Card => Boolean(c));
}

export function missingSlots(card: Card, deck: Deck, ctx: LineContext): string[][] {
  const held = deckCards(deck, ctx);
  return lineSlots(card, ctx).filter((slot) => !held.some((h) => fills(h, card, slot)));
}

function ownedFor(slot: string[], ctx: LineContext): Card | undefined {
  for (const name of slot) {
    const found = ctx.owned.find((c) => c.name === name);
    if (found) return found;
  }
  return undefined;
}

// The lower stages to add for this card; a slot nothing owned fills is skipped.
export function lowerStages(card: Card, deck: Deck, ctx: LineContext): Card[] {
  return missingSlots(card, deck, ctx)
    .map((slot) => ownedFor(slot, ctx))
    .filter((c): c is Card => Boolean(c));
}

const filled = (slot: string[], card: Card, deck: Deck, ctx: LineContext) =>
  deckCards(deck, ctx).reduce((n, held) => n + (fills(held, card, slot) ? deck[held.id] : 0), 0);

const namedCount = (name: string, deck: Deck, ctx: LineContext) =>
  deckCards(deck, ctx).reduce((n, held) => n + (held.name === name ? deck[held.id] : 0), 0);

// Another copy for a slot: more of what the deck already runs there, else the preferred owned card.
function nextFill(slot: string[], deck: Deck, ctx: LineContext): Card | undefined {
  const inDeck = deckCards(deck, ctx).filter((c) => slot.includes(c.name));
  const owned = slot.flatMap((name) => ctx.owned.filter((c) => c.name === name));
  return [...inDeck, ...owned].find((c) => namedCount(c.name, deck, ctx) < ctx.capOf(c));
}

// What "+" brings along: lower stages until each has as many as the card's new count.
export function lineAdds(card: Card, deck: Deck, ctx: LineContext): Card[] {
  const wanted = namedCount(card.name, deck, ctx) + 1;
  const adds: Card[] = [];
  let next = deck;
  for (const slot of lineSlots(card, ctx)) {
    while (filled(slot, card, next, ctx) < wanted) {
      const pick = nextFill(slot, next, ctx);
      if (!pick) break;
      adds.push(pick);
      next = applyChange(next, [pick], []);
    }
  }
  return adds;
}

// Each step of a card's line and how many copies of it the deck runs.
export function lineStatus(card: Card, deck: Deck, ctx: LineContext): { label: string; count: number }[] {
  return lineSlots(card, ctx).map((slot) => ({ label: slot.join(' or '), count: filled(slot, card, deck, ctx) }));
}

// "No Squirtle, and no Wartortle or Rare Candy"
function reasonFor(missing: string[][]): string {
  const text = missing.map((slot) => `no ${slot.join(' or ')}`).join(', and ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function deadCards(deck: Deck, ctx: LineContext): DeadCard[] {
  return deckCards(deck, ctx).flatMap((card) => {
    const missing = missingSlots(card, deck, ctx);
    if (missing.length === 0) return [];
    const picks = lowerStages(card, deck, ctx);
    const fix = picks.length === missing.length ? picks : null;
    return [{ card, count: deck[card.id], reason: reasonFor(missing), fix }];
  });
}

// One set of additions that makes every fixable card playable. Stage 1s first,
// so the Stage 1 one of them brings also serves its Stage 2.
export function fixAllAdds(deck: Deck, ctx: LineContext): Card[] {
  const adds: Card[] = [];
  let next = deck;
  const fixable = deadCards(deck, ctx).filter((d) => d.fix);
  for (const { card } of fixable.sort((a, b) => String(a.card.stage).localeCompare(String(b.card.stage)))) {
    const picks = lowerStages(card, next, ctx);
    adds.push(...picks);
    next = applyChange(next, picks, []);
  }
  return adds;
}

export type SwapMark = 'cant' | 'fixing';

// For choosing what comes out: deck cards these adds would fix, and those that stay unplayable.
export function swapMarks(deck: Deck, adds: Card[], ctx: LineContext): Map<string, SwapMark> {
  const stillDead = new Set(deadCards(applyChange(deck, adds, []), ctx).map((d) => d.card.id));
  return new Map(deadCards(deck, ctx).map((d) => [d.card.id, stillDead.has(d.card.id) ? 'cant' : 'fixing']));
}

export function applyChange(deck: Deck, adds: Card[], removedIds: string[]): Deck {
  const next = { ...deck };
  for (const id of removedIds) {
    if (next[id] > 1) next[id] -= 1;
    else delete next[id];
  }
  for (const c of adds) next[c.id] = (next[c.id] ?? 0) + 1;
  return next;
}
