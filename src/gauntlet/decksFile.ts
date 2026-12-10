import type { DeckFile } from './decks';

// The one place the real decks.json (issue #145) is read. Until that file lands
// the glob matches nothing and loading says so, instead of breaking the build.
const files = import.meta.glob<DeckFile>('./decks.json', { eager: true, import: 'default' });

export function loadDeckFile(): DeckFile {
  const file = files['./decks.json'];
  if (!file) throw new Error('src/gauntlet/decks.json is missing (issue #145)');
  return file;
}
