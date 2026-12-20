import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import type { GameView, Move } from '../src/game/types';

// A replay of a real finished game, cards in play. A mouse on a visible card previews it, and the preview never covers
// the replay controls (.rp-panel), at the window sizes where the panel sits over the board. Same game as verify-board.spec.ts.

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


async function replayOfAFinishedGame(page: Page, request: APIRequestContext, steps: number) {
  const final = await play(request, () => false);
  expect(final.phase).toBe('over');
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
  for (let i = 0; i < steps && (await page.getByTestId('replay-forward').isEnabled()); i++) await page.getByTestId('replay-forward').click();
  await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 3000 });
}

for (const size of [{ width: 700, height: 900 }, { width: 390, height: 844 }, { width: 960, height: 640 }, { width: 1280, height: 800 }]) {
  test.describe(`replay at ${size.width}x${size.height}`, () => {
    test.use({ viewport: size, isMobile: false, hasTouch: false });

    test('a card with cards in play: the preview never covers the replay controls (History closed)', async ({ page, request }) => {
      test.setTimeout(180_000);
      await page.route(IMAGE_HOST, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER }));
      await replayOfAFinishedGame(page, request, 30);
      if (await page.getByTestId('history-close').isVisible().catch(() => false)) await page.getByTestId('history-close').click();
      const panel = (await page.locator('.rp-panel').boundingBox())!;
      const cards = page.locator('[data-testid="battle-board"] [data-zoom]');
      const n = await cards.count();
      expect(n, 'cards are in play').toBeGreaterThan(3);
      let shown = 0;
      for (let i = 0; i < n; i++) {
        const b = await cards.nth(i).boundingBox();
        if (!b) continue;
        await page.mouse.move(2, 2);
        const x = b.x + b.width / 2;
        const y = Math.min(b.y + b.height / 2, panel.y - 2);
        if (y < b.y) continue; // the panel hides this card
        await page.mouse.move(x, y);
        await page.waitForTimeout(80);
        const p = await page.getByTestId('hover-preview').boundingBox();
        if (!p) continue;
        shown++;
        const clear = p.y + p.height <= panel.y || p.y >= panel.y + panel.height || p.x + p.width <= panel.x || p.x >= panel.x + panel.width;
        expect(clear, `card ${i}: preview over the replay controls`).toBe(true);
      }
      expect(shown, 'some previews were shown').toBeGreaterThan(2);
      await page.mouse.move(2, 2);
      await page.screenshot({ path: `verify-evidence/readable/replay-cards-${size.width}x${size.height}.png` });
    });
  });
}
