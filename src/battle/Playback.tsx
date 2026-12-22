import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ActionView, GameView } from '../game/types';
import { EnergyText } from './energy';
import { humanizeLine } from './humanize';
import { CardFace } from './pieces';

// The bot's turn, played back one action at a time (spec F14) so it can be
// followed on the board alone (owner 2026-12-22). Each play has two beats:
// first the card it used, large, with the board still as it was; then the card
// goes, the play lands on the board, the spot it touched lights up and a line
// by the opponent's hand says what happened. Nothing stays up once the turn is
// over (owner 2026-10-23). Skip runs the rest of the bot's turn with no wait.

const SETUP_MS = 550;
const TURN_START_MS = 1200; // the OPPONENT'S TURN flash (battle.css) ends first
const CARD_MS = 1100;
const LAND_MIN_MS = 900;
const LAND_MAX_MS = 3500; // only a long result, such as a knock-out with its points, gets this far
const COMPACT_OVER_CHARS = 60; // a longer result is set smaller, to stay clear of the Bench
const READ_MS_PER_CHAR = 25;
const SLOT_NAMES = ['left', 'behind', 'right'];
const SILENT_KINDS = ['setup', 'setup_return', 'setup_move', 'ready', 'concede']; // nothing to play back
const CARD_KINDS = ['play_basic', 'evolve', 'play_trainer', 'ability', 'attack', 'use_stadium']; // the card is shown first

export type Step = { index: number; action: ActionView };

const actorOf = (v: GameView) => (v.pending ? v.pending.player : v.active);

// What the play did, in words. The next turn's heading belongs to the turn banner.
const linesOf = (a: ActionView) => a.result.filter((l) => !l.startsWith('---')).map(humanizeLine);

const landMs = (a: ActionView) => Math.min(LAND_MAX_MS, Math.max(LAND_MIN_MS, linesOf(a).join(' ').length * READ_MS_PER_CHAR));

// The bot play that turned one view into the next, if it is one to play back.
function botPlay(before: GameView | null, now: GameView | null): Step | null {
  if (!before || !now || before.phase !== 'main' || now.actions.length <= before.actions.length) return null;
  const index = now.actions.length - 1;
  const action = now.actions[index];
  const shows = action.player === 1 && !SILENT_KINDS.includes(action.kind) && linesOf(action).length > 0;
  return shows ? { index, action } : null;
}

// Holds a new view back while the card the bot used is on show: the board changes only after it.
function useCardFirst(view: GameView | null, skipping: boolean) {
  const [released, setReleased] = useState<GameView | null>(null);
  const play = released === view ? null : botPlay(released, view);
  const announced = play && !skipping && play.action.card && CARD_KINDS.includes(play.action.kind) ? play : null;
  const holding = !!announced;
  useEffect(() => {
    if (!holding) { setReleased(view); return; }
    const t = setTimeout(() => setReleased(view), CARD_MS);
    return () => clearTimeout(t);
  }, [view, holding]);
  return { shown: holding ? released : view, announced };
}

// The play that has just landed on the board, until its time is up or you make a move.
function useLanded(shown: GameView | null, skipping: boolean, botToMove: boolean) {
  const [landed, setLanded] = useState<Step | null>(null);
  const seen = useRef<GameView | null>(null);
  // Before paint, so the play before it (or the turn banner) never flickers back in between.
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = shown;
    if (before !== shown) setLanded(skipping ? null : botPlay(before, shown));
  }, [shown, skipping]);
  // Between two plays the last one stays up; at the end of the turn it goes by itself.
  useEffect(() => {
    if (!landed || botToMove) return;
    const t = setTimeout(() => setLanded(null), landMs(landed.action));
    return () => clearTimeout(t);
  }, [landed, botToMove]);
  return { landed, clear: () => setLanded(null) };
}

const waitBefore = (view: GameView, last: Step | null) => {
  if (view.phase === 'setup') return SETUP_MS;
  return last ? landMs(last.action) : TURN_START_MS;
};

// Drives the bot (seat 1) whenever it is its move. `shown` is the view to draw; `step` the play on show.
export function useOpponentTurn(view: GameView | null, botStuck: boolean, runBot: () => Promise<void>) {
  const [skipping, setSkipping] = useState(false);
  // Setup is simultaneous: the bot places while you do (owner 2026-10-19 (8)).
  const botSetting = !!view && view.phase === 'setup' && !view.players[1].ready;
  const botToMove = !!view && view.phase !== 'over' && !botStuck && (botSetting || actorOf(view) === 1);
  const { shown, announced } = useCardFirst(view, skipping);
  const { landed, clear } = useLanded(shown, skipping, botToMove);
  const holding = !!announced;

  useEffect(() => {
    if (!view || !botToMove || holding) return;
    const t = setTimeout(() => void runBot(), skipping ? 0 : waitBefore(view, landed));
    return () => clearTimeout(t);
  }, [view, botToMove, holding, landed, skipping, runBot]);

  // A skip lasts until the bot hands control back, its last action included.
  useEffect(() => {
    if (skipping && !botToMove) setSkipping(false);
  }, [skipping, botToMove]);

  const skip = () => {
    setSkipping(true);
    clear();
  };
  const canSkip = !!view && (botToMove || holding) && view.phase !== 'setup' && !skipping;
  return { shown, step: announced ?? landed, announcing: holding, canSkip, skip, skipping };
}

// Data attributes for the board root that light the step's target (battle.css)
// and name the step on show.
export function flashAttrs(step: Step | null): Record<string, string> {
  if (!step) return {};
  const shown = { 'data-bot-step': String(step.index), 'data-bot-kind': step.action.kind };
  const t = step.action.target;
  if (!t || t.player < 0) return shown;
  const side = t.player === 0 ? 'my' : 'opp';
  if (t.pos === 0) return { ...shown, 'data-flash-zone': `${side}-active` };
  return { ...shown, 'data-flash-zone': `${side}-bench`, 'data-flash-slot': SLOT_NAMES[t.pos - 1] };
}

// Whether the play on show gave the turn to the player now active; a choice the bot makes in your turn doesn't.
export const handsOver = (step: Step | null, active: number) =>
  !!step && step.action.player !== active && step.action.result.some((l) => l.startsWith('---'));

// The words that mark a play's own line, where another card's effect can be told before it.
const OWN_LINE: Record<string, string> = { attack: ' used ', play_trainer: ' played ' };

// With the card up, only what was played: the damage and the rest come when it lands.
// A Confused attacker's line would give its flip away, so it reads the same either way.
function headline(a: ActionView, confused: boolean): string {
  if (a.kind === 'attack' && confused) return `Opponent's ${a.card?.name} attacks.`;
  const lines = linesOf(a);
  const line = lines.find((l) => l.includes(OWN_LINE[a.kind] ?? '')) ?? lines[0] ?? '';
  return line.replace(/ for \d+( \(.*\))?\.$/, '.');
}

export function BotPlay({ step, announcing, confused }: { step: Step | null; announcing: boolean; confused: boolean }) {
  if (!step) return null;
  const { action } = step;
  const lines = announcing ? [headline(action, confused)] : linesOf(action);
  return (
    <>
      {announcing && action.card && <div className="bt-botcard" data-testid="bot-card"><div data-zoom={action.card.id}><CardFace card={action.card} width={230} /></div></div>}
      <div className={lines.join(' ').length > COMPACT_OVER_CHARS ? 'bt-botline bt-botline-long' : 'bt-botline'} data-testid="bot-line" role="status">
        {lines.map((line, i) => <div key={i}><EnergyText text={line} /></div>)}
      </div>
    </>
  );
}

export function SkipButton({ onSkip }: { onSkip: () => void }) {
  return <button className="bt-skip" onClick={onSkip}>Skip</button>;
}
