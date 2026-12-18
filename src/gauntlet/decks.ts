// The shape of src/gauntlet/decks.json (issue #145).
export type OpponentTier = 't1' | 'leader' | 't2' | 'champion';

export type StarterDeck = { id: string; name: string; energy: string[]; cards: string[] };

export type OpponentDeck = {
  id: string;
  name: string;
  title: string;
  tier: OpponentTier;
  type: string;
  energy: string[];
  cards: string[]; // 20 card ids
};

export type DeckFile = { starters: StarterDeck[]; opponents: OpponentDeck[] };
