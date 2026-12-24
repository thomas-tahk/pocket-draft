import { test, expect } from '@playwright/test';
import type { Card } from '../types/card';
import { meetsNeed, setTrainerNeeds } from './needs';

const card = (id: string, name: string, cardType: Card['cardType']) => ({ id, name, cardType }) as Card;
const misty = card('t1', 'Misty', 'Trainer');
const blaine = card('t2', 'Blaine', 'Trainer');
const potion = card('t3', 'Potion', 'Trainer');
const rapidash = card('p1', 'Rapidash', 'Fire');
const staryu = card('p2', 'Staryu', 'Water');

test.beforeAll(() =>
  setTrainerNeeds({ Misty: { types: ['Water'], pokemon: null }, Blaine: { pokemon: ['p1'] } }),
);
test.afterAll(() => setTrainerNeeds(null));

test('before any Pokémon only generic Trainers are usable', () => {
  expect([misty, blaine, potion].filter((t) => meetsNeed(t, []))).toEqual([potion]);
});

test('a type or a named Pokémon among the picks unlocks its Trainer', () => {
  expect(meetsNeed(blaine, [rapidash])).toBe(true);
  expect(meetsNeed(blaine, [staryu])).toBe(false);
  expect(meetsNeed(misty, [staryu])).toBe(true);
  expect(meetsNeed(misty, [rapidash])).toBe(false);
});
