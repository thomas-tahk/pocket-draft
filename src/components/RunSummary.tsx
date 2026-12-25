import type { CardPool } from '../data';
import { runLine, runScore, STATUS_LABEL, type Run } from '../stores/run';
import { BattleList } from './BattleList';
import { RunMarks } from './RunMarks';
import { DeckShare } from './DeckShare';

type Props = {
  pool: CardPool;
  run: Run;
  onDraftAgain: () => void;
  onHome: () => void;
  onReplay: (index: number) => void;
};

// The ending of a run: result, every battle in order, and the way on.
export function RunSummary({ pool, run, onDraftAgain, onHome, onReplay }: Props) {
  const { wins, losses } = runScore(run);
  return (
    <main className="page" aria-label="Run summary">
      <header className="screen-header">
        <h1 data-testid="run-status" className="screen-title">{STATUS_LABEL[run.status]}</h1>
      </header>
      <section className="run-summary" data-status={run.status}>
      <div className="run-standing">
        <p data-testid="run-record" className="run-record">{runLine(run)}</p>
        <p className="run-tally">{wins} {wins === 1 ? 'win' : 'wins'}, {losses} {losses === 1 ? 'loss' : 'losses'}</p>
        <RunMarks wins={wins} losses={losses} />
      </div>
      <div className="run-next">
        <button className="run-btn run-btn-primary" onClick={onDraftAgain}>Draft again</button>
        <button className="run-btn" onClick={onHome}>Home</button>
      </div>
      <div className="run-history">
        <h2 className="run-sub">Battles</h2>
        {run.battles.length === 0 ? (
          <p className="run-empty">No battles were played.</p>
        ) : (
          <BattleList run={run} onReplay={onReplay} />
        )}
      </div>
      <div className="run-summary-share">
        <DeckShare deck={run.deck} pool={pool} energy={run.energy} />
      </div>
      </section>
    </main>
  );
}
