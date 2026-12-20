import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

// The board traps (CLAUDE.md), after the Playmat v2 restyle (#150):
//  1. every card face on the board can be held to zoom (Active, Bench, opponent's, hand, Stadium);
//  2. a tap on a lit choice slot makes the choice and never also opens that slot's card.
// There is no discard viewer on the board (the discard pile is a count), so it has no card face to zoom.

type Card = { id: string; name: string; stage: string };
type Move = { type: string; player: number; [k: string]: unknown };
type Mon = { card: Card } | null;
type View = {
  phase: string;
  active: number;
  pending: { player: number; kind: string } | null;
  stadium?: Card | null;
  players: { hand: Card[]; bench: Mon[]; active: Mon; legalMoves: Move[] }[];
};

const STADIUM = 'B2-153'; // Training Area
const DECK = ['A1-211', 'A1-202', 'B4-015', 'B4-112', 'A3-044', 'A2-112', 'A1-150', 'B4-036', STADIUM, 'A4b-373'].flatMap((id) => [id, id]);
// Pinned so draft-pool changes can't shift the bot's deck.
const BOT = ['A1-211', 'A1-202', 'B4-015', 'B4-112', 'A3-044', 'A2-112', 'A1-150', 'B4-036', 'P-A-001', 'A4b-373'].flatMap((id) => [id, id]);
const PROMOTE_BOT = ['A3-005', 'A4-101', 'A1-065', 'A3b-044', 'B1a-044', 'A2b-063', 'A1-155', 'A1-218', 'B4-031', 'A3-145', 'A3-005', 'A1-010', 'B1-123', 'P-A-006', 'B2-047', 'A4-122', 'A4-101', 'A1-010', 'A4-122', 'A1-065'];

async function post(api: APIRequestContext, url: string, data?: object): Promise<View> {
  const res = await api.post(url, data ? { data } : undefined);
  const body = await res.json();
  return body.state ?? body;
}
const actor = (v: View) => (v.pending ? v.pending.player : v.active);

// Ends your turns until Training Area is in hand, plays it, then benches a Basic if one is in hand.
async function toBoardWithEveryFace(api: APIRequestContext): Promise<View> {
  const start = await post(api, '/api/new', { seed: 5, you: DECK, bot: BOT });
  const basic = start.players[0].hand.find((c) => c.stage === 'Basic')!;
  await post(api, '/api/move', { type: 'SetupActive', player: 0, cardId: basic.id });
  await post(api, '/api/move', { type: 'SetupReady', player: 0 });
  let v = start;
  for (let i = 0; i < 6 && (v = await post(api, '/api/bot')).phase === 'setup'; i++);
  for (let turn = 0; turn < 8; turn++) {
    for (let i = 0; i < 40 && v.phase === 'main' && actor(v) !== 0; i++) v = await post(api, '/api/bot');
    if (v.players[0].hand.some((c) => c.id === STADIUM)) {
      v = await post(api, '/api/move', { type: 'PlayTrainer', player: 0, cardId: STADIUM });
      const bench = v.players[0].legalMoves.find((m) => m.type === 'PlayBasic');
      if (bench) v = await post(api, '/api/move', bench);
      if (v.stadium?.id === STADIUM) return v;
    }
    v = await post(api, '/api/move', { type: 'EndTurn', player: 0 });
  }
  throw new Error('Training Area never reached play');
}

// Holds the middle of `target` until the zoom opens; checks it shows `name`; releases.
async function holdZooms(page: Page, target: ReturnType<Page['locator']>, name: string) {
  const b = (await target.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  const zoom = page.getByTestId('card-zoom');
  await expect(zoom, `holding ${name}`).toBeVisible({ timeout: 1500 });
  await expect(zoom.locator('img')).toHaveAttribute('alt', name);
  await page.mouse.up();
  await expect(zoom).toHaveCount(0);
}

test('hold to zoom works on every card face: Active, Bench, opponent, hand, Stadium', async ({ page, request }) => {
  const v = await toBoardWithEveryFace(request);
  await page.goto('/?battle');
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 3000 });
  const [you, opp] = v.players;

  await holdZooms(page, page.getByTestId('my-active').locator('img').first(), you.active!.card.name);
  await holdZooms(page, page.getByTestId('opp-active').locator('img').first(), opp.active!.card.name);
  const benched = you.bench.findIndex(Boolean);
  expect(benched, 'a Pokémon on your Bench').toBeGreaterThanOrEqual(0);
  await holdZooms(page, page.getByTestId('my-bench').locator(`[data-pos="${benched + 1}"] img`), you.bench[benched]!.card.name);
  const oppBenched = opp.bench.findIndex(Boolean);
  if (oppBenched >= 0) await holdZooms(page, page.getByTestId('opp-bench').locator(`[data-pos="${oppBenched + 1}"] img`), opp.bench[oppBenched]!.card.name);
  await holdZooms(page, page.getByTestId('hand-card').first().locator('img'), you.hand[0].name);
  await holdZooms(page, page.getByTestId('stadium').locator('img'), v.stadium!.name);
});

test('a tap on a lit choice slot only makes the choice; it never opens that slot\'s card', async ({ page, request }) => {
  const start = await post(request, '/api/new', { seed: 1, bot: PROMOTE_BOT, preset: 'fire' });
  const basics = start.players[0].hand.filter((c) => c.stage === 'Basic');
  await post(request, '/api/move', { type: 'SetupActive', player: 0, cardId: basics[0].id });
  for (let i = 1; i < basics.length && i <= 3; i++) await post(request, '/api/move', { type: 'SetupBench', player: 0, cardId: basics[i].id, slot: i - 1 });
  await post(request, '/api/move', { type: 'SetupReady', player: 0 });
  let v = start;
  for (let i = 0; i < 6 && (v = await post(request, '/api/bot')).phase === 'setup'; i++);
  for (let i = 0; i < 200 && v.phase === 'main' && !(v.pending?.player === 0 && v.pending.kind === 'new_active'); i++) {
    if (actor(v) !== 0) v = await post(request, '/api/bot');
    else v = await post(request, '/api/move', v.players[0].legalMoves.find((m) => m.type === 'PlayBasic') ?? { type: 'EndTurn', player: 0 });
  }
  const options = v.players[0].legalMoves.filter((m) => m.type === 'ChooseNewActive');
  expect(options.length).toBeGreaterThan(1);

  await page.goto('/?battle');
  await expect(page.getByTestId('choice-prompt')).toBeVisible();
  const pick = options[0].benchIndex as number;
  await page.getByTestId('my-bench').locator(`[data-pos="${pick + 1}"]`).click();
  await expect(page.getByTestId('choice-dim')).toHaveCount(0);
  await expect(page.getByTestId('my-active').locator('[title]').first()).toHaveAttribute('title', v.players[0].bench[pick]!.card.name);
  await expect(page.getByTestId('active-sheet')).toHaveCount(0);
});

// Owner (2026-12-19): nothing on the board shines on its own; only ex / Mega ex cards sweep, on hover, and not under reduced motion.
test('no card or button shines at rest; an ex card sweeps on hover only', async ({ page, request }) => {
  await toBoardWithEveryFace(request);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?battle');
  await expect(page.getByTestId('battle-board')).toBeVisible();
  const sheen = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el, '::after').animationName);
  for (const sel of ['[data-testid="my-active"] .bt-card', '[data-testid="hand-card"] .bt-card', '[data-testid="stadium"] .bt-card', '.bt-endturn']) expect(await sheen(sel), sel).not.toBe('card-sheen');
  const ex = page.locator('[data-testid="hand-card"] .bt-card[data-ex]').first();
  // The ex-on-hover sweep itself is driven in battle-readable.spec.ts (a hand with an ex card); here: none at rest.
  for (const name of await page.locator('[data-testid="hand-card"] .bt-card[data-ex]').evaluateAll((els) => els.map((e) => getComputedStyle(e, '::after').animationName))) expect(name).not.toBe('card-sheen');
});

// The Stadium and an attached Tool preview on hover, like every other face on the board.
test.describe('hover previews for the Stadium and a Tool', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('hovering the Stadium, and a Tool on a Pokémon, previews that card', async ({ page, request }) => {
    const v = await toBoardWithEveryFace(request);
    const tool = { id: 'A2-147', name: 'Giant Cape', image: 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A2/A2_147_EN_SM.webp', stage: '', isEx: false };
    await page.route('**/api/state', async (route) => {
      const body = await (await route.fetch()).json();
      body.players[0].active.tool = tool; // the one thing not reachable in a real game here: a Tool in play
      await route.fulfill({ json: body });
    });
    await page.goto('/?battle');
    await expect(page.getByTestId('battle-board')).toBeVisible();
    await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 3000 });
    const preview = page.getByTestId('hover-preview');

    const st = (await page.getByTestId('stadium').locator('img').boundingBox())!;
    await page.mouse.move(st.x + st.width / 2, st.y + st.height / 2);
    await expect(preview.locator('img')).toHaveAttribute('alt', v.stadium!.name);
    await page.mouse.move(2, 2);
    await expect(preview).toBeHidden();

    const t = page.getByTestId('my-active').locator('[title^="Tool"]').first();
    await expect(t).toBeVisible();
    const tb = (await t.boundingBox())!;
    await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
    await expect(preview.locator('img')).toHaveAttribute('alt', 'Giant Cape');
  });
});
