import { test } from '@playwright/test';
import assert from 'node:assert/strict';
import { FIXTURE_DATA } from './fixture';
import { beginBattle, chooseOpponent, inProgressOf, newGauntlet } from './run';
import type { RunBattle } from '../stores/run';

// session.ts opens localStorage when it loads, so the node test gives it a memory one first.
const mem = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } });

const finished = (seed: number): RunBattle => ({ result: 'loss', seed, yourDeck: [], botDeck: [], actions: [], endedAt: '2026-01-01T00:00:00Z' });

test('the sink ignores a finished battle whose seed is not the one this run has in progress', async () => {
  const { gauntletSink, gauntletStore } = await import('./session');
  const fresh = newGauntlet(11, 'grass', FIXTURE_DATA);
  const run = beginBattle(chooseOpponent(fresh, fresh.options[0]), FIXTURE_DATA.decks);
  gauntletStore.getState().setRun(run);
  gauntletSink.recordBattle(finished(inProgressOf(run)!.seed + 1)); // a Draft battle's result
  assert.equal(gauntletStore.getState().run?.lives, 3);
  assert.equal(gauntletStore.getState().run?.results.length, 0);
  gauntletSink.recordBattle(finished(inProgressOf(run)!.seed));
  assert.equal(gauntletStore.getState().run?.results.length, 1);
});
