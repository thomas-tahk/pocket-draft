import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Card } from '../types/card';
import { generateOffer, TOTAL_PACKS } from '../draft/offer';
import { indexByTier } from '../draft/tiers';
import { COPY_CAP_BY_NAME, copiesOwned } from '../draft/expansions';
import { newRun, quit, withBattle, type InProgressBattle, type Run, type RunBattle } from './run';

export { TOTAL_PACKS };
export const DECK_SIZE = 20;
export const SHOP_TICKETS = 4;
export const HISTORY_CAP = 7;

export type Phase = 'unstarted' | 'drafting' | 'shop' | 'deckbuild' | 'review';

export type DraftHistoryEntry = {
  id: string; // ULID-ish: epoch ms + random suffix
  completedAt: string; // ISO string
  pickIds: string[]; // 20 drafted picks (preserved for reference)
  shopPurchasedIds: string[]; // 0..4 shop purchases
  deck: Record<string, number>; // final 20-card deck (cardId → count)
  notes: string;
  wins: number;
  losses: number;
  run?: Run; // the run played with this deck, saved when it is left
};

type State = {
  pickIds: string[];
  offerIds: string[];
  packOffers: string[][]; // history of full 5-card offers per completed pack
  // The first n picks count as 2 copies: they were made when a pick was 2 copies.
  doubledPicks: number;
  shopPurchasedIds: string[];
  shopFinalized: boolean;
  deck: Record<string, number>; // cardId → count (1 or 2)
  deckFinalized: boolean;
  energy: string[]; // Energy Zone types picked at deckbuild; [] = not chosen yet (the default shows)
  history: DraftHistoryEntry[];
  run: Run | null; // starts when the deck is finalized
};

type Actions = {
  start: (pool: Card[]) => void;
  // `atPick` is the pack number the click was made on: a click from an earlier pack is ignored.
  pick: (cardId: string, pool: Card[], atPick?: number) => void;
  purchase: (cardId: string, pool: Card[]) => void; // pool: every card held or for sale
  unpurchase: (cardId: string) => void;
  finalizeShop: () => void;
  setDeck: (deck: Record<string, number>) => void; // one change of several cards, and its undo
  removeFromDeck: (cardId: string) => void;
  setEnergy: (types: string[]) => void;
  finalizeDeck: (energy?: string[]) => void;
  autoDraft: (picks: string[], deck: string[]) => void;
  archiveRun: () => void;
  recordBattle: (battle: RunBattle) => void;
  quitRun: () => void;
  setInProgress: (battle: InProgressBattle | undefined) => void;
  updateHistoryEntry: (id: string, updates: Partial<Pick<DraftHistoryEntry, 'notes' | 'wins' | 'losses'>>) => void;
  deleteHistoryEntry: (id: string) => void;
  reset: () => void;
};

const activeStateInitial: Omit<State, 'history'> = {
  run: null,
  pickIds: [],
  offerIds: [],
  packOffers: [],
  doubledPicks: 0,
  shopPurchasedIds: [],
  shopFinalized: false,
  deck: {},
  deckFinalized: false,
  energy: [],
};

const initialState: State = {
  ...activeStateInitial,
  history: [],
};

function sameDeck(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

function newEntryId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useDraftStore = create<State & Actions>()(
  persist(
    (set, get) => ({
      ...initialState,

      // Leaving a run never wipes it: an active run is quit, then saved on the
      // history entry made for its deck (an auto-draft, or an entry that is gone, drops it).
      archiveRun: () => {
        const { run, history } = get();
        if (!run) return;
        const ended = quit(run);
        // Old saves have no historyId: fall back to the entry with the same deck.
        const target = history.find((e) =>
          ended.historyId ? e.id === ended.historyId : !e.run && sameDeck(e.deck, ended.deck),
        );
        set({
          run: null,
          history: history.map((e) => (e === target ? { ...e, run: ended } : e)),
        });
      },

      start: (pool) => {
        get().archiveRun();
        const byTier = indexByTier(pool);
        const firstOffer = generateOffer(byTier, { isPack1: true, picks: [] });
        const { history } = get();
        set({ ...activeStateInitial, history, offerIds: firstOffer.map((c) => c.id) });
      },

      pick: (cardId, pool, atPick) => {
        const { pickIds, offerIds, packOffers } = get();
        // The next pack can offer the very same card: a click made on the old pack must not pick it again.
        if (atPick !== undefined && atPick !== pickIds.length) return;
        // Only a card of the current pack can be picked: a second click in the same tick, or one that
        // lands on the next pack, names a card that is no longer on offer.
        if (!offerIds.includes(cardId)) return;
        const picked = pool.find((c) => c.id === cardId);
        if (!picked) return;
        const newPickIds = [...pickIds, cardId];
        const newPackOffers = [...packOffers, offerIds];

        if (newPickIds.length >= TOTAL_PACKS) {
          set({ pickIds: newPickIds, offerIds: [], packOffers: newPackOffers });
          return;
        }

        const byId = new Map(pool.map((c) => [c.id, c]));
        const picksSoFar = newPickIds
          .map((id) => byId.get(id))
          .filter((c): c is Card => Boolean(c));
        const byTier = indexByTier(pool);
        const alsoHeld = picksSoFar.slice(0, get().doubledPicks);
        const nextOffer = generateOffer(byTier, { isPack1: false, picks: picksSoFar, alsoHeld });
        set({
          pickIds: newPickIds,
          offerIds: nextOffer.map((c) => c.id),
          packOffers: newPackOffers,
        });
      },

      purchase: (cardId, pool) => {
        const { pickIds, shopPurchasedIds, doubledPicks } = get();
        if (shopPurchasedIds.length >= SHOP_TICKETS) return;
        const byId = new Map(pool.map((c) => [c.id, c]));
        const name = byId.get(cardId)?.name;
        const held = [...pickIds, ...pickIds.slice(0, doubledPicks), ...shopPurchasedIds]
          .map((id) => byId.get(id))
          .filter((c): c is Card => Boolean(c));
        if (!name || (copiesOwned(held, pool).get(name) ?? 0) >= COPY_CAP_BY_NAME) return;
        set({ shopPurchasedIds: [...shopPurchasedIds, cardId] });
      },

      unpurchase: (cardId) => {
        const { shopPurchasedIds } = get();
        const idx = shopPurchasedIds.lastIndexOf(cardId);
        if (idx === -1) return;
        set({
          shopPurchasedIds: [
            ...shopPurchasedIds.slice(0, idx),
            ...shopPurchasedIds.slice(idx + 1),
          ],
        });
      },

      finalizeShop: () => set({ shopFinalized: true }),

      setDeck: (deck) => set({ deck }),

      removeFromDeck: (cardId) => {
        const { deck } = get();
        const current = deck[cardId] ?? 0;
        if (current <= 1) {
          const next = { ...deck };
          delete next[cardId];
          set({ deck: next });
        } else {
          set({ deck: { ...deck, [cardId]: current - 1 } });
        }
      },

      setEnergy: (types) => set({ energy: types }),

      finalizeDeck: (chosen) => {
        const { pickIds, shopPurchasedIds, deck, history } = get();
        const energy = chosen ?? get().energy ?? [];
        const entry: DraftHistoryEntry = {
          id: newEntryId(),
          completedAt: new Date().toISOString(),
          pickIds: [...pickIds],
          shopPurchasedIds: [...shopPurchasedIds],
          deck: { ...deck },
          notes: '',
          wins: 0,
          losses: 0,
        };
        // FIFO cap: newest first, drop oldest beyond HISTORY_CAP.
        const nextHistory = [entry, ...history].slice(0, HISTORY_CAP);
        set({ deckFinalized: true, energy, history: nextHistory, run: { ...newRun(deck, energy), historyId: entry.id } });
      },

      // Jumps straight to review with a finished draft, for testing battles.
      // Not saved to history: nobody drafted it.
      autoDraft: (picks, deck) => {
        get().archiveRun();
        const counts: Record<string, number> = {};
        for (const id of deck) counts[id] = (counts[id] ?? 0) + 1;
        const { history } = get();
        set({ ...activeStateInitial, history, pickIds: picks, shopFinalized: true, deck: counts, deckFinalized: true, run: newRun(counts) });
      },

      recordBattle: (battle) => {
        const { run } = get();
        if (run) set({ run: withBattle(run, battle) });
      },

      setInProgress: (inProgress) => {
        const { run } = get();
        if (run?.status === 'active') set({ run: { ...run, inProgress } });
      },

      quitRun: () => {
        const { run } = get();
        if (run) set({ run: quit(run) });
      },

      updateHistoryEntry: (id, updates) => {
        const { history } = get();
        set({
          history: history.map((e) => (e.id === id ? { ...e, ...updates } : e)),
        });
      },

      deleteHistoryEntry: (id) => {
        const { history } = get();
        set({ history: history.filter((e) => e.id !== id) });
      },

      reset: () => {
        get().archiveRun();
        const { history } = get();
        set({ ...activeStateInitial, history });
      },
    }),
    {
      name: 'pocket-draft-v0.4',
      // v3: a pick became 1 copy; an unfinished v2 draft keeps 2 per pick made.
      // v2: added the run record; a v1 deck already finalized starts an empty run.
      // v1: the draft grew from 16 to 20 picks and lost the free universals, so a
      // saved v0 draft cannot resume. Keep finished history, drop the active draft.
      version: 3,
      migrate: (persisted, version) => {
        if (version >= 3) return persisted as State & Actions;
        if (version >= 2) return withDoubledPicks(persisted as State & Actions);
        if (version >= 1) return withDoubledPicks(withRun(persisted as State & Actions));
        const { history = [] } = persisted as Partial<State>;
        return { ...initialState, history } as State & Actions;
      },
    },
  ),
);

// Picks already made keep their 2 copies, so a saved deck stays legal. A
// finished deck is stored as it is and needs nothing.
function withDoubledPicks(s: State & Actions): State & Actions {
  return { ...s, doubledPicks: s.deckFinalized ? 0 : (s.pickIds?.length ?? 0) };
}

// A v1 save has no run; a finalized deck gets an empty one.
function withRun(s: State & Actions): State & Actions {
  return { ...s, run: s.deckFinalized ? newRun(s.deck) : null };
}

export function derivePhase(
  s: Pick<State, 'pickIds' | 'offerIds' | 'shopFinalized' | 'deckFinalized'>,
): Phase {
  if (s.pickIds.length === 0 && s.offerIds.length === 0) return 'unstarted';
  if (s.pickIds.length < TOTAL_PACKS) return 'drafting';
  if (!s.shopFinalized) return 'shop';
  if (!s.deckFinalized) return 'deckbuild';
  return 'review';
}
