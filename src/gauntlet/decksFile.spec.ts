import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { loadDeckFile } from './decksFile';
import { ROUTE_SHAPE } from './run';

test('the real decks.json loads: 3 starters of 20 cards, and every tier a run needs', () => {
  const file = loadDeckFile();
  assert.equal(file.starters.length, 3);
  for (const deck of [...file.starters, ...file.opponents]) assert.equal(deck.cards.length, 20, deck.id);
  for (const tier of new Set(ROUTE_SHAPE)) assert.ok(file.opponents.some((o) => o.tier === tier), tier);
});
