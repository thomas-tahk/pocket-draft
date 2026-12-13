import { useState } from 'react';
import { HISTORY_CAP } from '../stores/draftStore';
import { onEscape, useDialog } from './useDialog';
import { ThemeToggle } from './ThemeToggle';

type Props = {
  cardCount: number;
  hasActiveRun: boolean;
  hasFinishedRun: boolean;
  runScore: { wins: number; losses: number } | null;
  canPractice: boolean;
  historyCount: number;
  onDraft: () => void;
  onContinue: () => void;
  onPractice: () => void;
  onPastRuns: () => void;
  onAutoDraft: () => void;
};

const HERO = [
  { src: 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_036_EN.png', alt: 'Charizard ex' },
  { src: 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_129_EN.png', alt: 'Mewtwo ex' },
];
const DRAFT_ART = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_129_EN_SM.webp';

function Heart() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C4 15 2 11 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 3-2 7-10 13z" /></svg>
  );
}

// The Gauntlet is the headline mode but is not wired up yet (#151): a disabled stub.
function GauntletPanel() {
  return (
    <section className="panel home-gauntlet" aria-labelledby="home-gauntlet-title">
      <h2 id="home-gauntlet-title">Gauntlet</h2>
      <p>Beat 6 trainers in a row with a plain 20-card deck. After each win, swap in cards from the 2 opponents you scouted.</p>
      <ul className="home-facts">
        <li>
          <span className="home-hearts" role="img" aria-label="3 of 3 lives left"><Heart /><Heart /><Heart /></span>
          <span><b>3 lives.</b> A loss costs one and you replay that fight.</span>
        </li>
        <li>
          <span className="home-mini" aria-hidden="true"><i /><b /><i /><b /><i className="l" /><b /><i /><b /><i /><b /><i className="l" /></span>
          <span><b>6 stops.</b> 2 trainers, a Leader, 2 trainers, the Champion.</span>
        </li>
      </ul>
      <button className="btn-primary home-primary" disabled>Coming soon</button>
    </section>
  );
}

function Hero() {
  return (
    <div className="home-hero">
      {HERO.map((c) => <img key={c.alt} src={c.src} alt={c.alt} width={245} height={342} />)}
    </div>
  );
}

function DraftActions(p: Props) {
  const [confirming, setConfirming] = useState(false);
  const main = p.hasActiveRun ? { label: 'Continue run', go: p.onContinue } : { label: 'Start draft', go: p.onDraft };
  return (
    <div className="home-actions">
      <button className="btn-primary home-primary" onClick={main.go}>{main.label}</button>
      {p.hasFinishedRun && <button onClick={p.onContinue}>View last run</button>}
      <button onClick={p.onPractice} disabled={!p.canPractice} aria-describedby="practice-reason">Practice</button>
      <button onClick={p.onPastRuns}>Past runs{p.historyCount > 0 ? ` (${p.historyCount} / ${HISTORY_CAP})` : ''}</button>
      {!p.canPractice && <span id="practice-reason" className="home-note">Finish a draft first to practice with your deck.</span>}
      {p.hasActiveRun && !confirming && (
        <button id="home-new-draft" className="home-link btn-quiet" onClick={() => setConfirming(true)}>Start a new draft instead</button>
      )}
      {p.hasActiveRun && confirming && p.runScore && (
        <EndRunConfirm score={p.runScore} onDraft={p.onDraft} onKeep={() => setConfirming(false)} />
      )}
    </div>
  );
}

function DraftPanel(p: Props) {
  return (
    <section className="home-draft" aria-labelledby="home-draft-title">
      <img className="home-draft-art" src={DRAFT_ART} alt="" width={64} height={90} />
      <div>
        <h2 id="home-draft-title">Draft</h2>
        <p className="home-note">{p.cardCount} draftable cards. Draft, shop, build a 20-card deck, then play a run.</p>
      </div>
      <DraftActions {...p} />
    </section>
  );
}

function HomeFooter({ onAutoDraft }: { onAutoDraft: () => void }) {
  return (
    <footer className="home-footer">
      <ThemeToggle />
      <button className="home-link btn-quiet" onClick={onAutoDraft}>Auto-draft (test)</button>
      <p className="home-foot">Fan-made. Not affiliated with any card game publisher.</p>
    </footer>
  );
}

export function HomeView(p: Props) {
  return (
    <main className="home">
      <h1 className="home-brand">Pocket Draft</h1>
      <Hero />
      <DraftPanel {...p} />
      <GauntletPanel />
      <HomeFooter onAutoDraft={p.onAutoDraft} />
    </main>
  );
}

function EndRunConfirm({ score, onDraft, onKeep }: { score: { wins: number; losses: number }; onDraft: () => void; onKeep: () => void }) {
  const ref = useDialog('home-new-draft');
  return (
    <div ref={ref} role="alertdialog" aria-label="End current run" aria-describedby="end-run-msg" className="home-endrun" onKeyDown={onEscape(onKeep)}>
      <p id="end-run-msg" className="home-note">This ends your current run ({score.wins}–{score.losses}).</p>
      <button onClick={onDraft}>End run and draft</button>
      <button data-autofocus onClick={onKeep}>Keep run</button>
    </div>
  );
}
