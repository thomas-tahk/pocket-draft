import { useState } from 'react';
import { CardPreview, type HoverState } from '../components/CardPreview';
import type { StarterDeck } from './decks';
import { DeckList, Face, Lives, PreviewButton, firstMons, type CardIndex } from './parts';
import { LIVES } from './run';

type Props = { starters: StarterDeck[]; cards: CardIndex; onStart: (starterId: string) => void; onHome: () => void };

// Three starters side by side. Tapping one marks it and shows its full list; Start takes it.
export function StarterView({ starters, cards, onStart, onHome }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverState>(null);
  const chosen = starters.find((s) => s.id === picked);
  return (
    <main className="g-screen">
      <header className="screen-header screen-header-static">
        <h2 className="screen-title">New Gauntlet</h2>
        <Lives left={LIVES} />
      </header>
      <div className="g-head">
        <h1>Pick a starter</h1>
        <p>One plain 20-card deck. You will swap cards out as you win.</p>
      </div>
      <ul className="g-opts">
        {starters.map((s) => (
          <li key={s.id}>
            <PreviewButton card={firstMons(s.cards, cards, 1)[0]} onHover={setHover} className={`g-opt${s.id === picked ? ' is-picked' : ''}`} aria-pressed={s.id === picked} aria-controls="g-starter-list" onClick={() => setPicked(s.id)}>
              <span className="g-trio">{firstMons(s.cards, cards, 3).map((c) => <Face key={c.id} card={c} onHover={setHover} />)}</span>
              <span className="g-opt-name">{s.name}</span>
              <span className="g-opt-sub">{s.energy.join(' / ')} Energy</span>
              <span className="g-tick">{s.id === picked ? 'Picked' : 'Tap to see list'}</span>
            </PreviewButton>
          </li>
        ))}
      </ul>
      {chosen && <DeckList id="g-starter-list" title={`${chosen.name} list`} ids={chosen.cards} cards={cards} onHover={setHover} />}
      <div className="g-cta">
        <button onClick={onHome}>Home</button>
        <button className="btn-primary" disabled={!chosen} aria-label={chosen ? `Start run with ${chosen.name}` : undefined} onClick={() => chosen && onStart(chosen.id)}>{chosen ? 'Start run' : 'Pick a starter'}</button>
      </div>
      <CardPreview hover={hover} />
    </main>
  );
}
