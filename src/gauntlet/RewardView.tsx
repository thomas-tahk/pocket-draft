import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { CardPreview, type HoverState } from '../components/CardPreview';
import type { HoverPayload } from '../components/CardTile';
import { EnergyIcon } from '../battle/energy';
import { ZONE_TYPES } from '../game/energy';
import { rewardOffers, rewardSeed, type GauntletData, type Offer } from './offers';
import { zoneTag } from './offerTag';
import { Face, Lives, PreviewButton, type CardIndex } from './parts';
import { applySwap, chooseEnergy, skipReward, type GauntletRun } from './run';

type Hover = (p: HoverPayload | null) => void;
type Common = { run: GauntletRun; data: GauntletData; cards: CardIndex; onRun: (run: GauntletRun) => void };

// The cards of an offer, one face per different card with its copy count.
function OfferFaces({ offer, cards, onHover }: { offer: Offer; cards: CardIndex; onHover: Hover }) {
  const counts = new Map<string, number>();
  for (const id of offer.cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  return (
    <span className="g-pair">
      {[...counts].flatMap(([id, n]) => {
        const card = cards.get(id);
        return card ? [<span key={id} className="g-pair-card"><Face card={card} onHover={onHover} focusable /><span className="g-n">×{n}</span></span>] : [];
      })}
    </span>
  );
}

const nameOf = (offer: Offer, cards: CardIndex) => [...new Set(offer.cards)].map((id) => cards.get(id)?.name ?? id).join(' and ');
const opponentLabel = (data: GauntletData, id: string) => data.decks.opponents.find((o) => o.id === id)?.name ?? 'their deck';

// Moves focus to the screen's heading when it appears (the swap and Energy steps share one wrapper).
function useFocusHeading(): RefObject<HTMLHeadingElement> {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return ref;
}

type OffersProps = { run: GauntletRun; offers: Offer[]; opponent: string; cards: CardIndex; onTake: (o: Offer) => void; onSkip: () => void };

function Offers({ run, offers, opponent, cards, onTake, onSkip }: OffersProps) {
  const [hover, setHover] = useState<HoverState>(null);
  const title = useFocusHeading();
  const lost = run.results[run.results.length - 1]?.result === 'loss';
  return (
    <main className="g-screen g-flow g-reward">
      <header className="screen-header screen-header-static">
        <h2 className="screen-title">{lost ? 'Consolation pick' : 'Reward'}</h2>
        <Lives left={run.lives} />
      </header>
      <div className="g-head">
        <h1 ref={title} tabIndex={-1}>{lost ? 'Take a pair anyway' : 'Pick a reward'}</h1>
        <p>{lost ? 'You lost a life. Take one pair before you try again.' : 'Choose 1 of 3, then pick which cards leave. Your deck stays at 20.'}</p>
      </div>
      {offers.length === 0 && <p role="status" className="g-empty">No rewards are on offer. Skip to carry on.</p>}
      <ul className="g-offers">
        {offers.map((o, i) => {
          const tag = o.source === 'beaten' ? `from ${opponent}` : zoneTag(o, cards, run.energy);
          return (
            <li key={i} className="g-offer">
              <OfferFaces offer={o} cards={cards} onHover={setHover} />
              <div className="g-offer-text">
                {tag && <span className="g-offer-tag">{tag}</span>}
                <span className="g-offer-name">{nameOf(o, cards)}</span>
                <span className="g-offer-sub">{o.cards.length} cards join, {o.cards.length} leave your deck.</span>
              </div>
              <button className="btn-primary" aria-label={`Take ${nameOf(o, cards)}`} onClick={() => onTake(o)}>Take these {o.cards.length}</button>
            </li>
          );
        })}
      </ul>
      <div className="g-cta"><button onClick={onSkip}>Skip reward</button></div>
      <CardPreview hover={hover} />
    </main>
  );
}

// Your 20 as tiles; the tapped ones leave. Confirm needs exactly as many as the offer brings in.
function Swap({ run, offer, cards, data, onBack, onRun }: Common & { offer: Offer; onBack: () => void }) {
  const [hover, setHover] = useState<HoverState>(null);
  const [out, setOut] = useState<number[]>([]);
  const title = useFocusHeading();
  const deck = useMemo(() => Object.entries(run.deck).flatMap(([id, n]) => Array<string>(n).fill(id)).sort((a, b) => (cards.get(a)?.name ?? a).localeCompare(cards.get(b)?.name ?? b)), [run.deck, cards]);
  const need = offer.cards.length;
  const result = out.length === need ? applySwap(run, offer, out.map((i) => deck[i]), data) : null;
  const toggle = (i: number) => setOut((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : cur.length < need ? [...cur, i] : cur));
  return (
    <main className="g-screen g-flow g-swap">
      <header className="screen-header screen-header-static">
        <h2 className="screen-title">Swap</h2>
        <Lives left={run.lives} />
      </header>
      <div className="g-head g-coming">
        <OfferFaces offer={offer} cards={cards} onHover={setHover} />
        <div>
          <h1 ref={title} tabIndex={-1}>Pick {need} cards to cut</h1>
          <p>Coming in: <strong>{nameOf(offer, cards)}</strong>. Tap {need} cards to remove.</p>
        </div>
      </div>
      <p className="g-band" role="status"><span>Cards leaving</span><b>{out.length} of {need}</b></p>
      <ul className="g-deck" aria-label="Your deck">
        {deck.map((id, i) => {
          const card = cards.get(id);
          if (!card) return null;
          const gone = out.includes(i);
          return (
            <li key={i}>
              <PreviewButton card={card} onHover={setHover} className={`g-slot${gone ? ' is-out' : ''}`} aria-pressed={gone} aria-label={`${gone ? 'Keep' : 'Remove'} ${card.name}`} onClick={() => toggle(i)}>
                <Face card={card} onHover={setHover} />
                {gone && <span className="g-out">Out</span>}
              </PreviewButton>
            </li>
          );
        })}
      </ul>
      {result && !result.ok && <p role="alert" className="g-problem">{result.reason}.</p>}
      <div className="g-cta g-cta-stack">
        <button className="btn-primary" disabled={!result?.ok} onClick={() => result?.ok && onRun(result.run)}>Confirm swap</button>
        <div className="g-cta-row">
          <button onClick={onBack}>Back</button>
          <button onClick={() => onRun(skipReward(run, data))}>Skip reward</button>
        </div>
      </div>
      <CardPreview hover={hover} />
    </main>
  );
}

function Energy({ run, data, onRun }: Omit<Common, 'cards'>) {
  const title = useFocusHeading();
  return (
    <main className="g-screen g-flow g-energy">
      <header className="screen-header screen-header-static">
        <h2 className="screen-title">Leader beaten</h2>
        <Lives left={run.lives} />
      </header>
      <div className="g-head">
        <h1 ref={title} tabIndex={-1}>Add a second Energy type?</h1>
        <p className="g-have">
          Your Energy Zone makes
          {run.energy.map((t) => <span key={t} className="g-have-type"><EnergyIcon type={t} size={28} testId="g-have-icon" />{t}</span>)}
          {'. Add one more type, or keep it as it is.'}
        </p>
      </div>
      <ul className="g-types">
        {ZONE_TYPES.filter((t) => !run.energy.includes(t)).map((t) => (
          <li key={t}>
            <button className="g-type" aria-label={`Add ${t}`} onClick={() => onRun(chooseEnergy(run, t, data))}>
              <EnergyIcon type={t} size={48} testId="g-type-icon" />
              <span>{t}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="g-cta"><button onClick={() => onRun(chooseEnergy(run, null, data))}>Keep {run.energy.join(' / ')} only</button></div>
    </main>
  );
}

// The step after a fight: the Leader's Energy choice, or the reward (offers, then the swap).
export function RewardStep({ run, data, cards, onRun }: Common) {
  const [taken, setTaken] = useState<Offer | null>(null);
  const offers = useMemo(() => (run.phase === 'reward' ? rewardOffers(run, rewardSeed(run), data) : []), [run, data]);
  if (run.phase === 'energy') return <Energy run={run} data={data} onRun={onRun} />;
  if (taken) return <Swap run={run} data={data} cards={cards} offer={taken} onBack={() => setTaken(null)} onRun={onRun} />;
  const opponent = opponentLabel(data, run.results[run.results.length - 1]?.opponentId ?? '');
  return <Offers run={run} offers={offers} opponent={opponent} cards={cards} onTake={setTaken} onSkip={() => onRun(skipReward(run, data))} />;
}
