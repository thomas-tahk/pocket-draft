import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CardView, GameView } from '../game/types';
import { zoomTargetAt } from './useZoom';

// Mouse only: resting the pointer on any card you can see (yours, either side's board, the Stadium, a Tool)
// shows it large beside the card. The preview ignores the pointer, so it never takes a click, a drag or a lit choice's tap.
// Touch keeps press-and-hold (useZoom).

type Hover = { card: CardView; rect: DOMRect; anchor: Element };

const MAX_W = 300;
const GAP = 12;
const EDGE = 8;

// The topmost thing under the pointer, looking through a choice's dim layer so dimmed cards stay readable.
function topAt(x: number, y: number): Element | null {
  return document.elementsFromPoint(x, y).find((el) => !el.classList.contains('bt-dim')) ?? null;
}

export function useHover(view: GameView, suspended: boolean): Hover | null {
  const [hover, setHover] = useState<Hover | null>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const hit = e.buttons === 0 ? zoomTargetAt(topAt(e.clientX, e.clientY), view) : null; // a press is a tap or a drag, not a look
      setHover((prev) => {
        if (!hit) return prev && null;
        if (prev?.anchor === hit.anchor && prev.card.id === hit.card.id) return prev;
        return { ...hit, rect: hit.anchor.getBoundingClientRect() };
      });
    };
    const clear = () => setHover(null);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', clear);
    window.addEventListener('blur', clear);
    document.documentElement.addEventListener('pointerleave', clear);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', clear);
      window.removeEventListener('blur', clear);
      document.documentElement.removeEventListener('pointerleave', clear);
    };
  }, [view]);
  // The card may have moved or gone when the game changes under a resting pointer.
  useEffect(() => setHover((h) => (h?.anchor.isConnected ? h : null)), [view]);
  return suspended ? null : hover;
}

// Beside the card on the side with more room, never over it; as tall as fits.
function place(rect: DOMRect): { left: number; top: number; width: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const room = { right: vw - rect.right - GAP - EDGE, left: rect.left - GAP - EDGE };
  const side = room.right >= room.left ? 'right' : 'left';
  const width = Math.max(80, Math.min(MAX_W, room[side], ((vh - 2 * EDGE) * 5) / 7));
  const height = (width * 7) / 5;
  const left = side === 'right' ? rect.right + GAP : rect.left - GAP - width;
  const top = Math.min(Math.max(EDGE, rect.top + rect.height / 2 - height / 2), vh - EDGE - height);
  return { left, top, width };
}

export function HoverPreview({ hover }: { hover: Hover | null }) {
  if (!hover) return null;
  const { card } = hover;
  return createPortal(
    <div className="bt-hover-preview" data-testid="hover-preview" style={place(hover.rect)}>
      {card.image ? <img src={card.image} alt={card.name} draggable={false} /> : <div className="bt-hover-name">{card.name}</div>}
    </div>,
    document.body,
  );
}
