import { useState, type ReactNode } from 'react';
import { onEscape, useDialog } from './useDialog';
import type { CardPool } from '../data';
import { STATUS_LABEL, runLine, runScore, type Run } from '../stores/run';
import { BattleList } from './BattleList';
import { LeaveCountdown } from './LeaveCountdown';
import { ReviewView } from './ReviewView';
import { RunMarks } from './RunMarks';
import { RunSummary } from './RunSummary';

type Props = {
  pool: CardPool;
  deck: Record<string, number>;
  run: Run | null;
  onNextBattle: () => void;
  onReturn: () => void;
  onReplay: (index: number) => void;
  onQuit: () => void;
  onNewDraft: () => void;
  onHome: () => void;
};

// An on-screen confirm: focus goes to its safe button, Escape cancels, focus goes back to the opener.
function Confirm({ label, testId, returnId, onCancel, children }: { label: string; testId?: string; returnId?: string; onCancel: () => void; children: ReactNode }) {
  const ref = useDialog(returnId);
  return (
    <div ref={ref} role="alertdialog" aria-label={label} className="run-confirm" data-testid={testId} onKeyDown={onEscape(onCancel)}>
      {children}
    </div>
  );
}

export function RunView({ pool, deck, run, onNextBattle, onReturn, onReplay, onQuit, onNewDraft, onHome }: Props) {
  const [confirmingQuit, setConfirmingQuit] = useState(false);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  if (!run) return <ReviewView pool={pool} deck={deck} run={run} onNewDraft={onNewDraft} onHome={onHome} />;
  if (run.status !== 'active') return <RunSummary pool={pool} run={run} onDraftAgain={onNewDraft} onHome={onHome} onReplay={onReplay} />;
  const { wins, losses, ties } = runScore(run);
  // Starting a new draft mid-run quits it first, so no button ends a run silently. Home just leaves the run open.
  const guard = (leave: () => void) => () => setLeaving(() => leave);

  return (
    <ReviewView pool={pool} deck={deck} run={null} energy={run.energy} onNewDraft={guard(onNewDraft)} onHome={onHome}>
      <section className="run-panel" aria-label="Run">
        <h2 className="sr-only">Your run</h2>
        <div className="run-standing">
          <p data-testid="run-record" className="run-record">{runLine(run)}</p>
          <p data-testid="run-status" className="run-status">{STATUS_LABEL[run.status]}</p>
          <RunMarks wins={wins} losses={losses} />
          {ties > 0 && <p className="run-ties">{ties} {ties === 1 ? 'tie' : 'ties'} (count toward neither)</p>}
        </div>

        <div className="run-next">
          {run.inProgress?.leftAt && <LeaveCountdown battle={run.inProgress} onReturn={onReturn} />}
          {!run.inProgress && (
            <>
              <button className="run-btn run-btn-primary" onClick={onNextBattle}>Next battle</button>
              <p className="run-opponent">Opponent: practice bot</p>
            </>
          )}
        </div>

        <div className="run-history">
          <h3 className="run-sub">Battles</h3>
          {run.battles.length === 0 ? (
            <p className="run-empty">No battles yet.</p>
          ) : (
            <BattleList run={run} onReplay={onReplay} />
          )}
        </div>

        <div className="run-foot">
        {!confirmingQuit && (
          <button id="quit-run-open" className="run-btn run-btn-quit" onClick={() => setConfirmingQuit(true)}>Quit run</button>
        )}
        {confirmingQuit && (
          <Confirm label="Quit run" returnId="quit-run-open" onCancel={() => setConfirmingQuit(false)}>
            <p>Quit this run? It ends at {wins}–{losses}.</p>
            <button className="run-btn run-btn-danger" data-testid="quit-confirm" onClick={onQuit}>Yes, quit run</button>
            <button className="run-btn" data-autofocus onClick={() => setConfirmingQuit(false)}>Keep playing</button>
          </Confirm>
        )}
        {leaving && (
          <Confirm label="Leave run" testId="leave-confirm" onCancel={() => setLeaving(null)}>
            <p>This quits your run at {wins}–{losses}.</p>
            <button className="run-btn run-btn-danger" data-testid="leave-ok" onClick={() => { onQuit(); leaving(); }}>Quit run and leave</button>
            <button className="run-btn" data-testid="leave-cancel" data-autofocus onClick={() => setLeaving(null)}>Keep playing</button>
          </Confirm>
        )}
        </div>
      </section>
    </ReviewView>
  );
}
