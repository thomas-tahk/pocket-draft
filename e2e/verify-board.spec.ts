import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import type { GameView, Move } from '../src/game/types';
import { THEMES, useTheme } from './helpers/theme';

// #150: the battle board, its end screen and the replay in the Playmat v2 look, light and dark, at 390x844 and 1280x800.
// Screenshots go to test-results/board-shots/ and, with PD_SHOTS=1, to docs/chief/look/m5/built/<theme>/board-<name>-<phone|desktop>.png
// (a plain run must not rewrite tracked files). Card images are answered with a local placeholder (the CDN is blocked in the sandbox).

const OUT = process.env.PD_SHOTS ? 'docs/chief/look/m5/built' : 'test-results/board-shots';
const IMAGE_HOST = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350">
<rect width="250" height="350" rx="14" fill="#f4f1e6"/>
<rect x="10" y="10" width="230" height="330" rx="10" fill="#fff8d8" stroke="#c9b458" stroke-width="4"/>
<rect x="24" y="48" width="202" height="150" rx="6" fill="#bfe3f2"/>
<circle cx="125" cy="123" r="42" fill="#7fc4e0"/>
<rect x="24" y="22" width="120" height="14" rx="7" fill="#8a8466"/>
<rect x="24" y="214" width="150" height="10" rx="5" fill="#8a8466"/>
<rect x="24" y="236" width="202" height="8" rx="4" fill="#bdb58f"/>
<rect x="24" y="254" width="180" height="8" rx="4" fill="#bdb58f"/>
</svg>`;
const KEY = 'pocket-draft-v0.4';

async function post<T>(api: APIRequestContext, url: string, data?: object): Promise<T> {
  const body = await (await api.post(url, data ? { data } : undefined)).json();
  return (body.state ?? body) as T;
}

const PREFERENCE: Move['type'][] = ['ChooseNewActive', 'ChooseOption', 'RetreatDiscard', 'AttachEnergy', 'PlayBasic', 'Evolve', 'UseAttack', 'EndTurn'];
function nextMove(v: GameView): Move {
  const legal = v.players[0].legalMoves;
  for (const type of PREFERENCE) {
    const m = legal.find((l) => l.type === type);
    if (m) return m;
  }
  return legal[0];
}

// Plays the greedy player until `stop` says so; returns the view.
async function play(api: APIRequestContext, stop: (v: GameView) => boolean): Promise<GameView> {
  const { deck } = await post<{ deck: string[] }>(api, '/api/autodeck');
  let v = await post<GameView>(api, '/api/new', { you: deck, seed: 5150 });
  const basic = v.players[0].hand.find((c) => c.stage === 'Basic')!;
  await post(api, '/api/move', { type: 'SetupActive', player: 0, cardId: basic.id });
  await post(api, '/api/move', { type: 'SetupReady', player: 0 });
  for (let i = 0; i < 400; i++) {
    v = await post<GameView>(api, '/api/state');
    const mine = v.phase === 'main' && (v.pending ? v.pending.player === 0 : v.active === 0);
    if (v.phase === 'over' || (mine && stop(v))) return v;
    if (mine) await post(api, '/api/move', nextMove(v));
    else await post(api, '/api/bot');
  }
  throw new Error('game did not reach the wanted state');
}

const settle = async (page: Page) => {
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
};

for (const vp of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 800 },
]) for (const theme of THEMES) {
  test.describe(`board at ${vp.width}x${vp.height}, ${theme}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.width < 700, hasTouch: vp.width < 700, deviceScaleFactor: 1 });
    test.beforeEach(({ page }) => useTheme(page, theme));

    const shot = async (page: Page, name: string) => {
      await settle(page);
      mkdirSync(`${OUT}/${theme}`, { recursive: true });
      await page.screenshot({ path: `${OUT}/${theme}/board-${name}-${vp.name}.png` });
    };

    test('mid-battle, end of battle and replay', async ({ page, request }) => {
      test.setTimeout(180_000);
      await page.route(IMAGE_HOST, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER }));
      await page.emulateMedia({ reducedMotion: 'no-preference' });

      const mid = await play(request, (v) => !v.pending && v.turn >= 6 && v.players[0].bench.some(Boolean) && v.players[0].hand.length >= 3);
      await page.goto('/?battle');
      await expect(page.getByTestId('battle-board')).toBeVisible();
      await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 3000 });
      expect(mid.phase).toBe('main');
      await shot(page, 'mid');
      if (vp.name === 'desktop') {
        await page.getByTestId('history-close').click(); // the log closed: the board takes the whole window
        await shot(page, 'mid-logclosed');
      }

      const final = await play(request, () => false);
      expect(final.phase).toBe('over');
      await page.goto('/?battle');
      await expect(page.getByTestId('end-screen')).toBeVisible();
      await shot(page, 'end');

      await page.goto('/');
      await page.getByRole('button', { name: 'Auto-draft (test)' }).click();
      await expect(page.getByTestId('run-record')).toBeVisible();
      const { seed, you, bot, actions } = final.record;
      const battle = { result: final.outcome, seed, yourDeck: you, botDeck: bot, actions, endedAt: new Date().toISOString() };
      await page.evaluate(([key, b]) => {
        const saved = JSON.parse(localStorage.getItem(key)!);
        saved.state.run.battles = [b];
        localStorage.setItem(key, JSON.stringify(saved));
      }, [KEY, battle] as const);
      await page.goto('/?replay=0');
      await expect(page.getByTestId('replay-step')).toHaveText(/^Step 0 \/ \d+$/);
      for (let i = 0; i < 40 && (await page.getByTestId('replay-forward').isEnabled()); i++) await page.getByTestId('replay-forward').click();
      await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 3000 });
      await shot(page, 'replay');
    });
  });
}
