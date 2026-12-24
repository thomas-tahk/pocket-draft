import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

// Wide windows (owner 2026-12-24, item 11): the same top-to-bottom arrangement spread over the window, with card
// info in one steady place in the side space (item 12). The phone layout stays where it was.

type Card = { id: string; name: string; stage: string };
type Mon = { id: number; card: Card };
type View = {
  phase: string;
  active: number;
  pending: { player: number } | null;
  stadium?: unknown;
  players: { hand: Card[]; handCount: number; bench: (Mon | null)[]; active: Mon | null }[];
};
type R = { x: number; y: number; width: number; height: number };

const ZONES = ['opp-points', 'opp-hand', 'opp-energy', 'opp-bench', 'opp-discard', 'opp-deck', 'opp-active', 'stadium', 'end-turn', 'my-active', 'my-deck', 'my-discard', 'my-bench', 'my-hand', 'my-energy', 'my-points'];
const STADIUM = { id: 'B2-153', name: 'Training Area', kind: 'stadium', image: 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/B2/B2_153_EN_SM.webp' };

async function post(api: APIRequestContext, url: string, data?: object): Promise<View> {
  const body = await (await api.post(url, data ? { data } : undefined)).json();
  return body.state ?? body;
}

// Your first turn, then (display only) full Benches, ten-card hands and a Stadium.
async function openCrowded(page: Page, api: APIRequestContext) {
  const start = await post(api, '/api/new', { seed: 7, preset: 'fire' });
  const basic = start.players[0].hand.find((c) => c.stage === 'Basic')!;
  await post(api, '/api/move', { type: 'SetupActive', player: 0, cardId: basic.id });
  await post(api, '/api/move', { type: 'SetupReady', player: 0 });
  for (let i = 0; i < 6 && (await post(api, '/api/bot')).phase === 'setup'; i++);
  let v = (await (await api.get('/api/state')).json()) as View;
  for (let i = 0; i < 40 && v.phase === 'main' && (v.pending ? v.pending.player : v.active) !== 0; i++) v = await post(api, '/api/bot');
  await page.route('**/api/state', async (route) => {
    const body = (await (await route.fetch()).json()) as View;
    for (const p of body.players) {
      p.bench = p.bench.map((m, i) => m ?? { ...p.active!, id: 900 + i });
      p.handCount = 10;
    }
    const hand = body.players[0].hand;
    body.players[0].hand = Array.from({ length: 10 }, (_, i) => hand[i % hand.length]);
    body.stadium = STADIUM;
    await route.fulfill({ json: body });
  });
  await page.goto('/?battle');
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 3000 });
}

const box = async (page: Page, id: string): Promise<R> => (await page.getByTestId(id).boundingBox())!;
const boxes = (page: Page, sel: string): Promise<R[]> =>
  page.locator(sel).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
const overlaps = (a: R, b: R) => a.x + 1 < b.x + b.width && b.x + 1 < a.x + a.width && a.y + 1 < b.y + b.height && b.y + 1 < a.y + a.height;
const inside = (b: R, size: { width: number; height: number }) => b.x >= -1 && b.y >= -1 && b.x + b.width <= size.width + 1 && b.y + b.height <= size.height + 1;

for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1728, height: 1117 }, { width: 1024, height: 768 }]) {
  test.describe(`wide ${size.width}x${size.height}`, () => {
    test.use({ viewport: size, isMobile: false, hasTouch: false });

    test('the board uses the window; same order top to bottom; nothing overlaps or leaves the screen', async ({ page, request }) => {
      await openCrowded(page, request);
      const board = await box(page, 'battle-board');
      expect(board.width / size.width, 'board uses most of the width').toBeGreaterThan(0.65);

      const all = await Promise.all([...ZONES, 'turn-bar', 'menu', 'history-button'].map(async (id) => ({ id, r: await box(page, id) })));
      all.push({ id: 'history-panel', r: await box(page, 'history-panel') });
      for (const a of all) expect(inside(a.r, size), `${a.id} on screen`).toBe(true);
      const hits = all.flatMap((a, i) => all.slice(i + 1).filter((b) => overlaps(a.r, b.r)).map((b) => `${a.id} / ${b.id}`));
      expect(hits, 'overlapping zones').toEqual([]);

      // Top to bottom: opponent hand, Bench, Active; your Active, Bench, hand. An Active is never in a Bench's row.
      const column = await Promise.all(['opp-hand', 'opp-bench', 'opp-active', 'my-active', 'my-bench', 'my-hand'].map((id) => box(page, id)));
      column.slice(1).forEach((b, i) => expect(b.y, `row ${i + 1}`).toBeGreaterThanOrEqual(column[i].y + column[i].height - 1));
      const centres = column.map((b) => b.x + b.width / 2);
      for (const c of centres) expect(Math.abs(c - centres[3])).toBeLessThan(3);

      const card = (await boxes(page, '[data-testid="my-active"] .bt-card'))[0];
      expect(card.height / size.height, 'the Active is large').toBeGreaterThan(0.19);
      const hand = await boxes(page, '[data-testid="hand-card"] .bt-card');
      expect(hand).toHaveLength(10);
      for (const c of hand) expect(inside(c, size)).toBe(true);
      const step = hand[1].x - hand[0].x;
      expect(step / hand[0].width, 'hand spread more than on a phone').toBeGreaterThan(0.4); // phone: 0.27
    });

    test('card info opens in one steady place that covers nothing on the field', async ({ page, request }) => {
      await openCrowded(page, request);
      const field = await Promise.all(ZONES.map((id) => box(page, id)));
      const preview = page.getByTestId('hover-preview');
      const places: R[] = [];
      for (const sel of ['[data-testid="my-bench"] [data-pos="1"]', '[data-testid="opp-bench"] [data-pos="3"]', '[data-testid="my-active"]', '[data-testid="opp-active"]', '[data-testid="stadium"]', '[data-testid="hand-card"]']) {
        const b = (await page.locator(`${sel} .bt-card`).first().boundingBox())!;
        await page.mouse.move(2, 2);
        await page.mouse.move(b.x + Math.min(8, b.width / 2), b.y + b.height / 2);
        await expect(preview, sel).toBeVisible();
        places.push((await preview.boundingBox())!);
      }
      for (const p of places) {
        expect([p.x, p.y, p.width], 'same place every time').toEqual([places[0].x, places[0].y, places[0].width]);
        expect(inside(p, size)).toBe(true);
        expect(field.filter((z) => overlaps(p, z))).toEqual([]);
      }
      expect(places[0].width, 'readable').toBeGreaterThanOrEqual(190);
    });
  });
}

for (const size of [{ width: 1000, height: 600 }, { width: 900, height: 675 }, { width: 1024, height: 768 }, { width: 1280, height: 720 }, { width: 1366, height: 1024 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
  test.describe(`left strip ${size.width}x${size.height}`, () => {
    test.use({ viewport: size, isMobile: false, hasTouch: false });

    test("a resting mouse never hides the opponent's play, and the turn text fits its bar", async ({ page, request }) => {
      await openCrowded(page, request);
      await page.waitForLoadState('networkidle');
      const active = (await page.locator('[data-testid="my-active"] .bt-card').first().boundingBox())!;
      await page.mouse.move(active.x + active.width / 2, active.y + active.height / 2);
      await expect(page.getByTestId('hover-preview')).toBeVisible();
      await page.evaluate(async () => {
        const { useGameStore } = await import('/src/game/store.ts');
        const v = useGameStore.getState().view!;
        const result = ["P2's Umbreon ex used Darkness Fang for 100 (+20 weakness).", "P1's Team Rocket's Mr. Mime was Knocked Out.", 'P2 scored 1 (2/3).', "P2's Umbreon ex took 10 from poison."];
        const play = { ...v.actions[v.actions.length - 1], player: 1, kind: 'attack', card: v.players[1].active!.card, target: null, flips: [], result };
        useGameStore.setState({ view: { ...v, turn: 10, active: 1, actions: [...v.actions, play] } as typeof v });
      });
      const line = page.getByTestId('bot-line');
      await expect(line).toContainText('from poison', { timeout: 5000 });
      await expect(page.getByTestId('hover-preview')).toBeVisible();
      const [caption, preview] = await Promise.all([line.boundingBox(), page.getByTestId('hover-preview').boundingBox()]);
      expect(overlaps(caption!, preview!), 'card info over the caption').toBe(false);
      expect(inside(preview!, size)).toBe(true);
      expect(inside(caption!, size), 'caption on screen').toBe(true);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/strip-${size.width}.png` });

      const bar = page.getByTestId('turn-bar');
      await expect(bar).toContainText('Turn 10');
      const spill = await bar.evaluate((el) => el.lastElementChild!.getBoundingClientRect().right - el.getBoundingClientRect().right);
      expect(spill, 'turn text past the end of its bar').toBeLessThanOrEqual(-4);
    });
  });
}

test.describe('phone positions are unchanged', () => {
  test('390x844: zones sit on the 390 grid', async ({ page, request }) => {
    await openCrowded(page, request);
    const at = async (id: string) => { const b = await box(page, id); return [Math.round(b.x), Math.round(b.y)]; };
    expect(await box(page, 'battle-board')).toEqual({ x: 0, y: 0, width: 390, height: 844 });
    expect(await at('opp-bench')).toEqual([76, 124]);
    expect(await at('opp-active')).toEqual([141, 240]);
    expect(await at('my-active')).toEqual([141, 440]);
    expect(await at('my-bench')).toEqual([76, 604]);
    expect(await at('my-hand')).toEqual([36, 722]);
  });
});

test('answer buttons leave the Bench and its HP readable at 1280x720', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openCrowded(page, request);
  await page.route('**/api/state', async (route) => {
    const body = await (await route.fetch()).json();
    body.pending = { player: 0, kind: 'choice', title: 'Choose a Pokémon', labels: ['Heatran', 'Torkoal', 'Entei ex'] };
    body.players[0].legalMoves = [0, 1, 2].map((index) => ({ type: 'ChooseOption', index }));
    await route.fulfill({ json: body });
  });
  await page.reload();
  await expect(page.getByTestId('choice-button')).toHaveCount(3);
  const bench = await boxes(page, '[data-testid="my-bench"] :is(.bt-card, .bt-hp)');
  for (const b of await boxes(page, '[data-testid="choice-button"]')) expect(bench.filter((c) => overlaps(b, c))).toEqual([]);
});

test('press and hold zooms every kind of visible card: hand, Actives, both Benches, Stadium', async ({ page, request }) => {
  await openCrowded(page, request);
  for (const sel of ['[data-testid="hand-card"]', '[data-testid="my-active"]', '[data-testid="opp-active"]', '[data-testid="my-bench"] [data-pos="1"]', '[data-testid="opp-bench"] [data-pos="1"]', '[data-testid="stadium"]']) {
    const b = (await page.locator(`${sel} .bt-card`).last().boundingBox())!; // the last hand card is the uncovered one
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await expect(page.getByTestId('card-zoom'), sel).toBeVisible({ timeout: 1500 });
    await page.mouse.up();
    await expect(page.getByTestId('card-zoom'), sel).toHaveCount(0);
  }
});

test('press and hold a card in the History log zooms it', async ({ page, request }) => {
  await openCrowded(page, request);
  await page.getByTestId('history-button').click();
  const row = page.locator('[data-testid="history-entry"]:has(img)').first();
  const b = (await row.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await expect(page.getByTestId('card-zoom')).toBeVisible({ timeout: 1500 });
  await page.mouse.up();
  await expect(page.getByTestId('card-zoom')).toHaveCount(0);
});
