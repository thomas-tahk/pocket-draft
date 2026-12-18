import type { DeckFile } from './decks';
import decksJson from './decks.json' with { type: 'json' };

// The one place the real decks.json (issue #145) is read.
export function loadDeckFile(): DeckFile {
  return decksJson as DeckFile;
}
