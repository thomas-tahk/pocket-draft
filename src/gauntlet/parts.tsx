import { useMemo, useRef, type ButtonHTMLAttributes } from 'react';
import type { Card } from '../types/card';
import { CardTile, useFocusPreview } from '../components/CardTile';
import type { HoverPayload } from '../components/CardTile';
import { LIVES, ROUTE_SHAPE, isBigStop, stopName } from './run';

const HOLD_MS = 350; // CardTile's long-press time
const HEART = 'M12 21C4 15 2 11 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 3-2 7-10 13z';

// The lives left, as hearts: filled gold = kept, outline = lost.
export function Lives({ left }: { left: number }) {
  return (
    <span className="g-lives" role="img" aria-label={`${left} of ${LIVES} lives left`}>
      {Array.from({ length: LIVES }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" aria-hidden="true" className={i < left ? '' : 'lost'}><path d={HEART} /></svg>
      ))}
    </span>
  );
}

export type StopState = 'beaten' | 'here' | 'locked' | 'lost';
const STOP_MARK: Record<Exclude<StopState, 'locked'>, string> = { beaten: '✓', here: '★', lost: '✕' };

// The route as a row of numbered stops. `said` is how each state is spoken to a screen reader.
export function RouteLine({ label, states, said }: { label: string; states: StopState[]; said: Partial<Record<StopState, string>> }) {
  return (
    <ol className="g-line" aria-label={label}>
      {states.map((state, i) => (
        <li key={i} className={`g-stop ${state}`}>
          <span className={`g-node${isBigStop(i) ? ' big' : ''}`} role="img" aria-label={`${stopName(i)}, ${said[state] ?? state}`}>
            {state === 'locked' ? (ROUTE_SHAPE[i] === 'champion' ? '♛' : i + 1) : STOP_MARK[state]}
          </span>
          {stopName(i)}
        </li>
      ))}
    </ol>
  );
}

export type CardIndex = Map<string, Card>;
export const indexCards = (cards: Card[]): CardIndex => new Map(cards.map((c) => [c.id, c]));

const subtitle = (c: Card) => (c.cardType === 'Trainer' ? (c.trainerKind ?? 'Trainer') : `${c.cardType} · ${c.stage}`);

// A card face the player can hold to zoom (data-zoom, plus CardTile's own long-press and hover preview).
// `focusable`: a face on its own is a keyboard stop that shows the preview; a face inside a button is not
// (the button is the stop, see PreviewButton).
export function Face({ card, onHover, focusable }: { card: Card; onHover: (p: HoverPayload | null) => void; focusable?: boolean }) {
  // A hold that opened the zoom ends in a click that would also pick the button this face sits in.
  const downAt = useRef(0);
  return (
    <span className="g-face" data-zoom={card.id} onPointerDownCapture={(e) => { if (e.pointerType !== 'mouse') downAt.current = Date.now(); }} onClick={(e) => { if (downAt.current && Date.now() - downAt.current >= HOLD_MS) e.stopPropagation(); downAt.current = 0; }}>
      <CardTile card={card} size="sm" onHover={onHover} focusable={focusable} />
    </span>
  );
}

// A button around card faces: keyboard focus on it previews `card`, as hovering a face does.
export function PreviewButton({ card, onHover, ...rest }: { card?: Card; onHover: (p: HoverPayload | null) => void } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return card ? <FocusedButton card={card} onHover={onHover} {...rest} /> : <button {...rest} />;
}

function FocusedButton({ card, onHover, ...rest }: { card: Card; onHover: (p: HoverPayload | null) => void } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const f = useFocusPreview(card, onHover);
  return <button {...rest} onFocus={f.onFocus} onBlur={f.onBlur} onKeyDown={f.onKeyDown} />;
}

// The Pokémon that best stands for a deck on its card: ex first, then the most HP.
export function showpiece(ids: string[], cards: CardIndex): Card | undefined {
  const score = (c: Card) => Number(c.isEx) * 1000 + (c.hp ?? 0);
  const mons = ids.map((id) => cards.get(id)).filter((c): c is Card => !!c && c.cardType !== 'Trainer');
  return mons.reduce<Card | undefined>((best, c) => (!best || score(c) > score(best) ? c : best), undefined);
}

// The first `n` different Pokémon of a deck, in list order.
export function firstMons(ids: string[], cards: CardIndex, n: number): Card[] {
  const seen = new Set<string>();
  const out: Card[] = [];
  for (const id of ids) {
    const c = cards.get(id);
    if (!c || c.cardType === 'Trainer' || seen.has(id)) continue;
    seen.add(id);
    out.push(c);
    if (out.length === n) break;
  }
  return out;
}

type ListProps = { id: string; title: string; ids: string[]; cards: CardIndex; onHover: (p: HoverPayload | null) => void };

// The full 20-card list: one row per different card with its count.
export function DeckList({ id, title, ids, cards, onHover }: ListProps) {
  const rows = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cid of ids) counts.set(cid, (counts.get(cid) ?? 0) + 1);
    return [...counts].flatMap(([cid, n]) => { const card = cards.get(cid); return card ? [{ card, n }] : []; });
  }, [ids, cards]);
  return (
    <section className="g-list panel" id={id} aria-labelledby={`${id}-h`}>
      <header>
        <h2 id={`${id}-h`}>{title}</h2>
        <span className="g-meta">{ids.length} cards</span>
      </header>
      <ul className="g-rows">
        {rows.map(({ card, n }) => (
          <li key={card.id}>
            <Face card={card} onHover={onHover} focusable />
            <span>{card.name}<small>{subtitle(card)}</small></span>
            <span className="g-n" aria-label={`${n} copies`}>×{n}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
