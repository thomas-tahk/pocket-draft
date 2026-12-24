import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { Card } from '../types/card';
import { CardImage } from './CardImage';
import { cardFacts } from '../data/rarity';

// A mouse hover follows the cursor; a touch long-press (zoom) shows the card large and centred.
// `rect` is the hovered or focused tile's box: the preview sits beside it.
export type TileRect = { left: number; right: number; top: number; bottom: number };
export type HoverPayload =
  | { card: Card; position: { x: number; y: number }; rect?: TileRect }
  | { card: Card; zoom: true };

// Same hold and drag thresholds as the battle screen's long-press zoom (src/battle/useZoom.ts).
const HOLD_MS = 350;
const DRAG_START_PX = 8;
// Some touch browsers send a stray mouse pointer right after a tap (e.g. over the card that
// replaced the tapped one); mouse hover is ignored for this long after any touch.
const TOUCH_QUIET_MS = 1000;
// The click that follows a zoomed press arrives right after the release; swallow it for this long.
const CLICK_WINDOW_MS = 300;
let lastTouchAt = -Infinity;
// Whether the last input was the keyboard: focus that arrives from a key press (even one moved by the
// app after a pick) shows the card preview; focus from a mouse or touch press does not.
let keyboardMode = false;
// The element whose focus put a keyboard preview up. While focus is still inside it, pointer events are ignored:
// a resting mouse pointer gets a synthetic leave/enter when focus scrolls the page, and that must not replace or
// hide the preview. When focus drops (a disabled button, the body) ownership ends by itself.
let focusPreviewEl: HTMLElement | null = null;
const keyboardOwnsPreview = () => keyboardMode && !!focusPreviewEl?.contains(document.activeElement);
let lastMouse = { x: -1, y: -1 };
let restedAt = { x: -1, y: -1 };
// After a pick the next pack appears under a resting pointer: no tile enlarges until the mouse really moves.
let hoverBlockedAt: { x: number; y: number } | null = null;
// Counts key presses: a hover that was timing when a key went down (Tab) must not enlarge its card afterwards.
let keyEpoch = 0;
const ENLARGE_DELAY_MS = 150;
const ENLARGE_SCALE = 1.45;
const MIN_SCALE = 1.15;
const WIN_EDGE = 8;
// A fresh screen (the first pack) starts with no tile enlarged under a mouse that has not moved since.
export const blockHoverUntilMouseMoves = () => (hoverBlockedAt = { ...lastMouse });
if (typeof document !== 'undefined') {
  // A mouse that really moves takes the preview back from the keyboard. "Really" is measured from where the pointer
  // rested when the keyboard took over, so slow 1px moves add up; a synthetic move (same spot, e.g. after a scroll or
  // a new pack under a resting pointer) stays inside the threshold, and that is the case the ownership above guards.
  document.addEventListener(
    'keydown',
    () => {
      keyEpoch++;
      if (!keyboardMode) restedAt = lastMouse;
      keyboardMode = true;
    },
    true,
  );
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      lastMouse = { x: e.clientX, y: e.clientY };
      if (hoverBlockedAt && Math.hypot(e.clientX - hoverBlockedAt.x, e.clientY - hoverBlockedAt.y) >= 3) hoverBlockedAt = null;
      if (keyboardMode && Math.hypot(e.clientX - restedAt.x, e.clientY - restedAt.y) >= 3) {
        keyboardMode = false;
        focusPreviewEl = null;
      }
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    () => {
      keyboardMode = false;
      focusPreviewEl = null;
    },
    true,
  );
}

type Props = {
  card: Card;
  onPick?: () => void;
  onHover?: (payload: HoverPayload | null) => void;
  size?: 'lg' | 'sm';
  // The accessible name of a pickable tile when the plain card facts are not enough
  // (e.g. a tile that removes the card from the deck). Defaults to name + rarity.
  label?: string;
  // Set on a tile that toggles (choosing what comes out of the deck).
  pressed?: boolean;
  // A tile with no button of its own is a focus stop (so the keyboard can reach its preview);
  // only where no other control of the card is on screen.
  focusable?: boolean;
  // Load now, not when scrolled near: for the offers, which are the screen.
  eager?: boolean;
  // The draft offers: hover (after a short delay) or keyboard focus grows the tile in place, so a click picks it.
  // Which tile is grown is the parent's one value (`grown`); the tile asks for it through `onGrow`.
  enlarge?: boolean;
  grown?: boolean;
  onGrow?: (on: boolean) => void;
  // The vertical room a grown tile may use (viewport coordinates), e.g. below the heading and above the footer.
  bounds?: () => { top: number; bottom: number };
};

type Lift = { dx: number; dy: number; scale: number };

// How a tile is scaled about its centre and moved so that it stays inside the window and the given vertical room.
function liftFor(r: DOMRect, room: { top: number; bottom: number }): Lift {
  const scale = Math.max(MIN_SCALE, Math.min(ENLARGE_SCALE, (room.bottom - room.top) / r.height));
  const w = r.width * scale;
  const h = r.height * scale;
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const fit = (lo: number, size: number, min: number, max: number) => Math.min(Math.max(lo, min), Math.max(min, max - size));
  const x = fit(cx - w / 2, w, WIN_EDGE, window.innerWidth - WIN_EDGE);
  const y = fit(cy - h / 2, h, room.top, room.bottom);
  return { dx: x - (cx - w / 2), dy: y - (cy - h / 2), scale };
}

// The preview a keyboard user gets when a card's own control takes focus (as a mouse hover gives it).
// Escape hides it until focus moves to another card. Used by tiles and by FocusPreview cells.
export function useFocusPreview(card: Card, onHover?: (p: HoverPayload | null) => void) {
  const shown = useRef(false);
  const ownEl = useRef<HTMLElement | null>(null);
  const dismissed = useRef(false);
  const hoverRef = useRef(onHover);
  hoverRef.current = onHover;
  const hide = () => {
    if (shown.current) {
      shown.current = false;
      if (focusPreviewEl === ownEl.current) focusPreviewEl = null;
      hoverRef.current?.(null);
    }
  };
  useEffect(() => hide, []); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    shown,
    hide,
    onFocus: (e: FocusEvent<HTMLElement>) => {
      if (!keyboardMode || dismissed.current || !hoverRef.current) return;
      const r = e.currentTarget.getBoundingClientRect();
      ownEl.current = focusPreviewEl = e.currentTarget;
      shown.current = true;
      hoverRef.current({ card, position: { x: r.right - r.width / 3, y: r.top + r.height / 3 }, rect: r });
    },
    onBlur: (e: FocusEvent<HTMLElement>) => {
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      dismissed.current = false;
      hide();
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Escape' && shown.current) {
        e.stopPropagation();
        dismissed.current = true;
        blockHoverUntilMouseMoves(); // a resting pointer must not bring a hover preview straight back
        hide();
      }
    },
  };
}

// A card's cell with its own buttons (shop and deckbuild +/-): focus anywhere inside previews the card.
export function FocusPreview({ card, onHover, className, children }: { card: Card; onHover: (p: HoverPayload | null) => void; className?: string; children: ReactNode }) {
  const f = useFocusPreview(card, onHover);
  return (
    <div className={className} onFocus={f.onFocus} onBlur={f.onBlur} onKeyDown={f.onKeyDown}>
      {children}
    </div>
  );
}

export function CardTile({ card, onPick, onHover, size = 'lg', label, pressed, focusable, eager, enlarge, grown, onGrow, bounds }: Props) {
  const Tag = onPick ? 'button' : 'div';
  const holdTimer = useRef<number | undefined>(undefined);
  const clickTimer = useRef<number | undefined>(undefined);
  const pressStart = useRef({ x: 0, y: 0 });
  // The press opened the zoom: its release must not pick the card, even after a drag.
  const swallowClick = useRef(false);
  // This tile currently owns the parent's hover/zoom state.
  const showing = useRef(false);
  const hoverRef = useRef(onHover);
  hoverRef.current = onHover;
  const enlargeRef = useRef(enlarge);
  enlargeRef.current = enlarge;
  const onGrowRef = useRef(onGrow);
  onGrowRef.current = onGrow;
  const tileRef = useRef<HTMLElement | null>(null);
  const armTimer = useRef<number | undefined>(undefined);
  const [lift, setLift] = useState<Lift | null>(null);
  const grow = () => onGrow?.(true);
  const shrink = () => onGrow?.(false);
  // Measured before the tile is scaled (this runs as `grown` turns on), so the box is the tile's own.
  useLayoutEffect(() => {
    const el = tileRef.current;
    if (!grown || !el) return setLift(null);
    const room = bounds?.() ?? { top: WIN_EDGE, bottom: window.innerHeight - WIN_EDGE };
    setLift(liftFor(el.getBoundingClientRect(), room));
  }, [grown]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = (payload: HoverPayload | null) => {
    showing.current = payload !== null;
    hoverRef.current?.(payload);
  };

  // Unmounting (e.g. the pack changed after a pick) must not leave a preview or timer behind.
  useEffect(
    () => () => {
      window.clearTimeout(holdTimer.current);
      window.clearTimeout(clickTimer.current);
      window.clearTimeout(armTimer.current);
      if (showing.current) hoverRef.current?.(null);
      if (enlargeRef.current) onGrowRef.current?.(false);
    },
    [],
  );

  // Hover zoom is for a mouse; a tap on touch must not open it.
  const trackHover = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || Date.now() - lastTouchAt < TOUCH_QUIET_MS || keyboardOwnsPreview()) return;
    if (hoverBlockedAt) return;
    if (enlarge) {
      if (grown) return;
      window.clearTimeout(armTimer.current);
      const epoch = keyEpoch;
      armTimer.current = window.setTimeout(() => epoch === keyEpoch && grow(), ENLARGE_DELAY_MS);
      return;
    }
    show({ card, position: { x: e.clientX, y: e.clientY }, rect: e.currentTarget.getBoundingClientRect() });
  };

  const endPress = (e?: PointerEvent) => {
    // Only a finger starts the quiet period: a mouse click must not block the hover over the next pack (#164).
    if (e?.pointerType !== 'mouse') lastTouchAt = Date.now();
    window.clearTimeout(holdTimer.current);
    if (showing.current) show(null);
    // A release is followed by a click; after the window, a later click is a fresh one.
    window.clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(() => (swallowClick.current = false), CLICK_WINDOW_MS);
  };

  // A cancelled press (scroll, system gesture) is never followed by a click.
  const cancelPress = () => {
    endPress();
    swallowClick.current = false;
  };

  const startPress = (e: PointerEvent) => {
    window.clearTimeout(clickTimer.current);
    swallowClick.current = false;
    if (e.pointerType === 'mouse') return;
    lastTouchAt = Date.now();
    pressStart.current = { x: e.clientX, y: e.clientY };
    holdTimer.current = window.setTimeout(() => {
      swallowClick.current = true;
      show({ card, zoom: true });
    }, HOLD_MS);
  };

  const movePress = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return trackHover(e);
    const { x, y } = pressStart.current;
    if (Math.hypot(e.clientX - x, e.clientY - y) <= DRAG_START_PX) return;
    window.clearTimeout(holdTimer.current);
    if (showing.current) show(null);
  };

  // The tile's own preview state is shared with the hover's (`showing`), so a focus preview is cleaned up with it.
  const focus = useFocusPreview(card, (p) => {
    if (enlarge) return p ? grow() : shrink();
    return p ? show(p) : showing.current && show(null);
  });
  const facts = cardFacts(card);
  const handlers = onHover
    ? {
        onFocus: focus.onFocus,
        onBlur: focus.onBlur,
        onKeyDown: focus.onKeyDown,
        onPointerEnter: trackHover,
        onPointerMove: movePress,
        onPointerLeave: (e: PointerEvent) => {
          if (e.pointerType !== 'mouse') return endPress(e);
          window.clearTimeout(armTimer.current);
          if (enlarge) return keyboardOwnsPreview() ? undefined : shrink();
          if (!keyboardOwnsPreview()) show(null);
        },
        onPointerDown: startPress,
        onPointerUp: (e: PointerEvent) => endPress(e),
        onPointerCancel: cancelPress,
        onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
      }
    : {};

  const click = () => {
    if (swallowClick.current) {
      swallowClick.current = false;
      return;
    }
    if (enlarge) {
      window.clearTimeout(armTimer.current);
      hoverBlockedAt = { ...lastMouse };
    }
    onPick?.();
  };

  return (
    <Tag
      ref={tileRef as never}
      className={`tile-${size}`}
      data-type={card.cardType}
      data-grown={lift ? 'true' : undefined}
      data-ex={card.isEx || card.isMegaEx ? 'true' : undefined}
      onClick={click}
      {...handlers}
      aria-label={onPick ? (label ?? facts) : facts}
      role={onPick ? undefined : 'group'}
      aria-pressed={pressed}
      tabIndex={!onPick && focusable ? 0 : undefined}
      title={`${card.name} · ${card.draftRarity}${card.isMegaEx ? ' Mega-EX' : card.isEx ? ' EX' : ''} · ${card.id}`}
      style={{
        all: 'unset',
        cursor: onPick ? 'pointer' : 'default',
        display: 'block',
        width: 'var(--tile-w)',
        textAlign: 'center',
        userSelect: 'none',
        WebkitTouchCallout: 'none',
        ...(lift && { position: 'relative', zIndex: 40, transform: `translate(${lift.dx}px, ${lift.dy}px) scale(${lift.scale})`, transition: 'transform 120ms ease-out' }),
      }}
    >
      <CardImage key={card.id} card={card} prefer="thumb" alt={onPick ? card.name : ''} className="card-img" eager={eager} />
      {/* A grown tile is drawn larger than its thumbnail: the full-size image goes over it. */}
      {lift && <CardImage key={`${card.id}-full`} card={card} prefer="full" alt="" className="card-img card-img-hot" eager />}
      {size === 'lg' && (
        <div className="card-cap" aria-hidden="true">
          <span className="card-cap-name">{card.name}</span> <span className="card-cap-tag">{card.draftRarity}{exTag(card)}</span>
        </div>
      )}
    </Tag>
  );
}

// The name of an ex card already ends in "ex" ("Mewtwo ex", "Mega Venusaur ex"): no second tag.
function exTag(card: Card): string {
  if (/\bex$/i.test(card.name)) return '';
  return card.isMegaEx ? ' M-EX' : card.isEx ? ' ex' : '';
}
