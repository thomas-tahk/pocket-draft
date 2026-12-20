import { useState } from 'react';
import type { Card } from '../types/card';

// A card face that survives a failed request: the same file once more, then the other size, then a
// text face with the card's name. A remote file that fails must never leave a broken-image icon.
type Props = {
  card: Card;
  prefer: 'thumb' | 'full';
  alt: string;
  className?: string;
  eager?: boolean;
};

const retryUrl = (url: string) => `${url}${url.includes('?') ? '&' : '?'}retry=1`;

export function imageSteps(card: Card, prefer: 'thumb' | 'full'): string[] {
  const [a, b] = prefer === 'thumb' ? [card.imageThumb, card.imageFull] : [card.imageFull, card.imageThumb];
  const steps: string[] = [];
  if (a) steps.push(a, retryUrl(a)); // a changed URL, or the browser answers from its memory of the failure
  if (b && b !== a) steps.push(b);
  return steps;
}

// Keyed by the card at the call site, so a new card starts from step 0 with a fresh <img>.
export function CardImage({ card, prefer, alt, className, eager }: Props) {
  const steps = imageSteps(card, prefer);
  const [step, setStep] = useState(0);
  if (step >= steps.length) {
    return (
      <div className={`${className ?? ''} card-face-text`.trim()} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        <span className="card-face-name">{card.name}</span>
        <span className="card-face-sub">{card.draftRarity}{card.isMegaEx ? ' Mega-EX' : card.isEx ? ' EX' : ''}</span>
      </div>
    );
  }
  return (
    <img
      key={step}
      src={steps[step]}
      alt={alt}
      className={className}
      loading={eager ? 'eager' : 'lazy'}
      draggable={false}
      onError={() => setStep((s) => s + 1)}
    />
  );
}
