import { useEffect, useState } from 'react';
import { CardImage } from './CardImage';
import type { HoverPayload, TileRect } from './CardTile';

export type HoverState = HoverPayload | null;

type Props = {
  hover: HoverState;
};

const PREVIEW_W = 280;
const PREVIEW_H = 392; // 5:7
const OFFSET = 20;
const GAP = 12;
const EDGE = 8;

function placeNearCursor(x: number, y: number, winW: number, winH: number) {
  let left = x + OFFSET;
  let top = y + OFFSET;
  if (left + PREVIEW_W > winW) left = x - PREVIEW_W - OFFSET;
  if (left < EDGE) left = EDGE;
  if (top + PREVIEW_H > winH) top = y - PREVIEW_H - OFFSET;
  if (top < EDGE) top = EDGE;
  return { left, top };
}

// Right beside the tile (right side first, else left), centred on it vertically and kept on screen.
// Null when neither side has room: the caller falls back to the cursor.
export function placeBesideTile(r: TileRect, winW: number, winH: number) {
  const top = Math.min(Math.max(EDGE, (r.top + r.bottom) / 2 - PREVIEW_H / 2), Math.max(EDGE, winH - PREVIEW_H - EDGE));
  if (r.right + GAP + PREVIEW_W <= winW - EDGE) return { left: r.right + GAP, top };
  if (r.left - GAP - PREVIEW_W >= EDGE) return { left: r.left - GAP - PREVIEW_W, top };
  return null;
}

export function CardPreview({ hover }: Props) {
  const [vp, setVp] = useState({ w: 1280, h: 800 });

  useEffect(() => {
    const update = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  if (!hover) return null;
  const { card } = hover;
  // Keyed by the card: the next card starts with a fresh image, never the last one's while it loads.
  const face = <CardImage key={card.id} card={card} prefer="full" alt={card.name} className="card-preview-full" eager />;
  if ('zoom' in hover) {
    return (
      <div className="card-zoom" data-testid="card-zoom">
        {face}
      </div>
    );
  }
  // A keyboard-focus preview on a phone goes where the focused card is not: above it or below it,
  // whichever has more room, shrunk to fit, so it never covers the card the keyboard is on.
  if (hover.anchor && vp.w <= 700) {
    const above = Math.max(0, hover.anchor.top - 2 * GAP);
    const below = Math.max(0, vp.h - hover.anchor.bottom - 2 * GAP);
    const room = Math.max(above, below);
    const h = Math.max(120, Math.min(PREVIEW_H, room));
    const w = Math.min(PREVIEW_W, Math.round((h * 5) / 7), vp.w - 2 * EDGE);
    const top = above >= below ? Math.max(EDGE, hover.anchor.top - EDGE - h) : hover.anchor.bottom + EDGE;
    return (
      <div className="card-preview" data-testid="card-preview" data-card={card.id} style={{ left: Math.round((vp.w - w) / 2), top, width: w }}>
        {face}
      </div>
    );
  }
  const beside = hover.rect ? placeBesideTile(hover.rect, vp.w, vp.h) : null;
  const { left, top } = beside ?? placeNearCursor(hover.position.x, hover.position.y, vp.w, vp.h);
  return (
    <div className="card-preview" data-testid="card-preview" data-card={card.id} style={{ left, top }}>
      {face}
    </div>
  );
}
