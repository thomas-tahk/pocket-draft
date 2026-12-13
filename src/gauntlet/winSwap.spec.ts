import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Card } from '../types/card';
import { loadDeckFile } from './decksFile';
import { rewardOffers, type GauntletData } from './offers';
import { newGauntlet } from './run';

const allCards = JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as Card[];
const decks = loadDeckFile();
const data: GauntletData = { decks, allCards, draftable: [] };

test('every opponent offers a win-swap card to every starter on a fresh run', () => {
  for (const starter of decks.starters) {
    for (const opp of decks.opponents) {
      const fresh = newGauntlet(1, starter.id, data);
      const run = { ...fresh, results: [{ stop: 0, opponentId: opp.id, result: 'win' as const }] };
      const offers = rewardOffers(run, 1, data);
      assert.equal(offers[0]?.source, 'beaten', `${starter.id} vs ${opp.id}`);
    }
  }
});
