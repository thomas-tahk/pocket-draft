import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';
import type { GauntletRun } from './run';

// Its own key: the draft run lives in 'pocket-draft-v0.4' and is never touched.
export const GAUNTLET_KEY = 'pocket-draft-gauntlet';

type State = { run: GauntletRun | null };
type Actions = { setRun: (run: GauntletRun | null) => void };

// A store of the one gauntlet run, saved after every change. `storage` is
// localStorage in the app; tests pass an in-memory one.
export function createGauntletStore(storage: StateStorage) {
  return createStore<State & Actions>()(
    persist(
      (set) => ({ run: null, setRun: (run) => set({ run }) }),
      { name: GAUNTLET_KEY, version: 1, storage: createJSONStorage(() => storage), partialize: (s) => ({ run: s.run }) as State & Actions },
    ),
  );
}
