import { test, expect } from '@playwright/test';
import type { Card } from '../types/card';
import { givesBasic, meetsNeed, setFossilLines, setTrainerNeeds } from './needs';

const card = (id: string, name: string, cardType: Card['cardType']) => ({ id, name, cardType }) as Card;
const misty = card('t1', 'Misty', 'Trainer');
const blaine = card('t2', 'Blaine', 'Trainer');
const potion = card('t3', 'Potion', 'Trainer');
const rapidash = card('p1', 'Rapidash', 'Fire');
const staryu = card('p2', 'Staryu', 'Water');

test.beforeAll(() =>
  setTrainerNeeds({ Misty: ['p2'], Blaine: ['p1'] }),
);
test.afterAll(() => setTrainerNeeds(null));

test('before any Pokémon only generic Trainers are usable', () => {
  expect([misty, blaine, potion].filter((t) => meetsNeed(t, []))).toEqual([potion]);
});

test('a pick Go listed unlocks its Trainer', () => {
  expect(meetsNeed(blaine, [rapidash])).toBe(true);
  expect(meetsNeed(blaine, [staryu])).toBe(false);
  expect(meetsNeed(misty, [staryu])).toBe(true);
  expect(meetsNeed(misty, [rapidash])).toBe(false);
});

test('a fossil-line Pokémon gives no Basic', () => {
  setFossilLines(['B4-081']);
  expect(givesBasic(card('B4-081', 'Anorith', 'Fighting'))).toBe(false);
  expect(givesBasic(rapidash)).toBe(true);
  expect(givesBasic(potion)).toBe(false);
  setFossilLines(null);
});
