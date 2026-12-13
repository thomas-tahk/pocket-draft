import type { Card, EnergyType } from '../types/card';
import { COPY_CAP_BY_NAME } from '../draft/expansions';
import { tierOf, type Tier } from '../draft/tiers';
import { TYPE_LEAN_CAP, buildSynergy, weightOf, type TypeTally } from '../draft/weights';
import type { DeckFile } from './decks';
import type { GauntletRun } from './run';
import { deriveSeed, seededRng, type Rng } from './rng';

// `working`: ids of the cards the engine can play. When given, a line offer's prerequisite Basics come only from them.
export type GauntletData = { decks: DeckFile; allCards: Card[]; draftable: Card[]; working?: ReadonlySet<string> };

// Cards to add: two copies of one card, or a 2+2 line (two Basics, two of their evolution).
// `beaten` came from the deck you just beat, `zone` leans to your Energy Zone.
export type Offer = { source: 'beaten' | 'zone'; cards: string[] };

// Card strength by how far the run has got, by the fight just fought (0-based).
// Tiers are the draft's (tiers.ts): 1 = ex, 3 = ◊◊◊, 4 = ◊◊, 5 = ◊. A weight of 0
// keeps a tier out. The Leader (2) is the first big reward and the first with ex.
const STRENGTH_BY_FIGHT: Record<'early' | 'leader' | 'late', Record<Tier, number>> = {
  early: { 5: 5, 4: 3, 3: 1, 2: 0, 1: 0 },
  leader: { 5: 1, 4: 2, 3: 3, 2: 0, 1: 3 },
  late: { 5: 1, 4: 2, 3: 3, 2: 0, 1: 2 },
};

function strengthFor(fightWon: number): Record<Tier, number> {
  if (fightWon < 2) return STRENGTH_BY_FIGHT.early;
  return fightWon === 2 ? STRENGTH_BY_FIGHT.leader : STRENGTH_BY_FIGHT.late;
}

// The seed rewardOffers uses for this run at this point, so a reload shows the same offers.
export function rewardSeed(run: GauntletRun): number {
  return deriveSeed(run.seed, run.results.length);
}

function pickWeighted<T>(items: T[], weights: number[], rng: Rng): T | null {
  const total = weights.reduce((s, w) => s + w, 0);
  if (items.length === 0 || total <= 0) return null;
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

// What adding `card` offers, or null when the copy cap or the 2-of rule forbids it:
// two copies of the card; or, for an evolution, two copies when you already hold two
// of its lower stage, else a 2+2 line (two Basics and two of the evolution) when you
// hold neither. Never a lone 1-1 line.
function pairFor(card: Card, have: Map<string, number>, playable: Card[]): string[] | null {
  if ((have.get(card.name) ?? 0) + 2 > COPY_CAP_BY_NAME) return null;
  const lowerName = card.evolvesFrom;
  const lowerCopies = lowerName ? (have.get(lowerName) ?? 0) : COPY_CAP_BY_NAME;
  if (lowerCopies >= COPY_CAP_BY_NAME) return [card.id, card.id];
  if (lowerCopies > 0) return null;
  const lower = playable.filter((c) => c.name === lowerName && !c.evolvesFrom).sort((a, b) => a.id.localeCompare(b.id))[0];
  return lower ? [lower.id, lower.id, card.id, card.id] : null;
}

type Candidate = { card: Card; cards: string[] };

function candidatesOf(pool: Card[], have: Map<string, number>, playable: Card[], taken: Set<string>): Candidate[] {
  return pool.flatMap((card) => {
    const cards = taken.has(card.name) ? null : pairFor(card, have, playable);
    return cards ? [{ card, cards }] : [];
  });
}

function takeNames(offer: Offer, byId: Map<string, Card>, taken: Set<string>) {
  for (const id of offer.cards) taken.add(byId.get(id)!.name);
}

type Ctx = { run: GauntletRun; data: GauntletData; byId: Map<string, Card>; have: Map<string, number>; taken: Set<string>; playable: Card[] };

function context(run: GauntletRun, data: GauntletData): Ctx {
  const byId = new Map(data.allCards.map((c) => [c.id, c]));
  const have = new Map<string, number>();
  for (const [id, n] of Object.entries(run.deck)) {
    const card = byId.get(id);
    if (card) have.set(card.name, (have.get(card.name) ?? 0) + n);
  }
  const playable = data.working ? data.allCards.filter((c) => data.working!.has(c.id)) : data.allCards;
  return { run, data, byId, have, taken: new Set(), playable };
}

// From the deck just faced: a Pokemon you can power (your Energy types or
// Colorless), else a Trainer, else nothing (a zone offer takes its place).
function winSwapOffer(ctx: Ctx, rng: Rng): Offer | null {
  const last = ctx.run.results[ctx.run.results.length - 1];
  const opponent = ctx.data.decks.opponents.find((o) => o.id === last?.opponentId);
  const theirs = [...new Set(opponent?.cards ?? [])].flatMap((id) => ctx.byId.get(id) ?? []);
  const canPower = theirs.filter((c) => c.cardType === 'Colorless' || ctx.run.energy.includes(c.cardType));
  const trainers = theirs.filter((c) => c.cardType === 'Trainer');
  const found = [canPower, trainers].map((p) => candidatesOf(p, ctx.have, ctx.playable, ctx.taken)).find((c) => c.length > 0) ?? [];
  const pick = pickWeighted(found, found.map(() => 1), rng);
  return pick ? { source: 'beaten', cards: pick.cards } : null;
}

// Weighted to the Energy Zone types, stronger later in the run.
function zoneOffer(ctx: Ctx, rng: Rng): Offer | null {
  const { run, data } = ctx;
  const tally: TypeTally = Object.fromEntries(run.energy.map((t) => [t as EnergyType, TYPE_LEAN_CAP]));
  const synergy = buildSynergy(Object.keys(run.deck).flatMap((id) => ctx.byId.get(id) ?? []));
  const strength = strengthFor(run.results[run.results.length - 1]?.stop ?? 0);
  const pool = candidatesOf(data.draftable, ctx.have, ctx.playable, ctx.taken);
  const pick = pickWeighted(pool, pool.map((c) => weightOf(c.card, tally, synergy) * strength[tierOf(c.card)]), rng);
  return pick ? { source: 'zone', cards: pick.cards } : null;
}

// Three offers for the reward after a fight: one from the deck just faced (when
// one fits), the rest weighted to your Energy Zone. An offer is 2 cards (two
// copies) or 4 (a 2+2 line). Pure: the same run and seed give the same offers.
// Fewer than 3 only if the pools run dry.
export function rewardOffers(run: GauntletRun, seed: number, data: GauntletData): Offer[] {
  const rng = seededRng(seed);
  const ctx = context(run, data);
  const offers: Offer[] = [];
  while (offers.length < 3) {
    const offer = offers.length === 0 ? winSwapOffer(ctx, rng) ?? zoneOffer(ctx, rng) : zoneOffer(ctx, rng);
    if (!offer) break;
    offers.push(offer);
    takeNames(offer, ctx.byId, ctx.taken);
  }
  return offers;
}
