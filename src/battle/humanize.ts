// The engine writes "P1" / "P2" and "--- Turn 7: P1 ---"; the log says You / Opponent. Display only: the actions are untouched.
// "You" takes plural verbs and "your", where the engine's "P1" took "is", "has", "flips" and "their".
const YOU_VERBS: [RegExp, string][] = [[/\bYou is\b/g, 'You are'], [/\bYou has\b/g, 'You have'], [/\bYou flips\b/g, 'You flip'], [/\bYou wins\b/g, 'You win'], [/\bYou goes\b/g, 'You go']];

// In a sentence about You that names no other player, "their" is "your". If it names the Opponent ("revealed X from
// Opponent's hand and shuffled it into their deck") "their" means them and stays.
const youSentence = (_all: string, lead: string, subject: string, rest: string) =>
  `${lead}${subject} ${/Opponent/.test(rest) ? rest : rest.replace(/\btheir\b/g, 'your')}`;

// "Mr. Mime", "Mime Jr.", "Lt. Surge": an abbreviation's full stop does not end the sentence; hide it while
// sentences are told apart. A short name before a new P1/P2 sentence ("... Mew. P1 put") is a real ending.
const DOT = '\u0001';

export function humanizeLine(line: string): string {
  const turn = /^--- Turn (\d+): P([12]) ---$/.exec(line);
  if (turn) return turn[2] === '1' ? `Your turn ${turn[1]}` : `Opponent's turn ${turn[1]}`;
  const said = line.replace(/\b([A-Z][a-z]{0,2})\. (?!P[12]\b)/g, `$1${DOT} `).replace(/\bP1's\b/g, 'Your').replace(/\bP2's\b/g, "Opponent's").replace(/\bP1\b/g, 'You').replace(/\bP2\b/g, 'Opponent')
    .replace(/(^|\. )(Your?) ([^.]*)/g, youSentence)
    .replace(/([a-z,] )Your\b/g, '$1your');
  return YOU_VERBS.reduce((text, [from, to]) => text.replace(from, to), said).split(DOT).join('.');
}
