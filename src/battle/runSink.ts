import type { InProgressBattle, RunBattle } from '../stores/run';

// What a battle needs from the run that started it (#154). Draft implements it
// (stores/draftSink.ts); Gauntlet brings its own, so the two never share a store.
export type RunSink = {
  recordBattle: (battle: RunBattle) => void;
  saveInProgress: (battle: InProgressBattle | undefined) => void;
  readInProgress: () => InProgressBattle | undefined; // now, for effects and handlers
  useInProgress: () => InProgressBattle | undefined; // subscribed, for rendering
  useBattles: () => RunBattle[]; // finished battles, in order: what replay reads
  useRunOpen: () => boolean; // false once the run has ended: the end screen then offers no rematch
  leaveTimesOut: boolean; // a left or closed battle is lost after LEAVE_GRACE_MS
};
