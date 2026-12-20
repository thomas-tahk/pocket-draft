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
  // Something drawn over the board (replay controls, the log, a button) owns this spot: show nothing under it.
  if (document.elementsFromPoint(x, y)[0]?.closest('.rp-panel, .hx-panel, button')) return null;
  const boxes = [...document.querySelectorAll('[data-zoom], [data-pick^="hand:"]')].filter((el) => {
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
  return boxes[boxes.length - 1] ?? null;
}

// Looping effects (a card's sheen) never end; only animations that will finish count as the board still moving.
const isFinite = (a: Animation) => a.effect?.getComputedTiming().endTime !== Infinity;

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
  // The game changed under a resting mouse. Cards slide into place, so look again each frame until the board's
  // animations have finished (a single look would catch them at the start of the slide).
  useEffect(() => {
    if (!pointer.current) return;
    refresh();
    const stop = performance.now() + 6000;
    let frame = 0;
    const settle = () => {
      refresh();
      if (document.getAnimations().some(isFinite) && performance.now() < stop) frame = requestAnimationFrame(settle);
    };
    frame = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(frame);
  }, [refresh]);
  return suspended ? null : hover;
}

type Box = { left: number; top: number; width: number };
type Rect = { left: number; top: number; right: number; bottom: number };
const heightOf = (width: number) => (width * 7) / 5;
const fitTop = (centre: number, height: number, vh: number) => Math.min(Math.max(EDGE, centre - height / 2), vh - EDGE - height);
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const asRect = (b: Box): Rect => ({ left: b.left, top: b.top, right: b.left + b.width, bottom: b.top + heightOf(b.width) });

// What the preview must leave visible: the hovered card, the options a choice lights up, the choice's heading and End Turn.
function obstacles(hover: Hover): Rect[] {
  const found = document.querySelectorAll('.bt-lit[data-pickable="true"], [data-testid="choice-prompt"], .bt-endturn');
  return [hover.rect, ...[...found].map((el) => el.getBoundingClientRect())];
}

// Where the preview goes, best first: fully outside the board (beside it, clear of a docked log); beside the hovered
// card; above or below it; then the window's top and bottom edges. The first spot that hides none of the obstacles
// wins; if every spot hides something, the one that hides least.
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
  const nearLeft = rect.left + rect.width / 2 < vw / 2;
  const side = (w: number, left: number): Box[] => (w > 0 ? [{ left, top: fitTop(middle, heightOf(w), vh), width: w }] : []);
  const outsideL = board ? side(fit(board.left - GAP - EDGE), board.left - GAP - Math.min(maxW, Math.max(0, board.left - GAP - EDGE))) : [];
  const outsideR = board ? side(fit(rightLimit - board.right - GAP), board.right + GAP) : [];
  const besideL = side(fit(rect.left - GAP - EDGE), rect.left - GAP - Math.min(maxW, Math.max(0, rect.left - GAP - EDGE)));
  const besideR = side(fit(rightLimit - rect.right - GAP), rect.right + GAP);
  const pair = (l: Box[], r: Box[]) => (nearLeft ? [...l, ...r] : [...r, ...l]);
  const cx = (w: number) => Math.min(Math.max(EDGE, rect.left + rect.width / 2 - w / 2), vw - EDGE - w);
  const w = MIN_W;
  const h = heightOf(w);
  const candidates: Box[] = [
    ...pair(outsideL, outsideR),
    ...pair(besideL, besideR),
    { left: cx(w), top: rect.bottom + GAP, width: w },
    { left: cx(w), top: rect.top - GAP - h, width: w },
    { left: cx(w), top: EDGE, width: w },
    { left: cx(w), top: vh - EDGE - h, width: w },
    { left: EDGE, top: EDGE, width: w },
    { left: vw - EDGE - w, top: EDGE, width: w },
    { left: EDGE, top: vh - EDGE - h, width: w },
    { left: vw - EDGE - w, top: vh - EDGE - h, width: w },
  ].filter((b) => b.top >= EDGE - 1 && b.top + heightOf(b.width) <= vh - EDGE + 1 && b.left >= EDGE - 1 && b.left + b.width <= vw - EDGE + 1);
  const blocked = obstacles(hover);
  // The hovered card matters less than the choice being made: hiding a lit option or the prompt costs four times as much.
  const hidden = (b: Box) => blocked.reduce((sum, o, i) => sum + overlap(asRect(b), o) * (i === 0 ? 1 : 4), 0);
  const scored = candidates.map((b) => ({ b, lost: hidden(b) }));
  return (scored.find((c) => c.lost === 0) ?? scored.reduce((best, c) => (c.lost < best.lost ? c : best), scored[0] ?? { b: { left: vw - EDGE - w, top: EDGE, width: w }, lost: 0 })).b;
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
