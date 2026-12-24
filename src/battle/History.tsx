import { useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ActionView, CardView } from '../game/types';
import { EnergyText } from './energy';
import { LANDSCAPE } from './wideWindow';
import { humanizeLine } from './humanize';
import { useZoom } from './useZoom';
import './history.css';

// History (spec F15): a small Poké Ball notebook icon on the board opens a
// scrollable list of the moves so far, newest first. There is no text log on
// the board itself on a phone, where the list is a sheet over the board; on a
// desktop it docks beside the board and shows more at once. Same entries in both.
// Actions arrive already stripped of hidden picks; render what is sent.

// Placeholder wording (owner's to change, see docs/questions/M1.md).
export const KIND_LABEL: Record<string, string> = {
  setup: 'Placed', setup_return: 'Took back', setup_move: 'Moved', ready: 'Ready', play_basic: 'Played to Bench', attach_energy: 'Attached energy',
  evolve: 'Evolved', retreat: 'Retreated', retreat_pay: 'Paid retreat', attack: 'Attacked',
  end_turn: 'Ended turn', promote: 'New Active', concede: 'Conceded',
  play_trainer: 'Played', ability: 'Used ability', choose: 'Chose', discard_fossil: 'Discarded fossil', use_stadium: 'Used Stadium',
};

function Entry({ action, index }: { action: ActionView; index: number }) {
  const who = action.player === 0 ? 'You' : 'Opponent';
  return (
    <li className="hx-entry" data-history-card={action.card ? index : undefined} data-testid="history-entry" data-kind={action.kind} data-player={action.player}>
      {action.card?.image && <img className="hx-thumb" src={action.card.image} alt="" />}
      <div>
        <div className="hx-head">
          <span className={`hx-who hx-p${action.player}`}>{who}</span> {KIND_LABEL[action.kind] ?? action.kind}
          {action.card && <> · <b>{action.card.name}</b></>}
        </div>
        {action.result.map((line, i) => <div key={i} className="hx-line"><EnergyText text={humanizeLine(line)} /></div>)}
      </div>
    </li>
  );
}

// Press and hold an entry to see its card large, like a card on the board.
function useEntryZoom(actions: ActionView[]) {
  const { zoom, startPress } = useZoom();
  const onPointerDown = (e: PointerEvent) => {
    const at = (e.target as Element).closest('[data-history-card]')?.getAttribute('data-history-card');
    const card = at == null ? null : actions[Number(at)]?.card;
    startPress(card ? { card, x: e.clientX, y: e.clientY } : null);
  };
  return { zoom, onPointerDown };
}

function EntryZoom({ card }: { card: CardView | null }) {
  if (!card) return null;
  return createPortal(
    <div className="hx-zoom" data-testid="card-zoom">{card.image ? <img src={card.image} alt={card.name} /> : <span>{card.name}</span>}</div>,
    document.body,
  );
}

function Panel({ actions, replay, onClose }: { actions: ActionView[]; replay: boolean; onClose: () => void }) {
  const { zoom, onPointerDown } = useEntryZoom(actions);
  return (
    <section className="hx-panel" data-testid="history-panel" data-replay={replay || undefined} aria-label="History">
      <header className="hx-bar">
        History
        <button className="hx-close" data-testid="history-close" onClick={onClose} aria-label="Close history">×</button>
      </header>
      <ol className="hx-list" data-testid="history-list" onPointerDown={onPointerDown}>
        {actions.length === 0 && <li className="hx-empty">No moves yet.</li>}
        {[...actions].reverse().map((a, i) => <Entry key={actions.length - i} action={a} index={actions.length - 1 - i} />)}
      </ol>
      <EntryZoom card={zoom} />
    </section>
  );
}

// On a desktop the log has the room beside the board, so it starts open there (Playmat v2 board);
// on a phone it is a sheet over the board, so it starts closed. Closing it is remembered for the
// battle (sessionStorage), so a remount does not open it again.
const closedKey = (battle: string) => `pd-log-closed:${battle}`;

export function useLogOpen(battle: string): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(() => !sessionStorage.getItem(closedKey(battle)) && window.matchMedia(LANDSCAPE).matches);
  const set = (next: boolean) => {
    setOpen(next);
    if (next) sessionStorage.removeItem(closedKey(battle));
    else sessionStorage.setItem(closedKey(battle), '1');
  };
  return [open, set];
}

type Props = { actions: ActionView[]; open: boolean; onToggle: (open: boolean) => void; replay: boolean };

// `open` is what the player chose; the Board decides whether the panel may show (it is hidden once a battle ends).
export function History({ actions, open, onToggle, replay }: Props) {
  return (
    <>
      <button className="hx-icon" data-testid="history-button" aria-label="History" title="History: every move this battle" aria-expanded={open} onClick={() => onToggle(!open)}>
        <span className="hx-ball" />
      </button>
      {open && createPortal(<Panel actions={actions} replay={replay} onClose={() => onToggle(false)} />, document.body)}
    </>
  );
}
