import { useMemo } from 'react';
import { useStore } from 'zustand';
import type { RunSink } from '../battle/runSink';
import type { InProgressBattle } from '../stores/run';
import { GAUNTLET_KEY, createGauntletStore } from './store';
import { recordResult, updateBattle, type GauntletRun } from './run';

// The one gauntlet run of this browser, kept in localStorage under its own key.
export const gauntletStore = createGauntletStore(localStorage);

export const useGauntletRun = () => useStore(gauntletStore, (s) => s.run);
const getRun = () => gauntletStore.getState().run;
const setRun = (run: GauntletRun | null) => gauntletStore.getState().setRun(run);

// What a battle needs from a gauntlet run. The pinned opponent stays in the saved battle (a save is a
// merge over it), a result goes through recordResult, and a Gauntlet battle never times out.
export const gauntletSink: RunSink = {
  recordBattle: (battle) => { const run = getRun(); if (run) setRun(recordResult(run, battle.result, battle)); },
  saveInProgress: (battle: InProgressBattle | undefined) => {
    const run = getRun();
    if (!run) return;
    if (battle) setRun(updateBattle(run, battle));
    else setRun({ ...run, inProgress: undefined });
  },
  readInProgress: () => getRun()?.inProgress,
  useInProgress: () => useStore(gauntletStore, (s) => s.run?.inProgress),
  useBattles: () => {
    const results = useStore(gauntletStore, (s) => s.run?.results);
    return useMemo(() => results?.flatMap((r) => (r.battle ? [r.battle] : [])) ?? [], [results]);
  },
  // false: the end screen offers no rematch. Another try is the route's Battle button, which keeps the lives right.
  useRunOpen: () => false,
  leaveTimesOut: false,
};

export { GAUNTLET_KEY };
