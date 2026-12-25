import { RUN_LOSSES_TO_LOSE, RUN_WINS_TO_WIN } from '../stores/run';

// Round for a win, square for a loss; filled = earned. Shape and the word differ, never colour alone.
function Marks({ kind, count, total }: { kind: 'win' | 'loss'; count: number; total: number }) {
  const label = kind === 'win' ? 'Wins' : 'Losses';
  return (
    <div className="run-marks" data-testid={kind === 'win' ? 'run-wins' : 'run-losses'}>
      <span className="run-marks-label">{label} {count} of {total}</span>
      <span className="run-marks-row" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`run-mark run-mark-${kind}${i < count ? ' filled' : ''}`}>
            {i < count ? (kind === 'win' ? 'W' : 'L') : ''}
          </span>
        ))}
      </span>
    </div>
  );
}

export function RunMarks({ wins, losses }: { wins: number; losses: number }) {
  return (
    <div className="run-marks-wrap">
      <Marks kind="win" count={wins} total={RUN_WINS_TO_WIN} />
      <Marks kind="loss" count={losses} total={RUN_LOSSES_TO_LOSE} />
    </div>
  );
}
