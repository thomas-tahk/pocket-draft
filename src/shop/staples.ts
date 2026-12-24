// Fixed staple shelf: 16 Trainers any deck can use (none that only helps some
// Pokémon), always for sale regardless of the draft. Per rules.md §2 the shop
// "ensures no player is bricked without key Supporters due to bad draft luck."
// Every id must be a printing the card pool keeps: cosmetic printings (☆, ♕)
// are filtered out and would silently never show (src/draft/copies.spec.ts).
export const STAPLE_SHELF_IDS: ReadonlyArray<string> = [
  'P-A-005',  // Poké Ball (owner, M4 PR #129)
  'P-A-007',  // Professor's Research
  'A2-146',   // Pokémon Communication
  'A3-144',   // Rare Candy (owner request, #137)
  'P-A-002',  // X Speed
  'A1-225',   // Sabrina
  'A2-150',   // Cyrus
  'B1-225',   // Copycat
  'B2a-089',  // Iono
  'A2-155',   // Mars
  'A1-223',   // Giovanni
  'A2b-071',  // Red
  'A2-147',   // Giant Cape
  'A2-148',   // Rocky Helmet
  'A2b-070',  // Pokémon Center Lady
  'B3-147',   // Field Blower
];
