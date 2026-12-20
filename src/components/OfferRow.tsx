import type { Card } from '../types/card';
import { TOTAL_PACKS } from '../stores/draftStore';
import { CardTile, type HoverPayload } from './CardTile';

type Props = {
  packIndex: number;
  offer: Card[];
  onPick: (card: Card) => void;
  onHover: (payload: HoverPayload | null) => void;
  // The one enlarged card, if any (the screen keeps it, so two can never be enlarged together).
  grownId: string | null;
  onGrow: (id: string, on: boolean) => void;
  bounds: () => { top: number; bottom: number };
};

// A new pack gets new tiles even when it offers a card again: a click meant for the old pack can never land on one.
export function OfferRow({ packIndex, offer, onPick, onHover, grownId, onGrow, bounds }: Props) {
  return (
    <div className="offer-grid" role="group" aria-label={`Pack ${packIndex + 1} of ${TOTAL_PACKS}: choose a card`}>
      {offer.map((c) => (
        <CardTile key={`${packIndex}-${c.id}`} card={c} onPick={() => onPick(c)} onHover={onHover} eager enlarge grown={grownId === c.id} onGrow={(on) => onGrow(c.id, on)} bounds={bounds} />
      ))}
    </div>
  );
}
