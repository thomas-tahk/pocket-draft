import { useEffect, useRef } from 'react';
import type { Card } from '../types/card';
import { CardImage } from './CardImage';
import { useModal } from './useDialog';
import { nameList } from './useDeckChanges';

type Props = {
  card: Card;
  count: number; // copies of this printing
  named: number; // copies of this name
  cap: number;
  line: { label: string; count: number }[]; // the lower stages and how many the deck runs
  dead?: string;
  fix?: Card[] | null;
  message?: string; // what the last change did
  onAdd: () => void;
  onRemove: () => void;
  onFix: (cards: Card[]) => void;
  onClose: () => void;
};

// A button that just disabled itself drops focus: keep the keyboard in the dialog.
function useKeepFocus(count: number) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const active = document.activeElement;
    if (active === document.body || active?.matches(':disabled')) titleRef.current?.focus();
  }, [count]);
  return titleRef;
}

function Status({ line, dead }: Pick<Props, 'line' | 'dead'>) {
  if (line.length === 0) return null;
  return (
    <div className="deck-card-line">
      <p>Evolves from, in deck: {line.map((s) => `${s.label} ×${s.count}`).join(', ')}</p>
      {dead ? <span className="dead-flag">Can't play: {dead.charAt(0).toLowerCase() + dead.slice(1)}</span> : <p>Line works.</p>}
    </div>
  );
}

// One deck card, isolated and large, with its copies.
export function DeckCardDialog({ card, count, named, cap, line, dead, fix, message, onAdd, onRemove, onFix, onClose }: Props) {
  const ref = useModal();
  const titleRef = useKeepFocus(count);
  return (
    <dialog ref={ref} className="swap-dialog deck-card-dialog" aria-labelledby="deck-card-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 id="deck-card-title" ref={titleRef} tabIndex={-1} autoFocus>{card.name}</h2>
      <CardImage key={card.id} card={card} prefer="full" alt={card.name} className="card-img deck-card-face" eager />
      <div className="deck-card-steps">
        <button type="button" className="btn-step" aria-label={`Take one ${card.name} out`} disabled={count === 0} onClick={onRemove}>−</button>
        <strong role="status">{count} in deck</strong>
        <button type="button" className="btn-step" aria-label={`Put one more ${card.name} in`} disabled={named >= cap} onClick={onAdd}>+</button>
      </div>
      <p className="deck-card-cap">Max {cap}</p>
      <Status line={line} dead={dead} />
      {dead && fix && <button type="button" onClick={() => onFix(fix)}>Add {nameList(fix.map((c) => c.name))}</button>}
      {message && <p className="deck-card-message">{message}</p>}
      <button type="button" className="btn-primary" onClick={onClose}>Done</button>
    </dialog>
  );
}
