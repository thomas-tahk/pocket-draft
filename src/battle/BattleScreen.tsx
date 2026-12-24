import { useEffect, useState } from 'react';
import { useGameStore, type PinnedBot } from '../game/store';
import { draftSink } from '../stores/draftSink';
import type { RunSink } from './runSink';
import type { InProgressBattle } from '../stores/run';
import { Board } from './Board';
import { ConfirmDialog, EndScreen, GameMenu, endTurnWarning, type Confirm } from './EndControls';
import { choiceFor } from './Choice';
import { BotPlay, SkipButton, flashAttrs, handsOver, useOpponentTurn } from './Playback';
import { SetupIntro, useSetupIntro } from './Setup';
import './battle.css';
import './wide.css';

// The new battle screen (plan 1.19): renders the server's current game on the
// Pocket-style board, with End Turn, Concede and the end screen (1.27). Given a
// drafted deck (1.31) it starts a game with it; Rematch reuses that deck.
// `bot` pins the opponent; `sink` is the run the battle belongs to (Draft unless a run says otherwise).
type Props = { deck?: string[]; energy?: string[]; bot?: PinnedBot; seed?: number; sink?: RunSink; onExit?: () => void; practice?: boolean; resume?: InProgressBattle };

export function BattleScreen({ deck, energy, bot, seed, sink = draftSink, onExit, practice, resume }: Props) {
  const { view, status, error, log, seed: gameSeed, init, startGame, resumeGame, idle, dispatch, runBot, botStuck, restart } = useGameStore();
  const setInProgress = sink.saveInProgress;
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  useEffect(() => {
    if (resume) {
      // The player is back on the battle: claim it now, so the 90 s expiry (useLeaveExpiry) stands down
      // instead of racing the rebuild, which can take longer than the time that was left. A page that is
      // still hidden keeps its closed-tab stamp.
      const now = sink.readInProgress();
      const hidden = document.visibilityState === 'hidden';
      if (now && now.seed === resume.seed && (now.leftAt || (now.closedAt && !hidden))) setInProgress({ ...now, leftAt: null, closedAt: hidden ? now.closedAt ?? new Date().toISOString() : null });
      void resumeGame(resume);
    } else if (deck) void startGame(deck, { seed, energy, bot });
    else void init();
  }, [deck, energy, bot, seed, resume, sink, setInProgress, init, startGame, resumeGame]);

  // A run's battle is saved as it is played, so a reload or a closed tab can pick it up again.
  useEffect(() => {
    const g = useGameStore.getState();
    if (!deck || practice || g.status !== 'ready' || g.view?.phase === 'over' || g.seed === null) return;
    // A bot step that lands while the page is hidden must not wipe the closed-tab stamp.
    const hidden = document.visibilityState === 'hidden';
    const stamp = sink.readInProgress()?.closedAt ?? new Date().toISOString();
    setInProgress({ ...savedStart(g, deck, energy), log: g.log, leftAt: null, closedAt: hidden ? stamp : null });
  }, [deck, energy, practice, status, log, sink, setInProgress]);

  // A run's game ends once: save its result and replayable record. The store
  // ignores a seed it already holds, so a re-render cannot record it twice.
  const recordBattle = sink.recordBattle;
  const runOpen = sink.useRunOpen();
  // On mount this runs after startGame's effect has cleared the store, but with
  // the render's stale values, so read the store's current game here.
  useEffect(() => {
    const { view: current, status: now } = useGameStore.getState();
    if (!deck || practice || now !== 'ready' || current?.phase !== 'over' || !current.outcome) return;
    const { seed, you, bot: botDeck, botEnergy, actions } = current.record;
    recordBattle({ result: current.outcome, seed, yourDeck: you, botDeck, energy, ...(botEnergy ? { botEnergy } : {}), actions, endedAt: new Date().toISOString() });
  }, [deck, energy, practice, status, view, recordBattle]);


  // The bot (seat 1) plays whenever it is its move, one step at a time (F14).
  // The screen draws `shown`, which waits behind the store's view while the bot's card is up.
  // Your next choice waits for the play on show too, or its dimmed board would hide what hit you.
  const { shown, step, announcing, canSkip, skip, skipping } = useOpponentTurn(view, botStuck, runBot);
  const intro = useSetupIntro(shown);

  if (!view && resume && error) {
    return <ResumeFailed onRetry={() => void resumeGame(resume)} onStartOver={() => { setInProgress(undefined); void startGame(deck ?? resume.yourDeck, { seed, energy: energy ?? resume.energy, bot: bot ?? resume.bot }); }} />;
  }
  if (!shown) {
    return <div className="bt-root"><div style={{ color: 'var(--on-page)' }}>{error ? `Couldn't reach the game server: ${error}` : 'Loading game…'}</div></div>;
  }

  // Leaving a run's battle keeps it for 90 s on the run screen; a practice game just ends.
  const onLeave = async () => {
    await idle(); // a move still on its way to the server must be in the saved log
    const g = useGameStore.getState();
    // The game can be over while its last play is still on show: that battle is already recorded.
    const unfinished = g.seed !== null && g.view?.phase !== 'over';
    if (!practice && deck && unfinished) setInProgress({ ...savedStart(g, deck, energy), log: g.log, leftAt: new Date().toISOString(), closedAt: null });
    onExit?.();
  };

  const endTurn = () => void dispatch({ type: 'EndTurn', player: 0 });
  const onEndTurn = () => {
    const warning = endTurnWarning(shown);
    if (warning) setConfirm({ text: warning, okLabel: 'End Turn', onOk: endTurn });
    else endTurn();
  };
  const onReady = () => void dispatch({ type: 'SetupReady', player: 0 });
  const onConcede = () =>
    setConfirm({ text: 'Concede this game? It counts as a loss.', okLabel: 'Concede', onOk: () => void dispatch({ type: 'Concede', player: 0 }) });

  return (
    // A long press zooms a card; never the browser's image menu (iOS callout in battle.css).
    <div className="bt-root" {...flashAttrs(step)} onContextMenu={(e) => e.preventDefault()}>
      <Board view={shown} instant={skipping} bannerWaits={handsOver(step, shown.active)} cardOnShow={announcing ? step?.action.card : null} logKey={String(gameSeed)} onEndTurn={onEndTurn} onReady={onReady} choice={step ? null : choiceFor(shown, 0, (m) => void dispatch(m))}>
        {shown.phase !== 'over' && <GameMenu onConcede={onConcede} onLeave={onExit && (() => void onLeave())} />}
        <BotPlay step={step} announcing={announcing} confused={!!shown.players[1].active?.confused} />
        {canSkip && <SkipButton onSkip={skip} />}
        {intro.show && <SetupIntro view={shown} onDone={intro.finish} />}
        {confirm && <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />}
        {shown.phase === 'over' && !step && <EndScreen view={shown} canRematch={!deck || runOpen} onRematch={() => void restart()} onBack={onExit ?? (() => window.location.assign('/'))} />}
      </Board>
    </div>
  );
}

// What a saved battle needs to start the same game again: seed, decks and the pinned opponent.
function savedStart(g: { seed: number | null; bot: PinnedBot | null }, deck: string[], energy?: string[]) {
  return { seed: g.seed as number, yourDeck: deck, energy, ...(g.bot ? { bot: g.bot } : {}) };
}

function ResumeFailed({ onRetry, onStartOver }: { onRetry: () => void; onStartOver: () => void }) {
  return (
    <div className="bt-root">
      <div className="bt-dialog" role="alert" style={{ margin: 'auto' }}>
        <p>This battle could not be resumed.</p>
        <button className="bt-btn bt-btn-main" onClick={onRetry}>Try again</button>
        <button className="bt-btn" onClick={onStartOver}>Start a new battle</button>
      </div>
    </div>
  );
}
