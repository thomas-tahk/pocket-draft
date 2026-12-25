import { useEffect, useRef } from 'react';
import type { DeadCard } from '../draft/evolutionLines';
import type { Card } from '../types/card';
import { onEscape, useDialog, useEscapeAnywhere } from './useDialog';
import { nameList, type DeckNotice } from './useDeckChanges';

const DEAD_LIST_ID = 'dead-cards-title';

export const deadCount = (dead: DeadCard[]) => dead.reduce((n, d) => n + d.count, 0);
export const cardsCantBePlayed = (n: number) => `${n} ${n === 1 ? 'card' : 'cards'} can't be played`;

function showDeadList() {
  const title = document.getElementById(DEAD_LIST_ID);
  title?.scrollIntoView({ block: 'start', behavior: 'auto' });
  title?.focus({ preventScroll: true });
}

// Under the deck count: how many cards are stuck. Leads to the list of them.
export function DeadCount({ dead, onShow }: { dead: DeadCard[]; onShow: () => void }) {
  if (dead.length === 0) return null;
  return (
    <button type="button" className="btn-quiet dead-count" onClick={() => {
      onShow();
      requestAnimationFrame(showDeadList); // the list has to be open to scroll to
    }}>
      {cardsCantBePlayed(deadCount(dead))}
    </button>
  );
}

type RowProps = { full: boolean; onFix: (cards: Card[]) => void; onDrop: (dead: DeadCard) => void };

function DeadRow({ dead, full, onFix, onDrop }: RowProps & { dead: DeadCard }) {
  const { card, count, reason, fix } = dead;
  return (
    <li className="dead-row">
      <p>
        <strong>{card.name}{count > 1 ? ` ×${count}` : ''}</strong>: {reason}
        {!fix && <span className="dead-nofix">You don't have one to add.</span>}
      </p>
      {fix ? (
        <button type="button" onClick={() => onFix(fix)}>
          {full ? 'Swap in' : 'Add'} {nameList(fix.map((c) => c.name))}
        </button>
      ) : (
        <button type="button" onClick={() => onDrop(dead)}>Remove {card.name}{count > 1 ? ` ×${count}` : ''}</button>
      )}
    </li>
  );
}

export function DeadList({ dead, tooMany, ...rowProps }: RowProps & { dead: DeadCard[]; tooMany: boolean }) {
  if (dead.length === 0) return null;
  return (
    <section className="panel dead-list" aria-labelledby={DEAD_LIST_ID}>
      <h3 id={DEAD_LIST_ID} tabIndex={-1} className="section-title">Can't be played</h3>
      {tooMany && <p className="dead-too-many">Too many to fix at once. Fix them one at a time.</p>}
      <ul>
        {dead.map((d) => <DeadRow key={d.card.id} dead={d} {...rowProps} />)}
      </ul>
    </section>
  );
}

// Finalizing with stuck cards is allowed, after saying which they are.
export function FinalizeConfirm({ dead, onConfirm, onCancel }: { dead: DeadCard[]; onConfirm: () => void; onCancel: () => void }) {
  const ref = useDialog('finalize-open');
  useEscapeAnywhere(onCancel);
  const list = nameList(dead.map((d) => (d.count > 1 ? `${d.card.name} ×${d.count}` : d.card.name)));
  return (
    <div ref={ref} role="alertdialog" aria-label="Finalize deck" aria-describedby="finalize-msg" className="run-confirm" onKeyDown={onEscape(onCancel)}>
      <p id="finalize-msg">{cardsCantBePlayed(deadCount(dead))}: {list}.</p>
      <button type="button" className="run-btn run-btn-danger" onClick={onConfirm}>Finalize anyway</button>
      <button type="button" className="run-btn" data-autofocus onClick={onCancel}>Go back</button>
    </div>
  );
}

// What just changed, with its Undo. The words are announced by whoever made the change.
export function ChangeNotice({ notice, onUndo, onDismiss }: { notice: DeckNotice; onUndo: () => void; onDismiss: () => void }) {
  const undoRef = useRef<HTMLButtonElement>(null);
  // The button that made the change is often gone with it: don't leave focus nowhere.
  useEffect(() => {
    if (document.activeElement === document.body) undoRef.current?.focus({ preventScroll: true });
  }, [notice]);
  return (
    <div className="panel deck-notice" data-testid="deck-notice">
      <p>{notice.text}</p>
      <button ref={undoRef} type="button" onClick={onUndo}>Undo</button>
      <button type="button" className="btn-quiet" aria-label="Dismiss" onClick={onDismiss}>✕</button>
    </div>
  );
}
