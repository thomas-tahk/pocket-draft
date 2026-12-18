import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

// #150 retry: the landscape board uses the width (not the phone column in the middle of the table), cards are no
// smaller than the phone grid's at the same height, and whose turn it is stays on the board at both sizes.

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

test.describe('1280 x 800', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test('the board spans the width beside the log, with cards at least as big as the phone grid', async ({ page, request }) => {
    await toYourTurn(request);
    await page.goto('/?battle');
    await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 3000 });
    const board = await box(page, 'battle-board');
    const log = (await page.getByTestId('history-panel').boundingBox())!;
    expect(board.x).toBe(0);
    expect(board.width).toBeGreaterThan(1280 * 0.65);
    expect(log.x).toBeGreaterThanOrEqual(board.width - 1);

    // The phone grid at this height (800 / 844 * 108 and * 74) is the floor.
    const active = await box(page, 'my-active');
    const benchSlot = (await page.getByTestId('my-bench').locator('[data-pos="1"]').boundingBox())!;
    expect(active.width).toBeGreaterThanOrEqual(102);
    expect(benchSlot.width).toBeGreaterThanOrEqual(70);

    // Actives face each other across the centre line; your hand runs along the bottom; the turn bar is on top.
    const [oppActive, endTurn, hand, bar] = [await box(page, 'opp-active'), await box(page, 'end-turn'), await box(page, 'my-hand'), await box(page, 'turn-bar')];
    expect(Math.abs(oppActive.x - active.x)).toBeLessThan(2);
    expect(oppActive.y + oppActive.height).toBeLessThanOrEqual(endTurn.y + 4);
    expect(endTurn.y + endTurn.height).toBeLessThanOrEqual(active.y + 4);
    expect(hand.y + hand.height).toBeGreaterThan(800 * 0.9);
    expect((await box(page, 'opp-hand')).x, 'the opponent hand fan clears their Active').toBeGreaterThanOrEqual(oppActive.x + oppActive.width);
    expect(bar.y).toBe(0);
    expect(bar.width).toBeCloseTo(board.width, 0);
    await expect(page.getByTestId('turn-bar')).toHaveText(/^Your turn\s*Turn \d+$/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    // Log closed: the board takes the whole window.
    await page.getByTestId('history-close').click();
    expect((await box(page, 'battle-board')).width).toBe(1280);
    const closed = await box(page, 'my-active');
    expect(closed.width).toBeGreaterThanOrEqual(active.width);
  });
});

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
