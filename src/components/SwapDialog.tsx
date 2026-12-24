import { useLayoutEffect, useRef, useState } from 'react';
import type { SwapMark } from '../draft/evolutionLines';
import type { Card } from '../types/card';
import { CardPreview, type HoverState } from './CardPreview';
import { CardTile } from './CardTile';
import { nameList } from './useDeckChanges';

type Props = {
  copies: Card[]; // the deck, one entry per copy
  adds: Card[];
  marks: ReadonlyMap<string, SwapMark>; // by card id
  needOut: number;
  onConfirm: (removedIds: string[]) => void;
  onCancel: () => void;
};

// A native modal dialog: focus stays inside, Escape cancels, focus goes back on close.
function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  // Layout effect: close() only hands focus back while the dialog is still on the page.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return ref;
}

// The last `limit` taps stay chosen, so changing your mind is one tap.
function useChosen(limit: number) {
  const [chosen, setChosen] = useState<number[]>([]);
  const toggle = (i: number) =>
    setChosen((now) => (now.includes(i) ? now.filter((x) => x !== i) : [...now, i].slice(-limit)));
  return { chosen, toggle };
}

const MARK_TEXT: Record<SwapMark, string> = { cant: "Can't play", fixing: 'Being fixed' };

function copyLabel(copies: Card[], i: number, mark?: SwapMark) {
  const card = copies[i];
  const same = copies.filter((c) => c.id === card.id).length;
  const nth = copies.slice(0, i + 1).filter((c) => c.id === card.id).length;
  const which = same > 1 ? `, copy ${nth}` : '';
  const note = mark ? ` (${MARK_TEXT[mark].toLowerCase()})` : '';
  return `Take out ${card.name}${which}${note}`;
}

type ChoicesProps = Pick<Props, 'copies' | 'marks'> & {
  chosen: number[];
  onToggle: (i: number) => void;
  onHover: (hover: HoverState) => void;
};

function SwapChoices({ copies, marks, chosen, onToggle, onHover }: ChoicesProps) {
  return (
    <div className="swap-grid">
      {copies.map((card, i) => {
        const mark = marks.get(card.id);
        return (
          <div key={`${card.id}-${i}`} className={chosen.includes(i) ? 'swap-cell is-out' : 'swap-cell'}>
            <CardTile card={card} size="sm" label={copyLabel(copies, i, mark)} pressed={chosen.includes(i)} onPick={() => onToggle(i)} onHover={onHover} />
            {mark && <span className="dead-flag" aria-hidden="true">{MARK_TEXT[mark]}</span>}
          </div>
        );
      })}
    </div>
  );
}

// The deck is full: the player picks what leaves. Nothing is picked for them.
export function SwapDialog({ copies, adds, marks, needOut, onConfirm, onCancel }: Props) {
  const ref = useModal();
  const { chosen, toggle } = useChosen(needOut);
  const [hover, setHover] = useState<HoverState>(null);
  return (
    <dialog ref={ref} className="swap-dialog" aria-labelledby="swap-title" aria-describedby="swap-text" onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      <div className="swap-head">
        <h2 id="swap-title" tabIndex={-1} autoFocus>Deck is full</h2>
        <p id="swap-text">
          Adding {nameList(adds.map((c) => c.name))}. Choose {needOut} {needOut === 1 ? 'card' : 'cards'} to take out.
        </p>
      </div>
      <SwapChoices copies={copies} marks={marks} chosen={chosen} onToggle={toggle} onHover={setHover} />
      <div className="swap-actions">
        <span aria-hidden="true">{chosen.length} / {needOut}</span>
        <button type="button" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn-primary" disabled={chosen.length !== needOut} onClick={() => onConfirm(chosen.map((i) => copies[i].id))}>
          Swap
        </button>
      </div>
      <CardPreview hover={hover} />
    </dialog>
  );
}
