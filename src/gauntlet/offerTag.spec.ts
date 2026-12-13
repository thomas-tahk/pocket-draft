import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { ALL_CARDS } from './fixture';
import { zoneTag } from './offerTag';

const byId = new Map(ALL_CARDS.map((c) => [c.id, c]));
const offer = (...cards: string[]) => ({ source: 'zone' as const, cards });

test('zoneTag: your type fits, an off-type Pokémon gets nothing', () => {
  assert.equal(zoneTag(offer('grass-b1', 'grass-b1'), byId, ['Grass']), 'fits your Energy');
  assert.equal(zoneTag(offer('fire-b1', 'fire-b1'), byId, ['Grass']), null);
  assert.equal(zoneTag(offer('fire-b1', 'fire-b1'), byId, ['Grass', 'Fire']), 'fits your Energy');
});

test('zoneTag: a line with one off-type half gets nothing, Trainers are tagged Trainer', () => {
  assert.equal(zoneTag(offer('grass-b1', 'fire-b1'), byId, ['Grass']), null);
  const trainer = ALL_CARDS.find((c) => c.cardType === 'Trainer')!.id;
  assert.equal(zoneTag(offer(trainer, trainer), byId, ['Grass']), 'Trainer');
});

test('zoneTag: Colorless Pokémon fit any Energy', () => {
  const colorless = ALL_CARDS.find((c) => c.cardType === 'Colorless');
  assert.ok(colorless, 'the fixture has a Colorless Pokémon');
  assert.equal(zoneTag(offer(colorless.id, colorless.id), byId, ['Grass']), 'fits your Energy');
});
