import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { RawCard } from '../types/card';
import { toFullCardPool } from '../data/loader';
import { filterOptions, kindOf, matches, NO_FILTERS } from './collectionFilter';

const pool = toFullCardPool(JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as RawCard[]);
const card = (name: string) => pool.find((c) => c.name === name)!;
const cards = ['Squirtle', 'Blastoise', 'Pinsir', 'Erika', 'Rocky Helmet', 'Helix Fossil'].map(card);

test('Trainers are told apart by kind', () => {
  expect(['Erika', 'Rocky Helmet', 'Training Area', 'Helix Fossil'].map((n) => kindOf(card(n)))).toEqual(['Supporter', 'Tool', 'Stadium', 'Item']);
});

test('search ignores case and accents', () => {
  expect(matches(card('Poké Ball'), { ...NO_FILTERS, query: ' poke ' })).toBe(true);
});

test('no option yields nothing', () => {
  const water = filterOptions(cards, { ...NO_FILTERS, type: 'Water' });
  expect(water.kinds).toEqual(['Basic', 'Stage 2']);
  expect(filterOptions(cards, { ...NO_FILTERS, kind: 'Tool' }).types).toEqual([]);
});
