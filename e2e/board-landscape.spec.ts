import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

// #150 retry: whose turn it is stays on the board (the one battle layout is checked in battle-readable.spec.ts).

type View = { phase: string; active: number; pending: { player: number } | null; players: { hand: { id: string; stage: string }[] }[] };
const DECK = ['A1-211', 'A1-202', 'B4-015', 'B4-112', 'A3-044', 'A2-112', 'A1-150', 'B4-036', 'A4b-373', 'A1-203'].flatMap((id) => [id, id]);

async function post(api: APIRequestContext, url: string, data?: object): Promise<View> {
  const body = await (await api.post(url, data ? { data } : undefined)).json();
  return body.state ?? body;
}

async function toYourTurn(api: APIRequestContext) {
  const start = await post(api, '/api/new', { seed: 7, you: DECK });
  const basic = start.players[0].hand.find((c) => c.stage === 'Basic')!;
  await post(api, '/api/move', { type: 'SetupActive', player: 0, cardId: basic.id });
  await post(api, '/api/move', { type: 'SetupReady', player: 0 });
  for (let i = 0; i < 40; i++) {
    const v = await post(api, '/api/bot');
    if (v.phase === 'main' && (v.pending ? v.pending.player : v.active) === 0) return;
  }
}

const box = async (page: Page, id: string) => (await page.getByTestId(id).boundingBox())!;

test('at 390 the turn bar is on the board for the whole turn, not only in the flash', async ({ page, request }) => {
  await toYourTurn(request);
  await page.goto('/?battle');
  await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 3000 });
  const bar = page.getByTestId('turn-bar');
  await expect(bar).toBeVisible();
  await expect(bar).toHaveAttribute('data-side', 'you');
  await expect(bar).toHaveText(/^Your turn\s*Turn \d+$/i);
  const b = (await bar.boundingBox())!;
  expect(b.y).toBe(0);
  expect(b.width).toBe(page.viewportSize()!.width);
});

test('at 390 a two-digit turn number on the opponent turn stays clear of the points chip', async ({ page, request }) => {
  await toYourTurn(request);
  await page.goto('/?battle');
  await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 3000 });
  // Put the longest label in the bar (display only), then measure the text itself, not the bar.
  await page.getByTestId('turn-bar').evaluate((el) => {
    el.setAttribute('data-side', 'opponent');
    el.innerHTML = "<b>Opponent's turn</b> <span>Turn 12</span>";
  });
  const textRight = await page.getByTestId('turn-bar').evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    return r.getBoundingClientRect().right;
  });
  const chip = await box(page, 'opp-points');
  expect(textRight).toBeLessThanOrEqual(chip.x);
});
