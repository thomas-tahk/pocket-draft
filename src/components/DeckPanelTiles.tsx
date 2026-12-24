import type { DeadCard } from '../draft/evolutionLines';
import type { Card } from '../types/card';
import { CardTile, type HoverPayload } from './CardTile';

type Props = {
  cards: { card: Card; count: number }[];
  dead: DeadCard[];
  onSelect: (cardId: string) => void;
  onHover: (p: HoverPayload | null) => void;
};

// The deck: one tile per card with its count. A click opens it to change the copies.
export function DeckPanelTiles({ cards, dead, onSelect, onHover }: Props) {
  return (
    <div className="tile-grid-sm" role="group" aria-labelledby="deck-aside-title">
      {cards.map(({ card, count }) => {
        const reason = dead.find((d) => d.card.id === card.id)?.reason;
        const why = reason ? `. Can't be played: ${reason}` : '';
        return (
          <div key={card.id} className={reason ? 'deck-tile is-dead' : 'deck-tile'}>
            <CardTile card={card} size="sm" label={`${card.name}, ${count} in deck. Change copies${why}`} onPick={() => onSelect(card.id)} onHover={onHover} />
            {count > 1 && <span className="deck-count" aria-hidden="true">×{count}</span>}
            {reason && <span className="dead-flag" aria-hidden="true">{reason}</span>}
          </div>
        );
      })}
    </div>
  );
}
