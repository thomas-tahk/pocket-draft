import { TypeTally } from '../battle/energy';

// The Pokémon types picked so far, in plain words. Colorless and Trainer cards add no type, so say so.
export function TypesSoFar({ entries, hasCards }: { entries: [string, number][]; hasCards: boolean }) {
  return (
    <span className="types-so-far" data-testid="types-so-far">
      <span className="types-so-far-label">Your types so far</span>
      {entries.length > 0 ? (
        <TypeTally entries={entries} />
      ) : (
        <span className="types-so-far-none">{hasCards ? 'Colorless only' : 'none yet'}</span>
      )}
    </span>
  );
}
