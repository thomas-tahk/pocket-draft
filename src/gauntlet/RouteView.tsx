import { useState } from 'react';
import { CardPreview, type HoverState } from '../components/CardPreview';
import type { HoverPayload } from '../components/CardTile';
import type { DeckFile, OpponentDeck, OpponentTier } from './decks';
import { DeckList, Face, Lives, PreviewButton, showpiece, type CardIndex } from './parts';
import { ROUTE_SHAPE, type GauntletRun } from './run';

const TIER_LABEL: Record<OpponentTier, string> = { t1: 'Trainer', t2: 'Trainer', leader: 'Leader', champion: 'Champion' };
const stopName = (stop: number) => (ROUTE_SHAPE[stop] === 'leader' ? 'Leader' : ROUTE_SHAPE[stop] === 'champion' ? 'Champion' : `Fight ${stop + 1}`);
const NODE_MARK = { beaten: '✓', here: '★', locked: '' } as const;

type Props = {
  run: GauntletRun;
  decks: DeckFile;
  cards: CardIndex;
  onBattle: (opponentId: string) => void; // starts (or replays) the fight with this opponent
  onResume: () => void; // back into a battle left unfinished
  onHome: () => void;
};

function Line({ stop }: { stop: number }) {
  return (
    <ol className="g-line" aria-label={`Route, ${ROUTE_SHAPE.length} stops`}>
      {ROUTE_SHAPE.map((tier, i) => {
        const state = i < stop ? 'beaten' : i === stop ? 'here' : 'locked';
        const label = `${stopName(i)}, ${state === 'here' ? 'you are here' : state}`;
        return (
          <li key={i} className={`g-stop ${state}`}>
            <span className={`g-node${tier === 'leader' || tier === 'champion' ? ' big' : ''}`} role="img" aria-label={label}>
              {NODE_MARK[state] || (tier === 'champion' ? '♛' : i + 1)}
            </span>
            {stopName(i)}
          </li>
        );
      })}
    </ol>
  );
}

function OpponentCard({ o, on, cards, onHover, onPick }: { o: OpponentDeck; on: boolean; cards: CardIndex; onHover: (p: HoverPayload | null) => void; onPick?: () => void }) {
  const star = showpiece(o.cards, cards);
  const body = (
    <>
      {star && <Face card={star} onHover={onHover} />}
      <span className="g-opp-name">{o.name}</span>
      <span className="g-opp-sub">{TIER_LABEL[o.tier]} · {o.type}</span>
      <span className="g-opp-title">{o.title}</span>
      {onPick && <span className="g-tick">{on ? 'Showing list' : 'Tap to see list'}</span>}
    </>
  );
  if (!onPick) return <div className="g-opp is-picked">{body}</div>;
  return <PreviewButton card={star} onHover={onHover} className={`g-opp${on ? ' is-picked' : ''}`} aria-pressed={on} aria-controls={`g-list-${o.id}`} onClick={onPick}>{body}</PreviewButton>;
}

// What the last finished fight at this stop says to the player, if it was not a win.
function retryNote(run: GauntletRun): string | null {
  const last = run.results[run.results.length - 1];
  if (!last || last.stop !== run.stop) return null;
  if (last.result === 'loss') return 'You lost a life. Same opponent, a new game.';
  return last.result === 'tie' ? 'That was a tie, so it costs nothing. Same opponent, a new game.' : null;
}

export function RouteView({ run, decks, cards, onBattle, onResume, onHome }: Props) {
  const [hover, setHover] = useState<HoverState>(null);
  const [viewed, setViewed] = useState(0);
  const opponents = run.options.flatMap((id) => decks.opponents.find((o) => o.id === id) ?? []);
  const locked = run.phase === 'fight' ? opponents.filter((o) => o.id === run.opponentId) : opponents;
  const current = locked[Math.min(viewed, locked.length - 1)];
  const choosing = run.phase === 'choose' && locked.length > 1;
  const note = retryNote(run);
  const resuming = !!run.inProgress;
  const verb = resuming ? 'Resume battle' : note ? 'Battle again' : 'Battle';
  return (
    <main className="g-screen g-route">
      <header className="screen-header screen-header-static">
        <h2 className="screen-title">Fight {run.stop + 1} of {ROUTE_SHAPE.length}</h2>
        <Lives left={run.lives} />
      </header>
      <Line stop={run.stop} />
      <div className="g-head">
        <h1>{choosing ? 'Choose your opponent' : 'Your opponent'}</h1>
        <p>{note ?? (choosing ? `${stopName(run.stop)} is next. Tap a trainer to see their full list, then battle.` : 'Here is their full list.')}</p>
      </div>
      <div className="g-opps" role="group" aria-label="Opponents">
        {locked.map((o, i) => <OpponentCard key={o.id} o={o} on={i === viewed || !choosing} cards={cards} onHover={setHover} onPick={choosing ? () => setViewed(i) : undefined} />)}
      </div>
      {locked.map((o) => (
        <div key={o.id} hidden={o.id !== current?.id} className="g-list-slot">
          <DeckList id={`g-list-${o.id}`} title={`${o.name}'s list`} ids={o.cards} cards={cards} onHover={setHover} />
        </div>
      ))}
      <div className="g-cta">
        <button onClick={onHome}>Home</button>
        {current && <button className="btn-primary" aria-label={`${verb} ${current.name}`} onClick={() => (resuming ? onResume() : onBattle(current.id))}>{verb}</button>}
      </div>
      <CardPreview hover={hover} />
    </main>
  );
}
