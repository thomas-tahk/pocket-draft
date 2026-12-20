import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { humanizeLine } from './humanize';

// The engine speaks of "P1" and "P2" in the third person; the log talks to you.
const cases: [string, string][] = [
  ['P1 is Ready.', 'You are Ready.'],
  ['P2 is Ready.', 'Opponent is Ready.'],
  ['P1 has no Supporter to copy.', 'You have no Supporter to copy.'],
  ['P2 has no Supporter to copy.', 'Opponent has no Supporter to copy.'],
  ['P1 flips for first: heads.', 'You flip for first: heads.'],
  ['P2 flips for first: tails.', 'Opponent flips for first: tails.'],
  ['P1 looked at the top 2 cards of their deck.', 'You looked at the top 2 cards of your deck.'],
  ['P2 shuffled their hand into their deck and drew 3.', 'Opponent shuffled their hand into their deck and drew 3.'],
  ['P1 put Misty into P2\'s hand.', "You put Misty into Opponent's hand."],
  ["P1's Pikachu took 20 damage.", 'Your Pikachu took 20 damage.'],
  ['P2 attached a Fire Energy to Ponyta.', 'Opponent attached a Fire Energy to Ponyta.'],
  ['P1 is Ready. P2 shuffled their deck.', 'You are Ready. Opponent shuffled their deck.'],
  ['Game over — P1 wins 3-0.', 'Game over — You win 3-0.'],
  ['Game over — P2 wins 3-0.', 'Game over — Opponent wins 3-0.'],
  ['Game start (seed 7). P1 goes first.', 'Game start (seed 7). You go first.'],
  ["P1's Pikachu was discarded from the top of their deck.", 'Your Pikachu was discarded from the top of your deck.'],
  ["P2's Pikachu was discarded from the top of their deck.", "Opponent's Pikachu was discarded from the top of their deck."],
  ['P1 shuffled Mr. Mime into their deck.', 'You shuffled Mr. Mime into your deck.'],
  ["P1 revealed Mr. Mime from P2's hand and shuffled it into their deck.", "You revealed Mr. Mime from Opponent's hand and shuffled it into their deck."],
  ["P1's Mr. Mime was discarded from the top of their deck.", 'Your Mr. Mime was discarded from the top of your deck.'],
  ['P1 shuffled Mime Jr. into their deck.', 'You shuffled Mime Jr. into your deck.'],
  ['P1 shuffled Lt. Surge into their deck.', 'You shuffled Lt. Surge into your deck.'],
  ['P1 used Mew. P1 put it into their hand.', 'You used Mew. You put it into your hand.'],
  ['P1 used Mr. Mime. P1 put it into their hand.', 'You used Mr. Mime. You put it into your hand.'],
  ['--- Turn 7: P1 ---', 'Your turn 7'],
  ['--- Turn 8: P2 ---', "Opponent's turn 8"],
];
for (const [engine, shown] of cases) test(`log line: ${engine}`, () => assert.equal(humanizeLine(engine), shown));
