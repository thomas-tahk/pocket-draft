import type { Card } from '../types/card';
import { COPY_CAP_BY_NAME } from './expansions';

export type CanAdd = (card: Card, deck: Deck) => boolean; // is there room and a copy for one more?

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
  canAdd: CanAdd;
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
  canAdd?: CanAdd,
): LineContext {
  const stage1From = new Map<string, string>();
  for (const c of cardsById.values()) {
    if (c.stage === 'Stage 1' && c.evolvesFrom) stage1From.set(c.name, c.evolvesFrom);
  }
  const ctx: LineContext = { cardsById, owned, stage1From, canAdd: canAdd ?? ((card, deck) => namedCount(card.name, deck, ctx) < COPY_CAP_BY_NAME) };
  return ctx;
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

// Stage 2 copies in the deck that evolve from this Stage 1.
const stage2Count = (middle: string, deck: Deck, ctx: LineContext) =>
  deckCards(deck, ctx).reduce((n, c) => n + (c.stage === 'Stage 2' && c.evolvesFrom === middle ? deck[c.id] : 0), 0);

// How many of a Basic the whole deck asks for: each branch above it needs its own, and a
// Stage 1 shares one with the Stage 2 it becomes.
function basicDemand(basic: string, deck: Deck, ctx: LineContext): number {
  const middles = new Set<string>();
  for (const c of deckCards(deck, ctx)) {
    if (c.stage === 'Stage 1' && c.evolvesFrom === basic) middles.add(c.name);
    if (c.stage === 'Stage 2' && ctx.stage1From.get(c.evolvesFrom ?? '') === basic) middles.add(c.evolvesFrom!);
  }
  return [...middles].reduce((n, m) => n + Math.max(namedCount(m, deck, ctx), stage2Count(m, deck, ctx)), 0);
}

// Rare Candy that the other Stage 2 lines of this deck are already counting on.
function candyElsewhere(middle: string, deck: Deck, ctx: LineContext): number {
  const others = new Set(deckCards(deck, ctx).filter((c) => c.stage === 'Stage 2').map((c) => c.evolvesFrom!));
  others.delete(middle);
  return [...others].reduce((n, m) => n + Math.max(0, stage2Count(m, deck, ctx) - namedCount(m, deck, ctx)), 0);
}

// What the deck asks of a slot, and what it has for it.
function slotBalance(card: Card, slot: string[], deck: Deck, ctx: LineContext) {
  if (!slot.includes(RARE_CANDY)) return { need: basicDemand(slot[0], deck, ctx), have: filled(slot, card, deck, ctx) };
  const spare = Math.max(0, namedCount(RARE_CANDY, deck, ctx) - candyElsewhere(slot[0], deck, ctx));
  return { need: stage2Count(slot[0], deck, ctx), have: namedCount(slot[0], deck, ctx) + spare };
}

// Another copy for a slot: more of what the deck already runs there, else the preferred owned card.
function nextFill(slot: string[], deck: Deck, ctx: LineContext): Card | undefined {
  const inDeck = deckCards(deck, ctx).filter((c) => slot.includes(c.name));
  const owned = slot.flatMap((name) => ctx.owned.filter((c) => c.name === name));
  const candyTaken = slot.includes(RARE_CANDY) && candyElsewhere(slot[0], deck, ctx) > namedCount(RARE_CANDY, deck, ctx);
  return [...inDeck, ...owned].find((c) => !(candyTaken && c.name === RARE_CANDY) && ctx.canAdd(c, deck));
}

// What "+" brings along: lower stages until the whole deck's lines have the copies they ask for.
export function lineAdds(card: Card, deck: Deck, ctx: LineContext): Card[] {
  const adds: Card[] = [];
  let next = applyChange(deck, [card], []);
  for (const slot of lineSlots(card, ctx)) {
    let balance = slotBalance(card, slot, next, ctx);
    while (balance.have < balance.need) {
      const pick = nextFill(slot, next, ctx);
      if (!pick) break;
      adds.push(pick);
      next = applyChange(next, [pick], []);
      balance = slotBalance(card, slot, next, ctx);
    }
  }
  return adds;
}

// What the deck runs of each lower stage: ["2 Squirtle", "1 Rare Candy"].
export function lineStatus(card: Card, deck: Deck, ctx: LineContext): string[] {
  return lineSlots(card, ctx).flatMap((slot) => {
    const names = new Set(deckCards(deck, ctx).filter((held) => fills(held, card, slot)).map((held) => held.name));
    const order = [...names].sort((a, b) => slot.indexOf(a) - slot.indexOf(b));
    return order.map((name) => `${namedCount(name, deck, ctx)} ${name}`);
  });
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
