import { test, expect } from '@playwright/test';
import type { Card } from '../types/card';
import { withBought } from './inventory';

const card = (id: string) => ({ id }) as Card;

test('a bought card that left the shelf stays listed once, after the shelf', () => {
  const [ball, repel] = [card('ball'), card('repel')];
  expect(withBought([ball], [ball, repel, repel])).toEqual([ball, repel]);
  expect(withBought([ball], [])).toEqual([ball]);
});
