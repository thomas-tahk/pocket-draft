import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CardView, GameView } from '../game/types';
import { zoomTargetAt } from './useZoom';

// Mouse only: resting the pointer on any card you can see (yours, either side's board, the Stadium, a Tool)
// shows it large beside the card. The preview ignores the pointer, so it never takes a click, a drag or a lit choice's tap.
// Touch keeps press-and-hold (useZoom).

type Hover = { card: CardView; rect: DOMRect; anchor: Element };

const MAX_W = 300;
const MIN_W = 220; // below this a card's text is not readable
const GAP = 12;
const EDGE = 8;

// The topmost thing under the pointer, looking through a choice's dim layer so dimmed cards stay readable.
function topAt(x: number, y: number): Element | null {
  return document.elementsFromPoint(x, y).find((el) => !el.classList.contains('bt-dim')) ?? null;
}

// A replay's zones take no pointer (they must not be clickable), so find the card by its place on screen instead.
function cardBoxAt(x: number, y: number): Element | null {
  const boxes = [...document.querySelectorAll('[data-zoom], [data-pick^="hand:"]')].filter((el) => {
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
  return boxes[boxes.length - 1] ?? null;
}

const sameRect = (a: DOMRect, b: DOMRect) => a.left === b.left && a.top === b.top && a.width === b.width;

// The card under the last mouse position, kept right as the game changes under a resting pointer.
export function useHover(view: GameView, suspended: boolean, readOnly = false): Hover | null {
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const refresh = useCallback(() => {
    const p = pointer.current;
    const hit = p && (readOnly || view.phase !== 'over') ? zoomTargetAt(readOnly ? cardBoxAt(p.x, p.y) : topAt(p.x, p.y), view) : null;
    const next = hit && { ...hit, rect: hit.anchor.getBoundingClientRect() };
    setHover((prev) => (prev && next && prev.anchor === next.anchor && prev.card.id === next.card.id && sameRect(prev.rect, next.rect) ? prev : next));
  }, [view, readOnly]);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointer.current = { x: e.clientX, y: e.clientY };
      if (e.buttons === 0) refresh();
      else setHover(null); // a press is a tap or a drag, not a look
    };
    const clear = () => setHover(null);
    const leave = () => { pointer.current = null; setHover(null); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', clear);
    window.addEventListener('blur', leave);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', clear);
      window.removeEventListener('blur', leave);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [refresh]);
  useEffect(() => { if (pointer.current) refresh(); }, [refresh]); // the game changed under a resting mouse
  return suspended ? null : hover;
}

type Box = { left: number; top: number; width: number };
const heightOf = (width: number) => (width * 7) / 5;
const fitTop = (centre: number, height: number, vh: number) => Math.min(Math.max(EDGE, centre - height / 2), vh - EDGE - height);

// Where the preview goes: first fully outside the board (beside it, clear of a docked log); else beside the
// hovered card; else above or below it; last resort a corner of the window, over whatever is there.
function place(hover: Hover): Box {
  const { rect } = hover;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxW = Math.min(MAX_W, ((vh - 2 * EDGE) * 5) / 7);
  const board = hover.anchor.closest('.bt-board')?.getBoundingClientRect();
  const log = document.querySelector('.hx-panel')?.getBoundingClientRect();
  const rightLimit = log && board && log.left >= board.right ? log.left - EDGE : vw - EDGE;
  const fit = (room: number) => (room >= MIN_W ? Math.min(maxW, room) : 0);
  const middle = rect.top + rect.height / 2;
  const sides: { w: number; left: (w: number) => number }[] = [];
  const outside = board && [
    { w: fit(board.left - GAP - EDGE), left: (w: number) => board.left - GAP - w },
    { w: fit(rightLimit - board.right - GAP), left: () => board.right + GAP },
  ];
  const beside = [
    { w: fit(rect.left - GAP - EDGE), left: (w: number) => rect.left - GAP - w },
    { w: fit(rightLimit - rect.right - GAP), left: () => rect.right + GAP },
  ];
  const nearLeft = rect.left + rect.width / 2 < vw / 2;
  for (const group of [outside ?? [], beside]) sides.push(...(nearLeft ? group : [...group].reverse()));
  const side = sides.find((c) => c.w > 0);
  if (side) return { left: side.left(side.w), top: fitTop(middle, heightOf(side.w), vh), width: side.w };
  const x = (w: number) => Math.min(Math.max(EDGE, rect.left + rect.width / 2 - w / 2), vw - EDGE - w);
  const below = vh - rect.bottom - GAP - EDGE;
  const above = rect.top - GAP - EDGE;
  const width = MIN_W;
  if (below >= heightOf(width)) return { left: x(width), top: rect.bottom + GAP, width };
  if (above >= heightOf(width)) return { left: x(width), top: rect.top - GAP - heightOf(width), width };
  return { left: vw - EDGE - width, top: EDGE, width };
}

export function HoverPreview({ hover }: { hover: Hover | null }) {
  if (!hover) return null;
  const { card } = hover;
  return createPortal(
    <div key={card.id} className="bt-hover-preview" data-testid="hover-preview" style={place(hover)}>
      {card.image ? <img src={card.image} alt={card.name} draggable={false} /> : <div className="bt-hover-name">{card.name}</div>}
    </div>,
    document.body,
  );
}
