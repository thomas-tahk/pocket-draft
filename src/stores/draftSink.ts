import type { RunSink } from '../battle/runSink';
import { useDraftStore } from './draftStore';

export const draftSink: RunSink = {
  recordBattle: (battle) => useDraftStore.getState().recordBattle(battle),
  saveInProgress: (battle) => useDraftStore.getState().setInProgress(battle),
  readInProgress: () => useDraftStore.getState().run?.inProgress,
  useRunOpen: () => useDraftStore((s) => !s.run || s.run.status === 'active'),
};
