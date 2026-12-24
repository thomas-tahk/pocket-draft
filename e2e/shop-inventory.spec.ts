import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { enrich } from '../src/data/rarity';
import { buildShopInventory } from '../src/shop/inventory';
import type { Card, RawCard } from '../src/types/card';

// Pure unit tests of the shop shelves (no browser, no server).
const pool: Card[] = (JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as RawCard[])
  .map(enrich)
  .filter((c): c is Card => c !== null);

test.describe('shop shelves', () => {
  test('sells Trainers only, Rare Candy among them', () => {
    const inv = buildShopInventory(pool);
    expect(Object.keys(inv)).toEqual(['staples']);
    expect(inv.staples.map((c) => c.name)).toContain('Rare Candy');
    expect(inv.staples.every((c) => c.cardType === 'Trainer')).toBe(true);
  });
});
