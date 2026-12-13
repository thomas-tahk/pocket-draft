import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';
import type { GauntletRun } from './run';

// Its own key: the draft run lives in 'pocket-draft-v0.4' and is never touched.
export const GAUNTLET_KEY = 'pocket-draft-gauntlet';

type State = { run: GauntletRun | null };
type Actions = { setRun: (run: GauntletRun | null) => void };

type Loose = Record<string, unknown>;
const isObject = (x: unknown): x is Loose => typeof x === 'object' && x !== null && !Array.isArray(x);
const PHASES = ['choose', 'fight', 'reward', 'energy', 'over'];
const OUTCOMES = ['won', 'lost', 'quit'];

// Whether a stored value has the shape of a run the app can use. Anything else (a run saved by an
// earlier build, a damaged value) is dropped on load, so the player starts a fresh run, not a crash.
function isRun(x: unknown): x is GauntletRun {
  if (!isObject(x) || !PHASES.includes(x.phase as string)) return false;
  const counts = [x.seed, x.stop, x.lives].every((n) => typeof n === 'number') && typeof x.starterId === 'string';
  const lists = [x.energy, x.weakTo, x.options, x.results].every(Array.isArray) && isObject(x.deck);
  if (!counts || !lists) return false;
  if (x.phase === 'over') return OUTCOMES.includes(x.outcome as string);
  if (x.phase !== 'fight') return true;
  if (typeof x.opponentId !== 'string') return false;
  return x.inProgress === undefined || (isObject(x.inProgress) && isObject(x.inProgress.bot));
}

// A store of the one gauntlet run, saved after every change. `storage` is
// localStorage in the app; tests pass an in-memory one.
export function createGauntletStore(storage: StateStorage) {
  return createStore<State & Actions>()(
    persist(
      (set) => ({ run: null, setRun: (run) => set({ run }) }),
      {
        name: GAUNTLET_KEY,
        version: 1,
        storage: createJSONStorage(() => storage),
        partialize: (s) => ({ run: s.run }) as State & Actions,
        merge: (stored, current) => ({ ...current, run: isObject(stored) && isRun(stored.run) ? stored.run : null }),
      },
    ),
  );
}
