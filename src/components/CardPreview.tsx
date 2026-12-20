import { useEffect, useState } from 'react';
import { CardImage } from './CardImage';
import type { HoverPayload, TileRect } from './CardTile';

export type HoverState = HoverPayload | null;

type Props = {
  hover: HoverState;
};

const BASE_W = 280; // with no tile to measure (cursor placement)
const MAX_W = 600;
const MIN_W = 120;
const MIN_PREVIEW_W = 286; // small tiles (tray, side panels, route) still get a readable preview
const SCALE = 1.6; // the preview is about this much larger than the tile it belongs to
const OFFSET = 20;
const GAP = 12;
const EDGE = 8;
const ratioH = (w: number) => Math.round((w * 7) / 5);

function placeNearCursor(x: number, y: number, winW: number, winH: number) {
  const w = BASE_W;
  const h = ratioH(w);
  let left = x + OFFSET;
  let top = y + OFFSET;
  if (left + w > winW) left = x - w - OFFSET;
  if (left < EDGE) left = EDGE;
  if (top + h > winH) top = y - h - OFFSET;
  if (top < EDGE) top = EDGE;
  return { left, top, width: w };
}

// Beside the tile (right first, then left) at about 1.6x its width, as large as the window allows and fully on screen;
// when neither side has room (narrow windows), above or below it, shrunk to fit. It never covers the tile unless the
// window leaves less than MIN_W of room in every direction.
export function placeForTile(r: TileRect, winW: number, winH: number) {
  const tileW = r.right - r.left;
  const want = Math.min(MAX_W, Math.max(Math.round(tileW * SCALE), MIN_PREVIEW_W), Math.floor(((winH - 2 * EDGE) * 5) / 7));
  const midY = (r.top + r.bottom) / 2;
  const vTop = (h: number) => Math.min(Math.max(EDGE, midY - h / 2), Math.max(EDGE, winH - h - EDGE));
  const sideRoom = Math.max(winW - EDGE - (r.right + GAP), r.left - GAP - EDGE);
  const w = Math.max(MIN_W, Math.min(want, sideRoom));
  if (sideRoom >= Math.min(want, 220)) {
    const left = winW - EDGE - (r.right + GAP) >= w ? r.right + GAP : r.left - GAP - w;
    return { left, top: vTop(ratioH(w)), width: w };
  }
  const above = r.top - 2 * EDGE;
  const below = winH - r.bottom - 2 * EDGE;
  const useAbove = above >= below;
  const h = Math.max(ratioH(MIN_W), Math.min(ratioH(want), useAbove ? above : below));
  const vw = Math.min(Math.round((h * 5) / 7), winW - 2 * EDGE);
  const left = Math.min(Math.max(EDGE, (r.left + r.right) / 2 - vw / 2), winW - EDGE - vw);
  const top = useAbove ? Math.max(EDGE, r.top - EDGE - h) : r.bottom + EDGE;
  return { left, top, width: vw };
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
  const spot = hover.rect ? placeForTile(hover.rect, vp.w, vp.h) : placeNearCursor(hover.position.x, hover.position.y, vp.w, vp.h);
  return (
    <div className="card-preview" data-testid="card-preview" data-card={card.id} style={spot}>
      {face}
    </div>
  );
}
