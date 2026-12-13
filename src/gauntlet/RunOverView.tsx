import { useMemo, useState, type ReactNode } from 'react';
import { ReplayView } from '../battle/ReplayView';
import { CardPreview, type HoverState } from '../components/CardPreview';
import { DeckShare } from '../components/DeckShare';
import type { CardPool } from '../data';
import type { RunBattle } from '../stores/run';
import type { DeckFile } from './decks';
import { Face, Lives, type CardIndex } from './parts';
import { LIVES, ROUTE_SHAPE, type GauntletRun } from './run';

const stopName = (stop: number) => (ROUTE_SHAPE[stop] === 'leader' ? 'Leader' : ROUTE_SHAPE[stop] === 'champion' ? 'Champion' : `Fight ${stop + 1}`);
const TITLE = { won: 'Champion beaten', lost: 'Out of lives', quit: 'Run ended' } as const;
const MARK = { win: '✓', loss: 'lost', tie: 'tie' } as const;
const WORD = { win: 'Won', loss: 'Lost', tie: 'Tie' } as const;

// Cards in the deck that the starter did not have: what the run swapped in.
function swapped(run: GauntletRun, decks: DeckFile): number {
  const start = new Map<string, number>();
  for (const id of decks.starters.find((s) => s.id === run.starterId)?.cards ?? []) start.set(id, (start.get(id) ?? 0) + 1);
  return Object.entries(run.deck).reduce((sum, [id, n]) => sum + Math.max(0, n - (start.get(id) ?? 0)), 0);
}

type Props = {
  run: GauntletRun;
  decks: DeckFile;
  cards: CardIndex;
  pool: CardPool;
  wrap: (name: string, el: ReactNode) => ReactNode;
  onHome: () => void;
  onNewRun: () => void;
};

// A finished Gauntlet run (#155), after playmat-v2 lost.html / won.html: the route stepper, the result, a
// cause line, the stats strip, replay chips, the final deck as faces to hold, and the way on.
// Wording is placeholder for the owner.
export function RunOverView({ run, decks, cards, pool, wrap, onHome, onNewRun }: Props) {
  const [replaying, setReplaying] = useState<RunBattle | null>(null);
  const [hover, setHover] = useState<HoverState>(null);
  const faces = useMemo(() => Object.entries(run.deck)
    .flatMap(([id, n]) => { const card = cards.get(id); return card ? [{ card, n }] : []; })
    .sort((a, b) => Number(a.card.cardType === 'Trainer') - Number(b.card.cardType === 'Trainer') || (a.card.id < b.card.id ? -1 : 1)), [run.deck, cards]);
  if (replaying) return wrap('replay', <ReplayView battle={replaying} onExit={() => setReplaying(null)} />);

  const status = run.status as 'won' | 'lost' | 'quit';
  const nameOf = (id: string) => decks.opponents.find((o) => o.id === id)?.name ?? 'Unknown opponent';
  const beaten = new Set(run.results.filter((r) => r.result === 'win').map((r) => r.stop));
  const last = run.results[run.results.length - 1];
  const where = (stop: number) => `fight ${stop + 1} of ${ROUTE_SHAPE.length}${ROUTE_SHAPE[stop] === 'leader' ? ', the Leader' : ROUTE_SHAPE[stop] === 'champion' ? ', the Champion' : ''}`;
  const cause = status === 'won' ? `You cleared all ${ROUTE_SHAPE.length} stops with ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left.`
    : status === 'lost' && last ? `${nameOf(last.opponentId)} beat you at ${where(last.stop)}.`
    : `You ended the run at ${where(Math.min(run.stop, ROUTE_SHAPE.length - 1))}.`;
  const stats = [
    { n: beaten.size, label: 'Fights won' },
    status === 'won' ? { n: run.lives, label: 'Lives left' } : { n: LIVES - run.lives, label: 'Lives used' },
    { n: swapped(run, decks), label: 'Swapped' },
  ];
  const tries = new Map<number, number>();
  return wrap('gauntlet-over', (
    <main className="g-screen g-over" data-status={status}>
      <ol className="g-line" aria-label={`Route, ${beaten.size} of ${ROUTE_SHAPE.length} stops beaten`}>
        {ROUTE_SHAPE.map((tier, stop) => {
          const lost = !beaten.has(stop) && run.results.some((r) => r.stop === stop);
          const state = beaten.has(stop) ? 'beaten' : lost ? 'lost' : 'locked';
          const label = `${stopName(stop)}, ${state === 'beaten' ? 'beaten' : state === 'lost' ? 'lost' : 'not reached'}`;
          return (
            <li key={stop} className={`g-stop ${state}`}>
              <span className={`g-node${tier === 'leader' || tier === 'champion' ? ' big' : ''}`} role="img" aria-label={label}>
                {state === 'beaten' ? '✓' : state === 'lost' ? '✕' : tier === 'champion' ? '♛' : stop + 1}
              </span>
              {stopName(stop)}
            </li>
          );
        })}
      </ol>
      <section className="g-over-panel panel" aria-labelledby="g-over-h">
        <h1 id="g-over-h" data-testid="gauntlet-over-title">{TITLE[status]}</h1>
        <Lives left={run.lives} />
        <p className="g-over-cause">{cause}</p>
        <dl className="g-over-stats">
          {stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.n}</dd></div>)}
        </dl>
        {run.results.some((r) => r.battle) && (
          <>
            <h2 className="g-over-lbl">Replay a fight</h2>
            <ul className="g-over-chips">
              {run.results.map((r) => {
                const k = (tries.get(r.stop) ?? 0) + 1;
                tries.set(r.stop, k);
                const again = run.results.filter((x) => x.stop === r.stop).length > 1;
                return r.battle && (
                  <li key={r.battle.seed}>
                    <button className={`g-chip ${r.result}`} onClick={() => setReplaying(r.battle!)}
                      aria-label={`Replay ${stopName(r.stop)}${again ? `, try ${k}` : ''}, ${WORD[r.result]}, ${nameOf(r.opponentId)}`}>
                      {stopName(r.stop)} {MARK[r.result]}{again ? ` ${k}` : ''}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <h2 className="g-over-lbl">{status === 'won' ? 'Your winning deck' : 'Your deck at the end'}</h2>
        <ul className="g-over-deck" aria-label="Final deck">
          {faces.map(({ card, n }) => (
            <li key={card.id}><Face card={card} onHover={setHover} focusable /><b aria-label={`${n} copies`}>×{n}</b></li>
          ))}
        </ul>
        <div className="g-over-share"><DeckShare deck={run.deck} pool={pool} energy={run.energy} /></div>
        <div className="g-over-go">
          <button className="btn-primary" onClick={onNewRun}>Start new run</button>
          <button onClick={onHome}>Back to home</button>
        </div>
      </section>
      <CardPreview hover={hover} />
    </main>
  ));
}
