import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

// One battle layout at every window size (Actives face each other, each Bench behind its Active), and
// a mouse hover previews every visible card without a click, without ever blocking a tap.

type Move = { type: string; player: number; [k: string]: unknown };
type Mon = { card: { id: string; name: string } } | null;
type View = {
  phase: string;
  active: number;
  pending: { player: number; kind: string } | null;
  players: { hand: { id: string; name: string; stage: string }[]; bench: Mon[]; active: Mon; legalMoves: Move[] }[];
};

const BOT = ['A3-005', 'A4-101', 'A1-065', 'A3b-044', 'B1a-044', 'A2b-063', 'A1-155', 'A1-218', 'B4-031', 'A3-145', 'A3-005', 'A1-010', 'B1-123', 'P-A-006', 'B2-047', 'A4-122', 'A4-101', 'A1-010', 'A4-122', 'A1-065'];

async function post(api: APIRequestContext, url: string, data?: object): Promise<View> {
  const body = await (await api.post(url, data ? { data } : undefined)).json();
  return body.state ?? body;
}

// Same game as choice-overlay.spec.ts: stops on your "Choose your new Active" with a full Bench.
async function toPromotion(api: APIRequestContext): Promise<View> {
  const start = await post(api, '/api/new', { seed: 1, bot: BOT, preset: 'fire' });
  const basics = start.players[0].hand.filter((c) => c.stage === 'Basic');
  await post(api, '/api/move', { type: 'SetupActive', player: 0, cardId: basics[0].id });
  for (let i = 1; i < basics.length && i <= 3; i++) await post(api, '/api/move', { type: 'SetupBench', player: 0, cardId: basics[i].id, slot: i - 1 });
  await post(api, '/api/move', { type: 'SetupReady', player: 0 });
  for (let i = 0; i < 6 && (await post(api, '/api/bot')).phase === 'setup'; i++);
  let v = await (await api.get('/api/state')).json() as View;
  for (let i = 0; i < 200; i++) {
    if (v.phase !== 'main') break;
    if (v.pending?.player === 0 && v.pending.kind === 'new_active') return v;
    const actor = v.pending ? v.pending.player : v.active;
    if (actor !== 0) v = await post(api, '/api/bot');
    else v = await post(api, '/api/move', v.players[0].legalMoves.find((m) => m.type === 'PlayBasic') ?? { type: 'EndTurn', player: 0 });
  }
  throw new Error('never reached a promotion');
}

const box = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())!;
const open = async (page: Page) => {
  await page.goto('/?battle');
  await expect(page.getByTestId('battle-board')).toBeVisible();
  await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 3000 });
};

const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 800 }, { width: 1920, height: 1080 }];
for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size, isMobile: size.width < 600, hasTouch: size.width < 600 });

    test('each Bench sits behind its Active, board centred, nothing scrolls', async ({ page, request }) => {
      await toPromotion(request);
      await open(page);
      const [oa, ob, ma, mb, board] = await Promise.all(['opp-active', 'opp-bench', 'my-active', 'my-bench', 'battle-board'].map((id) => box(page, `[data-testid="${id}"]`)));
      expect(ob.y + ob.height, 'opp Bench above opp Active').toBeLessThanOrEqual(oa.y + 2);
      expect(mb.y, 'my Bench below my Active').toBeGreaterThanOrEqual(ma.y + ma.height - 2);
      for (const [bench, active] of [[ob, oa], [mb, ma]]) expect(Math.abs(bench.x + bench.width / 2 - (active.x + active.width / 2))).toBeLessThan(40);
      expect(Math.abs(oa.x - ma.x)).toBeLessThan(2);
      // centred in the window, or in what the docked History column leaves of it
      const log = (await page.getByTestId('history-panel').count()) ? await page.getByTestId('history-panel').boundingBox() : null;
      const room = log ? log.x - 16 : size.width;
      expect(Math.abs(board.x + board.width / 2 - room / 2)).toBeLessThan(2);
      expect(board.height).toBeLessThanOrEqual(size.height + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await page.waitForFunction(() => [...document.images].every((i) => i.complete));
      await page.screenshot({ path: `verify-evidence/readable/${size.width}x${size.height}.png` });
    });
  });
}

test.describe('mouse hover preview', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  async function previewAt(page: Page, target: string, name?: string) {
    const el = page.locator(target).first();
    await el.scrollIntoViewIfNeeded();
    const b = (await el.boundingBox())!;
    await page.mouse.move(b.x + Math.min(12, b.width / 2), b.y + b.height / 2);
    const preview = page.getByTestId('hover-preview');
    await expect(preview).toBeVisible();
    if (name) await expect(preview.locator('img, .bt-card-name').first()).toHaveAttribute('alt', name).catch(async () => expect(preview).toContainText(name));
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.screenshot({ path: `verify-evidence/readable/hover-${target.includes('opp-bench') ? 'enemy-bench' : target.includes('opp-active') ? 'enemy-active' : target.includes('my-hand') ? 'hand' : 'my-bench'}.png` });
    const p = (await preview.boundingBox())!;
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.x + p.width).toBeLessThanOrEqual(1280);
    expect(p.y + p.height).toBeLessThanOrEqual(800);
    expect(p.width, 'large').toBeGreaterThan(b.width * 1.5);
    const overlap = p.x < b.x + b.width && b.x < p.x + p.width && p.y < b.y + b.height && b.y < p.y + p.height;
    expect(overlap, 'preview must not cover the hovered card').toBe(false);
    expect(await preview.evaluate((n) => getComputedStyle(n).pointerEvents)).toBe('none');
    await page.mouse.move(2, 2);
    await expect(preview).toBeHidden();
  }

  test('friendly Bench, enemy Active, enemy Bench and a hand card each preview on hover', async ({ page, request }) => {
    const v = await toPromotion(request);
    await open(page);
    const mine = v.players[0].bench.findIndex(Boolean);
    const theirs = v.players[1].bench.findIndex(Boolean);
    expect(theirs, 'the bot has a Bench card').toBeGreaterThanOrEqual(0);
    await previewAt(page, `[data-testid="my-bench"] [data-pos="${mine + 1}"] .bt-card`, v.players[0].bench[mine]!.card.name);
    await previewAt(page, '[data-testid="opp-active"] .bt-card', v.players[1].active!.card.name);
    await previewAt(page, `[data-testid="opp-bench"] [data-pos="${theirs + 1}"] .bt-card`, v.players[1].bench[theirs]!.card.name);
    await previewAt(page, '[data-testid="my-hand"] [data-testid="hand-card"] .bt-card', v.players[0].hand[0].name);
    await page.mouse.move(2, 2);
    await page.mouse.move(640, 5);
    const backs = page.getByTestId('opp-hand').locator('.bt-back').first();
    const bb = (await backs.boundingBox())!;
    await page.mouse.move(bb.x + 5, bb.y + 5);
    await expect(page.getByTestId('hover-preview'), 'no peek at the enemy hand').toBeHidden();
  });

  test('hover then tap on a lit choice makes only the choice', async ({ page, request }) => {
    const v = await toPromotion(request);
    await open(page);
    const options = v.players[0].legalMoves.filter((m) => m.type === 'ChooseNewActive');
    const pick = options[0].benchIndex as number;
    const chosen = v.players[0].bench[pick]!.card.name;
    const slot = page.getByTestId('my-bench').locator(`[data-pos="${pick + 1}"]`);
    const b = (await slot.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await expect(page.getByTestId('hover-preview')).toBeVisible();
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.getByTestId('choice-dim')).toHaveCount(0);
    await expect(page.getByTestId('active-sheet'), 'the tap must not also open the card').toHaveCount(0);
    await expect(page.getByTestId('my-active').locator('[title]').first()).toHaveAttribute('title', chosen);
  });
});

test.describe('ex sheen', () => {
test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
test('an ex card in hand sweeps on hover and not at rest; reduced motion turns it off', async ({ page, request }) => {
  const v = await toPromotion(request);
  await post(request, '/api/move', v.players[0].legalMoves.find((m) => m.type === 'ChooseNewActive')!); // no dim over the hand
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  const ex = page.locator('[data-testid="hand-card"] .bt-card[data-ex]').first();
  await expect(ex).toBeVisible();
  const sheen = () => ex.evaluate((el) => getComputedStyle(el, '::after').animationName);
  expect(await sheen()).not.toBe('card-sheen');
  const b = (await ex.boundingBox())!;
  await page.mouse.move(b.x + 10, b.y + b.height / 2);
  await expect.poll(sheen).toBe('card-sheen');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(sheen).not.toBe('card-sheen');
});
});
