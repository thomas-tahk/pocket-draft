import type { Card } from '../types/card';
import { SLOT_TIER_WEIGHTS, type Tier } from './tiers';
import { buildSynergy, tallyTypes, weightOf, type Synergy } from './weights';
import { COPY_CAP_BY_NAME, copiesOwned } from './expansions';
import { givesBasic, meetsNeed } from './needs';

type Rng = () => number;

export const TOTAL_PACKS = 20;
const SLOTS_PER_PACK = 5;
export const TRAINER_SLOTS = 2; // Trainer cards in every pack (owner 2026-12-24)
// Multiplies the weight of a card held once, so a second copy comes round often
// enough to build around. Mirrored by repeatBoost in server/draft_offer.go.
export const REPEAT_BOOST = 3;
const TIER_ORDER: Tier[] = [1, 2, 3, 4, 5];

function pickWeighted<T>(items: T[], weights: number[], rng: Rng): T {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function rollTier(rng: Rng): Tier {
  const weights = TIER_ORDER.map((t) => SLOT_TIER_WEIGHTS[t]);
  return pickWeighted(TIER_ORDER, weights, rng);
}

export type OfferOptions = {
  isPack1: boolean; // pack 1's last slot is always tier 1 (ex / mega-ex)
  picks: Card[];
  alsoHeld?: Card[]; // copies held beyond the picks (drafts saved before 2026-12-24)
  rng?: Rng;
};

// What the slots of one offer share.
type OfferState = {
  byTier: Record<Tier, Card[]>;
  tally: ReturnType<typeof tallyTypes>;
  synergy: Synergy;
  held: Map<string, number>; // copies held by name
  picks: Card[]; // what a Trainer's need can be met by
  basics: boolean; // only Pokémon that field a Basic (the last pack, none held)
  shown: Set<string>; // names already in this offer
  rng: Rng;
};

// A weighted draw from the pool's cards of one kind, skipping names already in
// the offer or held twice, and Trainers the picks can't use. A name is exact:
// "Snorlax" and "Snorlax ex" differ.
function pickFrom(state: OfferState, pool: Card[], trainer: boolean): Card | null {
  const { held, shown, tally, synergy, rng } = state;
  const eligible = pool.filter(
    (c) =>
      (c.cardType === 'Trainer') === trainer &&
      !shown.has(c.name) &&
      (held.get(c.name) ?? 0) < COPY_CAP_BY_NAME &&
      (!trainer || meetsNeed(c, state.picks)) &&
      (!state.basics || givesBasic(c)), // no Trainer gives one
  );
  if (eligible.length === 0) return null;
  const weights = eligible.map((c) => weightOf(c, tally, synergy) * (held.has(c.name) ? REPEAT_BOOST : 1));
  return pickWeighted(eligible, weights, rng);
}

// Every Trainer at once, whatever its tier, for variety.
function pickTrainer(state: OfferState): Card | null {
  return pickFrom(state, TIER_ORDER.flatMap((t) => state.byTier[t]), true);
}

// From the target tier, stepping through the others if it has run out.
function pickPokemon(state: OfferState, target: Tier): Card | null {
  for (const t of [target, ...TIER_ORDER.filter((t) => t !== target)]) {
    const card = pickFrom(state, state.byTier[t], false);
    if (card) return card;
  }
  return null;
}

// One slot with the wanted kind, else the other. A forced ex slot is a Pokémon
// slot of tier 1.
function fillSlot(state: OfferState, wantTrainer: boolean, forcedEx: boolean): Card | null {
  const trainer = wantTrainer ? pickTrainer(state) : null;
  if (trainer) return trainer;
  return pickPokemon(state, forcedEx ? 1 : rollTier(state.rng)) ?? pickTrainer(state);
}

// Generates one 5-card offer: TRAINER_SLOTS Trainers in random slots, no name
// twice, and no name already held twice (a free pre-evolution counts, when the
// pool holds its chain). Mirrored by generateOffer in server/draft_offer.go.
//
// Pack 1 always offers an ex: its last slot is rolled as tier 1 (falling through
// to other tiers only if tier 1 has nothing eligible). A last pack with no Basic
// held is all Pokémon that field one.
export function generateOffer(
  byTier: Record<Tier, Card[]>,
  { isPack1, picks, alsoHeld = [], rng = Math.random }: OfferOptions,
): Card[] {
  const state: OfferState = {
    byTier,
    tally: tallyTypes(picks),
    synergy: buildSynergy(picks),
    held: copiesOwned([...picks, ...alsoHeld], TIER_ORDER.flatMap((t) => byTier[t])),
    shown: new Set(),
    picks,
    basics: picks.length === TOTAL_PACKS - 1 && !picks.some(givesBasic),
    rng,
  };
  const offer: Card[] = [];
  const open = SLOTS_PER_PACK - (isPack1 ? 1 : 0); // slots a Trainer may still take
  let need = TRAINER_SLOTS;

  for (let slot = 0; slot < SLOTS_PER_PACK; slot++) {
    const forcedEx = isPack1 && slot === SLOTS_PER_PACK - 1;
    const wantTrainer = !forcedEx && need > 0 && rng() * (open - slot) < need;
    const card = fillSlot(state, wantTrainer, forcedEx);
    if (!card) throw new Error('Card pool exhausted while generating offer');
    if (card.cardType === 'Trainer') need--;
    offer.push(card);
    state.shown.add(card.name);
  }

  return offer;
}
