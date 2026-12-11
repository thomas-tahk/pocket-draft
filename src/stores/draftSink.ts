import type { RunSink } from '../battle/runSink';
import type { RunBattle } from './run';
import { useDraftStore } from './draftStore';

const noBattles: RunBattle[] = [];

export const draftSink: RunSink = {
  recordBattle: (battle) => useDraftStore.getState().recordBattle(battle),
  saveInProgress: (battle) => useDraftStore.getState().setInProgress(battle),
  readInProgress: () => useDraftStore.getState().run?.inProgress,
  useInProgress: () => useDraftStore((s) => s.run?.inProgress),
  useBattles: () => useDraftStore((s) => s.run?.battles ?? noBattles),
  useRunOpen: () => useDraftStore((s) => !s.run || s.run.status === 'active'),
  leaveTimesOut: true,
};
