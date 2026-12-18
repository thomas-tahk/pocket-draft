import type { EnergyType } from '../types/card';
import { ZONE_TYPES } from '../game/energy';
import { COPY_CAP_BY_NAME } from '../draft/expansions';
import type { InProgressBattle, RunBattle } from '../stores/run';
import type { DeckFile, OpponentTier } from './decks';
import type { GauntletData, Offer } from './offers';
import { deriveSeed, seededRng, shuffled } from './rng';

export const LIVES = 3;
export const MAX_ENERGY_TYPES = 2; // the Leader reward adds a second type (docs/gauntlet.md)
// The tier of each of the 6 stops: 2 trainers, the Leader, 2 trainers, the Champion.
export const ROUTE_SHAPE: OpponentTier[] = ['t1', 't1', 'leader', 't2', 't2', 'champion'];
const WEAKNESS_SAFE_STOPS = 2; // fights 1-2 never show a type the starter is weak to
const OPTIONS_PER_STOP = 2;

export type StopResult = { stop: number; opponentId: string; result: RunBattle['result']; battle?: RunBattle };

// choose: pick 1 of the stop's opponents; fight: that battle is due; reward: pick an
// offer or skip (after a win, or the consolation after a loss); energy: after a
// Leader, add a second type or keep one; over: won, lost or quit.
export type Phase = 'choose' | 'fight' | 'reward' | 'energy' | 'over';

export type Outcome = 'won' | 'lost' | 'quit';

type Common = {
  seed: number;
  starterId: string;
  deck: Record<string, number>; // cardId -> count, always 20 cards
  energy: string[];
  weakTo: string[]; // types weak against the starter's Pokémon of its own Energy type
  stop: number; // index into ROUTE_SHAPE of the fight due (or 6 once won)
  options: string[]; // opponent ids on offer at this stop
  lives: number;
  results: StopResult[];
};

// The phase decides what else a run holds. In a fight: the opponent chosen for this stop, and the battle
// being played, saved so a reload resumes it (unlike a draft run its opponent's deck is pinned in
// `bot`, not rebuilt from the seed; it never times out). Over: how it ended.
export type GauntletRun =
  | (Common & { phase: 'choose' | 'reward' | 'energy' })
  | (Common & { phase: 'fight'; opponentId: string; inProgress?: InProgressBattle })
  | (Common & { phase: 'over'; outcome: Outcome });

export type LiveRun = Exclude<GauntletRun, { phase: 'over' }>;
export type OverRun = Extract<GauntletRun, { phase: 'over' }>;
export const isLive = (run: GauntletRun | null): run is LiveRun => !!run && run.phase !== 'over';
export const inProgressOf = (run: GauntletRun | null): InProgressBattle | undefined => (run?.phase === 'fight' ? run.inProgress : undefined);

const common = (run: Common): Common => ({
  seed: run.seed, starterId: run.starterId, deck: run.deck, energy: run.energy, weakTo: run.weakTo,
  stop: run.stop, options: run.options, lives: run.lives, results: run.results,
});

// How a stop is named, and whether it is one of the two big ones (the Leader, the Champion).
export const isBigStop = (stop: number) => ROUTE_SHAPE[stop] === 'leader' || ROUTE_SHAPE[stop] === 'champion';
export const stopName = (stop: number) => (ROUTE_SHAPE[stop] === 'leader' ? 'Leader' : ROUTE_SHAPE[stop] === 'champion' ? 'Champion' : `Fight ${stop + 1}`);

export type SwapResult = { ok: true; run: GauntletRun } | { ok: false; reason: string };

const toCounts = (ids: string[]) => ids.reduce<Record<string, number>>((m, id) => ({ ...m, [id]: (m[id] ?? 0) + 1 }), {});
const toIds = (deck: Record<string, number>) => Object.entries(deck).flatMap(([id, n]) => Array<string>(n).fill(id));

export const tierOfStop = (stop: number): OpponentTier => ROUTE_SHAPE[stop];

export const beatenIds = (run: Pick<GauntletRun, 'results'>): string[] =>
  run.results.filter((r) => r.result === 'win').map((r) => r.opponentId);

// The two opponents for a stop: from its tier pool, never one already beaten, and
// in fights 1-2 never a type the starter is weak to. A pool too thin for the weakness
// rule relaxes that rule only. Fewer than 2 left shows 1; none left is an error.
export function drawOptions(run: Common, decks: DeckFile): string[] {
  const tier = tierOfStop(run.stop);
  const beaten = new Set(beatenIds(run));
  const fresh = decks.opponents.filter((o) => o.tier === tier && !beaten.has(o.id));
  if (fresh.length === 0) throw new Error(`No unbeaten ${tier} opponents left in the decks file`);
  const safe = fresh.filter((o) => run.stop >= WEAKNESS_SAFE_STOPS || !run.weakTo.includes(o.type));
  const pool = safe.length >= OPTIONS_PER_STOP ? safe : fresh;
  const ids = pool.map((o) => o.id);
  return shuffled(ids, seededRng(deriveSeed(run.seed, 500 + run.stop))).slice(0, OPTIONS_PER_STOP);
}

function openStop(run: Common, decks: DeckFile): GauntletRun {
  return { ...common(run), options: drawOptions(run, decks), phase: 'choose' };
}

export function newGauntlet(seed: number, starterId: string, data: GauntletData): GauntletRun {
  const starter = data.decks.starters.find((s) => s.id === starterId);
  if (!starter) throw new Error(`Unknown starter: ${starterId}`);
  const weakTo = new Set<string>();
  for (const id of starter.cards) {
    const card = data.allCards.find((c) => c.id === id);
    if (card?.weakness && starter.energy.includes(card.cardType)) weakTo.add(card.weakness);
  }
  const run: Common = {
    seed, starterId, deck: toCounts(starter.cards), energy: [...starter.energy], weakTo: [...weakTo],
    stop: 0, options: [], lives: LIVES, results: [],
  };
  return openStop(run, data.decks);
}

const ended = (run: Common, outcome: Outcome): GauntletRun => ({ ...common(run), phase: 'over', outcome });

export function quitGauntlet(run: GauntletRun): GauntletRun {
  return run.phase === 'over' ? run : ended(run, 'quit');
}

// Pick which of the stop's opponents to fight. Anything else is refused (unchanged).
export function chooseOpponent(run: GauntletRun, opponentId: string): GauntletRun {
  if (run.phase !== 'choose' || !run.options.includes(opponentId)) return run;
  return { ...run, phase: 'fight', opponentId };
}

// What a finished battle does to the run. Only a due fight counts; a battle
// already recorded (same seed) comes back unchanged. A win goes to the reward; a
// loss costs a life and goes to the consolation reward, then the same opponent
// again; a tie replays with no cost.
export function recordResult(run: GauntletRun, result: RunBattle['result'], battle?: RunBattle): GauntletRun {
  if (run.phase !== 'fight') return run;
  if (battle && run.results.some((r) => r.battle?.seed === battle.seed)) return run;
  const entry: StopResult = { stop: run.stop, opponentId: run.opponentId, result, ...(battle ? { battle } : {}) };
  const next = { ...common(run), results: [...run.results, entry] };
  if (result === 'tie') return { ...next, phase: 'fight', opponentId: run.opponentId };
  if (result === 'loss') return next.lives <= 1 ? ended({ ...next, lives: 0 }, 'lost') : { ...next, lives: next.lives - 1, phase: 'reward' };
  if (run.stop === ROUTE_SHAPE.length - 1) return ended({ ...next, stop: run.stop + 1 }, 'won');
  return { ...next, stop: run.stop + 1, phase: 'reward' };
}

// After the reward is taken or skipped. A loss replays the same opponent; a Leader
// beaten with room for a second Energy type opens the energy choice; any other
// win moves on to choosing the next opponent.
function afterReward(run: GauntletRun, decks: DeckFile): GauntletRun {
  const last = run.results[run.results.length - 1];
  if (last.result === 'loss') return { ...common(run), phase: 'fight', opponentId: last.opponentId };
  if (tierOfStop(last.stop) === 'leader' && run.energy.length < MAX_ENERGY_TYPES) return { ...run, phase: 'energy' };
  return openStop(run, decks);
}

export function skipReward(run: GauntletRun, data: GauntletData): GauntletRun {
  return run.phase === 'reward' ? afterReward(run, data.decks) : run;
}

// null keeps the one type. Anything not allowed (wrong phase, a repeat, Colorless,
// a third type) returns the run unchanged.
export function chooseEnergy(run: GauntletRun, type: EnergyType | null, data: GauntletData): GauntletRun {
  if (run.phase !== 'energy') return run;
  if (type === null) return openStop(run, data.decks);
  if (!(ZONE_TYPES as readonly string[]).includes(type) || run.energy.includes(type)) return run;
  return openStop({ ...run, energy: [...run.energy, type] }, data.decks);
}

const hasBasic = (deck: Record<string, number>, data: GauntletData) =>
  data.allCards.some((c) => c.stage === 'Basic' && c.cardType !== 'Trainer' && (deck[c.id] ?? 0) > 0);

function swapProblem(run: GauntletRun, offer: Offer, leaving: string[], data: GauntletData): string | null {
  if (run.phase !== 'reward') return 'No reward is waiting';
  if (leaving.length !== offer.cards.length) return `Choose ${offer.cards.length} cards to leave`;
  const next = { ...run.deck };
  for (const id of leaving) {
    if (!next[id]) return 'You can only remove cards from your deck';
    next[id] -= 1;
  }
  for (const id of offer.cards) next[id] = (next[id] ?? 0) + 1;
  const names = new Map(data.allCards.map((c) => [c.id, c.name]));
  const byName = new Map<string, number>();
  for (const [id, n] of Object.entries(next)) {
    const name = names.get(id);
    if (!name) return `Unknown card ${id}`;
    byName.set(name, (byName.get(name) ?? 0) + n);
  }
  if ([...byName.values()].some((n) => n > COPY_CAP_BY_NAME)) return `At most ${COPY_CAP_BY_NAME} copies of a card`;
  return hasBasic(next, data) ? null : 'The deck needs a Basic Pokémon';
}

// Takes the offer in exchange for `leaving` (one card id per card leaving; a card
// with two copies listed twice), or refuses with the reason. Never leaves an
// illegal deck.
export function applySwap(run: GauntletRun, offer: Offer, leaving: string[], data: GauntletData): SwapResult {
  const reason = swapProblem(run, offer, leaving, data);
  if (reason) return { ok: false, reason };
  const deck = { ...run.deck };
  for (const id of leaving) deck[id] -= 1;
  for (const id of offer.cards) deck[id] = (deck[id] ?? 0) + 1;
  for (const id of Object.keys(deck)) if (deck[id] === 0) delete deck[id];
  return { ok: true, run: afterReward({ ...run, deck }, data.decks) };
}

// A new seed for each battle: a replay after a loss or tie is a new game.
export function battleSeed(run: GauntletRun): number {
  return deriveSeed(run.seed, 1000 + run.results.length);
}

// Starts the due battle, pinning the opponent's deck from the decks file. A
// battle already in progress comes back as is, so a reload resumes the same one.
export function beginBattle(run: GauntletRun, decks: DeckFile): GauntletRun {
  if (run.phase !== 'fight' || run.inProgress) return run;
  const opponent = decks.opponents.find((o) => o.id === run.opponentId);
  if (!opponent) throw new Error(`Unknown opponent: ${run.opponentId}`);
  const inProgress: InProgressBattle = {
    seed: battleSeed(run), yourDeck: toIds(run.deck), energy: [...run.energy], log: [], leftAt: null,
    bot: { deck: [...opponent.cards], energy: [...opponent.energy] },
  };
  return { ...run, inProgress };
}

export function updateBattle(run: GauntletRun, patch: Partial<InProgressBattle>): GauntletRun {
  return run.phase === 'fight' && run.inProgress ? { ...run, inProgress: { ...run.inProgress, ...patch } } : run;
}
