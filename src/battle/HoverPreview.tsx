import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CardView, GameView } from '../game/types';
import { zoomTargetAt } from './useZoom';

// Mouse only: resting the pointer on any card you can see (yours, either side's board, the Stadium, a Tool)
// shows it large: in the side slot on a wide window, else beside the card. The preview ignores the pointer, so it never takes a click, a drag or a lit choice's tap.
// Touch keeps press-and-hold (useZoom).

type Hover = { card: CardView; rect: DOMRect; anchor: Element };

const MAX_W = 300;
const MIN_W = 220; // below this a card's text is not readable
const GAP = 12;
const EDGE = 8;

// The topmost thing under the pointer, looking through a choice's dim layer so dimmed cards stay readable.
// The opponent's card on show is large already.
function topAt(x: number, y: number): Element | null {
  const top = document.elementsFromPoint(x, y).find((el) => !el.classList.contains('bt-dim'));
  return top && !top.closest('.bt-botcard') ? top : null;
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

// Looping effects (a card's sheen) never end and a finished one that keeps its end state (the turn banner) is over;
// only animations still running towards an end count as the board moving.
const stillMoving = (a: Animation) => a.playState !== 'finished' && a.effect?.getComputedTiming().endTime !== Infinity;

const sameRect = (a: DOMRect, b: DOMRect) => a.left === b.left && a.top === b.top && a.width === b.width;

// The card under the last mouse position, kept right as the game changes under a resting pointer.
export function useHover(view: GameView, suspended: boolean, readOnly = false): Hover | null {
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const pressed = useRef(false); // a card is being pressed or dragged: no look until the button comes up
  const [hover, setHover] = useState<Hover | null>(null);
  const refresh = useCallback(() => {
    const p = pointer.current;
    if (pressed.current) return;
    const hit = p ? zoomTargetAt(readOnly ? cardBoxAt(p.x, p.y) : topAt(p.x, p.y), view) : null;
    const next = hit && { ...hit, rect: hit.anchor.getBoundingClientRect() };
    setHover((prev) => (prev && next && prev.anchor === next.anchor && prev.card.id === next.card.id && sameRect(prev.rect, next.rect) ? prev : next));
  }, [view, readOnly]);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointer.current = { x: e.clientX, y: e.clientY };
      pressed.current = e.buttons !== 0;
      if (pressed.current) setHover(null); // a press is a tap or a drag, not a look
      else refresh();
    };
    const down = (e: PointerEvent) => { if (e.pointerType === 'mouse') pressed.current = true; setHover(null); };
    const up = () => { pressed.current = false; };
    const leave = () => { pointer.current = null; pressed.current = false; setHover(null); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', leave);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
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
      if (document.getAnimations().some(stillMoving) && performance.now() < stop) frame = requestAnimationFrame(settle);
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

// What the preview must never hide: the options a choice lights up, the choice's heading and answer buttons, End Turn and the replay controls.
function mustStayVisible(): Rect[] {
  const found = document.querySelectorAll('.bt-lit[data-pickable="true"], [data-testid="choice-prompt"], .bt-endturn, .rp-panel, .bt-prompt-button');
  return [...found].map((el) => el.getBoundingClientRect());
}

// A wide window keeps one slot in the side space for it (wide.css), so it never covers the field or jumps around.
function infoSlot(): Box | null {
  const slot = document.querySelector('.bt-info')?.getBoundingClientRect();
  if (!slot?.width) return null;
  const width = Math.min(slot.width, (slot.height * 5) / 7, MAX_W);
  return { left: slot.left + (slot.width - width) / 2, top: slot.top, width };
}

// Elsewhere, where the preview goes, best first: fully outside the board (beside it, clear of a docked log); beside the hovered
// card; above or below it; then the window's corners and edges. Spots that hide a must-stay-visible thing are out; of
// the rest the first that also leaves the hovered card showing wins, else the one that hides least of it. No spot, no preview.
function place(hover: Hover): Box | null {
  const { rect } = hover;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxW = Math.min(MAX_W, ((vh - 2 * EDGE) * 5) / 7);
  const board = hover.anchor.closest('.bt-board')?.getBoundingClientRect();
  const log = document.querySelector('.hx-panel')?.getBoundingClientRect();
  const rightLimit = log && board && log.left >= board.right ? log.left - EDGE : vw - EDGE;
  const fit = (room: number) => (room >= MIN_W ? Math.min(maxW, room) : 0);
  const middle = rect.top + rect.height / 2;
  // Which half of the board the card is in (a docked History moves the board off the window's centre).
  const nearLeft = rect.left + rect.width / 2 < (board ? (board.left + board.right) / 2 : vw / 2);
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
  const must = mustStayVisible();
  const allowed = candidates.filter((b) => must.every((o) => overlap(asRect(b), o) === 0));
  const lostOfCard = (b: Box) => overlap(asRect(b), rect);
  return allowed.find((b) => lostOfCard(b) === 0) ?? allowed.reduce<Box | null>((best, b) => (best && lostOfCard(best) <= lostOfCard(b) ? best : b), null);
}

// The card's readable text, shown until its picture has loaded and for good if it never does.
function TextFace({ card }: { card: CardView }) {
  const facts = [card.stage, card.hp ? `${card.hp} HP` : '', card.type].filter(Boolean).join(' · ');
  return (
    <div className="bt-hover-text" data-testid="hover-text">
      <div className="bt-hover-name">{card.name}</div>
      {facts && <div className="bt-hover-facts">{facts}</div>}
      {card.ability && <p><b>{card.ability.name}</b> {card.ability.effect}</p>}
      {(card.attacks ?? []).map((a, i) => <p key={i}><b>{a.name}</b> {a.damage > 0 ? a.damage : ''} {a.effect ?? a.printed ?? ''}</p>)}
    </div>
  );
}

function PreviewFace({ card }: { card: CardView }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => { if (ref.current?.complete && ref.current.naturalWidth > 0) setState('loaded'); }, []);
  return (
    <>
      {state !== 'loaded' && <TextFace card={card} />}
      {card.image && (
        <img ref={ref} src={card.image} alt={card.name} draggable={false} data-loaded={state === 'loaded'}
          onLoad={() => setState('loaded')} onError={() => setState('failed')} />
      )}
    </>
  );
}

export function HoverPreview({ hover }: { hover: Hover | null }) {
  if (!hover) return null;
  const { card } = hover;
  const box = infoSlot() ?? place(hover);
  if (!box) return null;
  return createPortal(
    <div key={card.id} className="bt-hover-preview" data-testid="hover-preview" style={box}>
      <PreviewFace key={card.image ?? card.id} card={card} />
    </div>,
    document.body,
  );
}
