import { useState } from 'react';
import { HISTORY_CAP } from '../stores/draftStore';
import { onEscape, useDialog } from './useDialog';
import { ThemeToggle } from './ThemeToggle';
import { Lives } from '../gauntlet/parts';
import { LIVES, ROUTE_SHAPE, isBigStop } from '../gauntlet/run';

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
  hasGauntletRun: boolean;
  onGauntlet: () => void;
  onGauntletAbandon: () => void;
};

const HERO = [
  { src: 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_036_EN.png', alt: 'Charizard ex' },
  { src: 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_129_EN.png', alt: 'Mewtwo ex' },
];
const DRAFT_ART = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_129_EN_SM.webp';


// The Gauntlet is the front door: a cream panel with its two rules and one gold button (the Draft panel below it is the quiet way in).
function GauntletPanel(p: Props) {
  const [confirming, setConfirming] = useState(false);
  return (
    <section className="home-gauntlet" aria-labelledby="home-gauntlet-title">
      <span className="g-offer-tag">Early version</span>
      <h2 id="home-gauntlet-title">Gauntlet</h2>
      <p className="home-note">Beat 6 trainers in a row with a plain 20-card deck. After each win, pick 1 of 3 card offers. One always comes from the deck you beat.</p>
      <ul className="home-facts">
        <li><Lives left={LIVES} /><span><b>3 lives.</b> A loss costs one and you replay that fight.</span></li>
        <li>
          <span className="home-pips" role="img" aria-label={`${ROUTE_SHAPE.length} stops`}>
            {ROUTE_SHAPE.map((_, i) => <i key={i} className={isBigStop(i) ? 'big' : ''} />)}
          </span>
          <span><b>6 stops.</b> 2 trainers, a Leader, 2 trainers, the Champion.</span>
        </li>
      </ul>
      <div className="home-actions">
        <button className="btn-primary home-primary" onClick={p.onGauntlet}>{p.hasGauntletRun ? 'Continue Gauntlet' : 'Start Gauntlet'}</button>
        {p.hasGauntletRun && !confirming && (
          <button id="home-abandon-gauntlet" className="home-link btn-quiet" onClick={() => setConfirming(true)}>Abandon this Gauntlet run</button>
        )}
        {p.hasGauntletRun && confirming && <AbandonGauntletConfirm onAbandon={p.onGauntletAbandon} onKeep={() => setConfirming(false)} />}
      </div>
    </section>
  );
}

function AbandonGauntletConfirm({ onAbandon, onKeep }: { onAbandon: () => void; onKeep: () => void }) {
  const ref = useDialog('home-abandon-gauntlet');
  return (
    <div ref={ref} role="alertdialog" aria-label="Abandon Gauntlet run" aria-describedby="abandon-gauntlet-msg" className="home-endrun" onKeyDown={onEscape(onKeep)}>
      <p id="abandon-gauntlet-msg" className="home-note">This ends your current Gauntlet run.</p>
      <button onClick={onAbandon}>Abandon run</button>
      <button data-autofocus onClick={onKeep}>Keep run</button>
    </div>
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
      <button onClick={main.go}>{main.label}</button>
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
      <GauntletPanel {...p} />
      <DraftPanel {...p} />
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
