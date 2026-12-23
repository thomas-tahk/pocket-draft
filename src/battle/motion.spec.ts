import { test, expect } from '@playwright/test';
import type { GameView } from '../game/types';
import { drewAfterKnockout, followHandCards, type Snap } from './motion';

const snap = (zone: Snap['zone']) => ({ zone }) as Snap;
const view = (handCount: number, deckCount: number, oppPoints: number) =>
  ({ players: [{ handCount, deckCount }, { points: oppPoints }] }) as GameView;

const inPlay = new Map([['p0:EEVEE#m1', snap('mon')]]);
const inHand = new Map([['p0:EEVEE#0', snap('hand')]]);

test('a copy drawn as your Pokémon is Knocked Out is not that Pokémon', () => {
  const was = followHandCards(inPlay, inHand, drewAfterKnockout(view(3, 10, 0), view(4, 9, 1)));
  expect([...was.keys()]).toEqual(['p0:EEVEE#m1']);
});

test('Rescue Scarf: the Knocked Out Pokémon goes back to the hand, on top of the draw', () => {
  const was = followHandCards(inPlay, inHand, drewAfterKnockout(view(3, 10, 0), view(5, 9, 1)));
  expect([...was.keys()]).toEqual(['p0:EEVEE#0']);
});

test('a Pokémon returned to the hand by a Trainer is followed there', () => {
  const was = followHandCards(inPlay, inHand, drewAfterKnockout(view(3, 10, 0), view(3, 10, 0)));
  expect([...was.keys()]).toEqual(['p0:EEVEE#0']);
});

test('a card played from the hand is followed into play', () => {
  const was = followHandCards(inHand, inPlay, false);
  expect([...was.keys()]).toEqual(['p0:EEVEE#m1']);
});
