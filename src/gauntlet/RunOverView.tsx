import { useState, type ReactNode } from 'react';
import { ReplayView } from '../battle/ReplayView';
import { DeckShare } from '../components/DeckShare';
import type { CardPool } from '../data';
import type { RunBattle } from '../stores/run';
import type { DeckFile } from './decks';
import { ROUTE_SHAPE, type GauntletRun, type StopResult } from './run';

const stopName = (stop: number) => (ROUTE_SHAPE[stop] === 'leader' ? 'Leader' : ROUTE_SHAPE[stop] === 'champion' ? 'Champion' : `Fight ${stop + 1}`);
const TITLE = { won: 'Gauntlet won', lost: 'Gauntlet lost', quit: 'Gauntlet ended' } as const;
const WORD = { win: 'Won', loss: 'Lost', tie: 'Tie' } as const;

// "Won", "Lost twice, then won", "Not reached": what happened at one stop, in words.
function stopSummary(tries: StopResult[]): string {
  if (tries.length === 0) return 'Not reached';
  const losses = tries.filter((t) => t.result === 'loss').length;
  const last = tries[tries.length - 1].result;
  if (losses === 0) return last === 'win' ? 'Won' : 'Tie';
  const lost = `Lost ${losses === 1 ? 'once' : losses === 2 ? 'twice' : `${losses} times`}`;
  return last === 'win' ? `${lost}, then won` : lost;
}

type Props = {
  run: GauntletRun;
  decks: DeckFile;
  pool: CardPool;
  wrap: (name: string, el: ReactNode) => ReactNode;
  onHome: () => void;
  onNewRun: () => void;
};

// A finished Gauntlet run (#155): the result, the route with what happened at each stop, a replay for
// every fight played, and the final deck to copy. Wording is placeholder for the owner.
export function RunOverView({ run, decks, pool, wrap, onHome, onNewRun }: Props) {
  const [replaying, setReplaying] = useState<RunBattle | null>(null);
  if (replaying) return wrap('replay', <ReplayView battle={replaying} onExit={() => setReplaying(null)} />);

  const status = run.status === 'active' ? 'quit' : run.status;
  const wins = run.results.filter((r) => r.result === 'win').length;
  const nameOf = (id: string) => decks.opponents.find((o) => o.id === id)?.name ?? 'Unknown opponent';
  return wrap('gauntlet-over', (
    <main className="g-screen g-over" data-status={status}>
      <div className="g-head">
        <h1 data-testid="gauntlet-over-title">{TITLE[status]}</h1>
        <p>{wins} of {ROUTE_SHAPE.length} fights won · {run.results.length} played</p>
      </div>
      <ol className="g-route-list" aria-label={`Route, ${ROUTE_SHAPE.length} stops`}>
        {ROUTE_SHAPE.map((tier, stop) => {
          const tries = run.results.filter((r) => r.stop === stop);
          const state = tries.some((t) => t.result === 'win') ? 'beaten' : tries.length > 0 ? 'lost' : 'locked';
          return (
            <li key={stop} className={`g-over-stop ${state}`}>
              <span className={`g-node${tier === 'leader' || tier === 'champion' ? ' big' : ''}`} aria-hidden="true">
                {state === 'beaten' ? '✓' : state === 'lost' ? '✕' : tier === 'champion' ? '♛' : stop + 1}
              </span>
              <span className="g-over-what">
                <strong>{stopName(stop)}</strong>
                <span>{tries.length ? nameOf(tries[0].opponentId) : '—'}</span>
                <span className="g-over-sum">{stopSummary(tries)}</span>
              </span>
              <span className="g-over-tries">
                {tries.map((t, i) => t.battle && (
                  <button key={t.battle.seed} onClick={() => setReplaying(t.battle!)}
                    aria-label={`Replay ${stopName(stop)}${tries.length > 1 ? `, try ${i + 1}, ${WORD[t.result]}` : ''}`}>
                    Replay{tries.length > 1 ? ` ${i + 1}: ${WORD[t.result]}` : ''}
                  </button>
                ))}
              </span>
            </li>
          );
        })}
      </ol>
      <section className="g-over-deck panel" aria-label="Final deck">
        <h2>Your final deck</h2>
        <div className="g-over-share"><DeckShare deck={run.deck} pool={pool} energy={run.energy} /></div>
      </section>
      <div className="g-cta">
        <button onClick={onHome}>Home</button>
        <button className="btn-primary" onClick={onNewRun}>New run</button>
      </div>
    </main>
  ));
}
