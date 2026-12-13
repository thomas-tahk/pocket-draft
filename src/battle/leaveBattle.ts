import type { GameView } from '../game/types';
import type { InProgressBattle, RunBattle } from '../stores/run';
import { useGameStore } from '../game/store';
import { applySteps, inQueue } from './replayViews';

// Leaving a battle (#117). The saved log is the only truth: a resume or a timeout
// rebuilds the game from seed + deck + log, never from whatever game the server
// holds now (a replay opened during the countdown replaces it).

const never = new AbortController().signal;

// What starts the saved game: a pinned opponent comes along, otherwise the seed picks it.
const startOf = (s: InProgressBattle) => ({ you: s.yourDeck, seed: s.seed, energy: s.energy, bot: s.bot });

// The battle as the player left it: the view after the last logged step.
export async function resumeView(saved: InProgressBattle): Promise<GameView> {
  const views = await inQueue(() => applySteps(startOf(saved), saved.log, never));
  return views[views.length - 1];
}

// A battle left past the grace period: finish it as a concede and take the game's own record,
// which carries the bot's deck and every move, so the loss replays like any other.
// `unclaimed` is asked when the job starts, not when it is queued: a resume queued ahead of it may
// have claimed the battle by then, and rebuilding it as a concede would replace the live server
// game with a conceded copy. Then nothing is touched and null comes back.
// A live game of another battle (a Gauntlet fight started meanwhile) is never replaced: the loss is
// then recorded from the saved log alone, like a rebuild the engine could not do.
const otherGameIsLive = (saved: InProgressBattle) => {
  const { seed, view, status } = useGameStore.getState();
  // A game still loading (view null) is live too: its /api/new is in flight.
  if (!view) return status === 'loading';
  return seed !== null && seed !== saved.seed && view.phase !== 'over';
};

export async function timedOutBattle(saved: InProgressBattle, now: Date, unclaimed: () => boolean = () => true): Promise<RunBattle | null> {
  try {
    if (otherGameIsLive(saved)) throw new Error('another game is live');
    const log = [...saved.log, { type: 'Concede' as const, player: 0 }];
    const views = await inQueue(() => (unclaimed() && !otherGameIsLive(saved) ? applySteps(startOf(saved), log, never) : Promise.resolve(null)));
    if (!views) return null;
    const { record } = views[views.length - 1];
    return { result: 'loss', seed: record.seed, yourDeck: record.you, botDeck: record.bot, energy: saved.energy, botEnergy: saved.bot?.energy, actions: record.actions, endedAt: now.toISOString() };
  } catch {
    if (!unclaimed()) return null;
    // The engine could not rebuild it: the loss still counts; its replay will say it no longer matches.
    return { result: 'loss', seed: saved.seed, yourDeck: saved.yourDeck, botDeck: saved.bot?.deck ?? [], energy: saved.energy, botEnergy: saved.bot?.energy, actions: [], endedAt: now.toISOString() };
  }
}
