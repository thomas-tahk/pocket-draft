import { useEffect, useRef, useState } from 'react';
import type { Card } from '../types/card';
import { CardImage } from './CardImage';
import { useModal } from './useDialog';
import { nameList, type DeckNotice } from './useDeckChanges';

type Props = {
  card: Card;
  count: number; // copies of this printing
  cap: number; // most of this printing
  full: boolean; // no copy or room for another
  line: string[]; // "2 Squirtle": what the deck runs of the lower stages
  dead?: string;
  fix?: Card[] | null;
  notice: DeckNotice | null; // what the last change did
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
  if (dead) return <span className="dead-flag">Can't play: {dead.charAt(0).toLowerCase() + dead.slice(1)}</span>;
  if (line.length === 0) return null;
  return <p className="deck-card-line">Ready: {line.join(', ')}.</p>;
}

// One deck card, isolated and large, with its copies.
export function DeckCardDialog({ card, count, cap, full, line, dead, fix, notice, onAdd, onRemove, onFix, onClose }: Props) {
  const ref = useModal();
  const titleRef = useKeepFocus(count);
  const [atOpen] = useState(notice); // an older change is not news here
  return (
    <dialog ref={ref} className="swap-dialog deck-card-dialog" aria-labelledby="deck-card-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 id="deck-card-title" ref={titleRef} tabIndex={-1} autoFocus>{card.name}</h2>
      <CardImage key={card.id} card={card} prefer="full" alt={card.name} className="card-img deck-card-face" eager />
      <div className="deck-card-steps">
        <button type="button" className="btn-step" aria-label={`Take one ${card.name} out`} disabled={count === 0} onClick={onRemove}>−</button>
        <strong role="status">{count} in deck</strong>
        <button type="button" className="btn-step" aria-label={`Put one more ${card.name} in`} disabled={full} onClick={onAdd}>+</button>
      </div>
      {cap > 0 && <p className="deck-card-cap">Max {cap}</p>}
      <Status line={count > 0 ? line : []} dead={dead} />
      {dead && fix && <button type="button" onClick={() => onFix(fix)}>Add {nameList(fix.map((c) => c.name))}</button>}
      {notice && notice !== atOpen && <p className="deck-card-message">{notice.text}</p>}
      <button type="button" className="btn-primary" onClick={onClose}>Done</button>
    </dialog>
  );
}
