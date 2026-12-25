import type { Card } from '../types/card';
import { CardTile, FocusPreview, type HoverPayload } from './CardTile';

type Props = {
  card: Card;
  inDeck: number; // copies of this printing
  named: number; // copies of this name
  cap: number;
  full: boolean; // no copy or room for another
  dead?: string; // why the deck's copies can't be played
  note?: string; // "Fixes Raichu", "Needs Pikachu"
  onAdd: () => void;
  onRemove: () => void;
  onHover: (p: HoverPayload | null) => void;
};

// One card of the collection with its − n / cap +.
export function CollectionCell({ card, inDeck, named, cap, full, dead, note, onAdd, onRemove, onHover }: Props) {
  return (
    <FocusPreview card={card} onHover={onHover} className={`shelf-cell${inDeck > 0 ? ' is-picked' : ''}`}>
      <CardTile card={card} size="lg" onHover={onHover} />
      <div className="step-row">
        <button onClick={onRemove} disabled={inDeck === 0} className="btn-step" aria-label={`− Remove ${card.name}`}>−</button>
        <span className="muted-xs" aria-hidden="true">{named} / {cap}</span>
        <span className="sr-only">{named} of {cap} copies</span>
        <button onClick={onAdd} disabled={full} className="btn-step" aria-label={`+ Add ${card.name}`}>+</button>
      </div>
      {dead && <span className="dead-flag">Can't play: {dead.charAt(0).toLowerCase() + dead.slice(1)}</span>}
      {note && <span className="needed-note">{note}</span>}
    </FocusPreview>
  );
}
