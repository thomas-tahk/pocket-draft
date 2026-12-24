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

type FullView = View & { stadium?: unknown; players: (View['players'][number] & { energyZone: string; energyUsed: boolean; deckCount: number })[] };
const SQUIRTLE_BOT = ['A1-053', 'A1-054', 'A1-057', 'A1-058', 'A1-059', 'A1-074', 'A1-062', 'A1-064', 'A1-066', 'A1-068'].flatMap((id) => [id, id]);

// Fresh game, set up with one Active, stopped on your first turn. Seed 7 is a game where the bot's Squirtle
// evolves to Wartortle on its first turn (found by scanning seeds against the real engine).
async function atFirstTurn(api: APIRequestContext, seed: number, bot: string[]): Promise<FullView> {
  const start = await post(api, '/api/new', { seed, bot, botEnergy: ['Water'], preset: 'fire' });
  const basic = start.players[0].hand.find((c) => c.stage === 'Basic')!;
  await post(api, '/api/move', { type: 'SetupActive', player: 0, cardId: basic.id });
  await post(api, '/api/move', { type: 'SetupReady', player: 0 });
  for (let i = 0; i < 6 && (await post(api, '/api/bot')).phase === 'setup'; i++);
  let v = (await (await api.get('/api/state')).json()) as FullView;
  for (let i = 0; i < 60 && v.phase === 'main' && (v.pending ? v.pending.player : v.active) !== 0; i++) v = (await post(api, '/api/bot')) as FullView;
  return v;
}

// A turn of yours with an Energy still in the zone.
async function toEnergyTurn(api: APIRequestContext): Promise<FullView> {
  let v = await atFirstTurn(api, 3, BOT);
  for (let i = 0; i < 12 && !(v.players[0].energyZone && !v.players[0].energyUsed); i++) {
    v = (await post(api, '/api/move', { type: 'EndTurn', player: 0 })) as FullView;
    for (let k = 0; k < 60 && v.phase === 'main' && (v.pending ? v.pending.player : v.active) !== 0; k++) v = (await post(api, '/api/bot')) as FullView;
  }
  return v;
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

test.describe('hover keeps up with the board', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  const hoverOppActive = async (page: Page) => {
    const b = (await page.locator('[data-testid="opp-active"] .bt-card').first().boundingBox())!;
    await page.mouse.move(b.x + 12, b.y + b.height / 2);
    return page.getByTestId('hover-preview');
  };

  test('a still mouse on the enemy Active follows its evolution', async ({ page, request }) => {
    const v = await atFirstTurn(request, 7, SQUIRTLE_BOT);
    // seed 7: the bot's Squirtle evolves into Wartortle on its next turn
    expect(v.players[1].active!.card.name).toBe('Squirtle');
    await open(page);
    const preview = await hoverOppActive(page);
    await expect(preview.locator('img')).toHaveAttribute('alt', 'Squirtle');
    await page.getByRole('button', { name: 'End Turn' }).focus();
    await page.keyboard.press('Enter'); // keyboard, so the mouse never moves
    if (await page.getByTestId('confirm-ok').isVisible().catch(() => false)) { await page.getByTestId('confirm-ok').focus(); await page.keyboard.press('Enter'); }
    await expect(page.getByTestId('opp-active').locator('[title="Wartortle"]').first()).toBeVisible({ timeout: 20_000 });
    await expect(preview.locator('img'), 'preview follows the new card').toHaveAttribute('alt', 'Wartortle');
  });

  test('no preview sits on the end screen', async ({ page, request }) => {
    await atFirstTurn(request, 7, SQUIRTLE_BOT);
    await open(page);
    await hoverOppActive(page);
    await expect(page.getByTestId('hover-preview')).toBeVisible();
    await page.getByTestId('menu').click();
    await page.getByTestId('menu-concede').click();
    await page.getByTestId('confirm-ok').click();
    await expect(page.getByTestId('end-result')).toBeVisible();
    await expect(page.getByTestId('hover-preview')).toHaveCount(0);
  });

  test('hover works while choosing an Energy target by tap', async ({ page, request }) => {
    await toEnergyTurn(request);
    await open(page);
    const zone = (await page.locator('[data-pick="energy"]').first().boundingBox())!;
    await page.mouse.click(zone.x + zone.width / 2, zone.y + zone.height / 2);
    await hoverOppActive(page);
    await expect(page.getByTestId('hover-preview')).toBeVisible();
    await page.screenshot({ path: 'verify-evidence/readable/hover-energy-target-1280.png' });
  });

  test('the enemy Active preview sits in the side space and covers no card, the heading or End Turn', async ({ page, request }) => {
    await toPromotion(request);
    await open(page);
    const preview = await hoverOppActive(page);
    await expect(preview).toBeVisible();
    const p = (await preview.boundingBox())!;
    const hit = (b: { x: number; y: number; width: number; height: number }) => p.x < b.x + b.width && b.x < p.x + p.width && p.y < b.y + b.height && b.y < p.y + p.height;
    for (const card of await page.locator('[data-testid="battle-board"] .bt-card').all()) expect(hit((await card.boundingBox())!), 'off the field').toBe(false);
    expect(hit((await page.getByTestId('choice-prompt').boundingBox())!)).toBe(false);
    expect(hit((await page.locator('.bt-endturn').boundingBox())!)).toBe(false);
  });

  for (const width of [390, 500, 700]) {
    test(`at ${width} wide the preview is readable and leaves the hovered card visible`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 844 });
      await toPromotion(request);
      await open(page);
      for (const [name, sel] of [['opp-active', '[data-testid="opp-active"] .bt-card'], ['my-bench', '[data-testid="my-bench"] .bt-card:not(.bt-slot-empty)']]) {
        const b = (await page.locator(sel).first().boundingBox())!;
        await page.mouse.move(b.x + 10, b.y + b.height / 2);
        const p = (await page.getByTestId('hover-preview').boundingBox())!;
        expect(p.width, sel).toBeGreaterThanOrEqual(215);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x + p.width).toBeLessThanOrEqual(width + 1);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y + p.height).toBeLessThanOrEqual(845);
        // The hovered card stays fully visible, except the opponent's Active in a phone window during a choice: there is
        // no room for it and the choice's heading and options, which must stay visible, so at least 45% of it shows.
        const ox = Math.max(0, Math.min(p.x + p.width, b.x + b.width) - Math.max(p.x, b.x));
        const oy = Math.max(0, Math.min(p.y + p.height, b.y + b.height) - Math.max(p.y, b.y));
        const visible = 1 - (ox * oy) / (b.width * b.height);
        expect(visible, `${sel} still showing`).toBeGreaterThanOrEqual(name === 'opp-active' && width < 700 ? 0.45 : 1);
        await page.screenshot({ path: `verify-evidence/readable/hover-${name}-choice-${width}.png` });
        await page.mouse.move(2, 2);
      }
    });
  }
});

test.describe('hover text says what the engine does', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  const title = (page: Page, sel: string) => page.locator(sel).first().getAttribute('title');

  test('Energy Zone and deck text follow whose turn it is', async ({ page, request }) => {
    await toEnergyTurn(request);
    await open(page);
    const mine = await title(page, '[data-testid="my-energy"] [data-testid="energy-current"]');
    expect(mine).toMatch(/Your Energy Zone: \w+ Energy to attach this turn/);
    expect(mine).toContain('start of your next turn');
    const theirs = await title(page, '[data-testid="opp-energy"] [data-testid="energy-current"]');
    expect(theirs).not.toContain('to attach this turn');
    expect(theirs).toContain("Opponent's Energy Zone");
    expect(theirs).toContain('their next turn');
    expect(await page.getByTestId('my-energy').getByRole('group').getAttribute('aria-label'), 'accessible name carries the same detail').toBe(mine);
    const oppDeck = await title(page, '[data-testid="opp-deck"] .bt-pile');
    expect(oppDeck).toMatch(/^Opponent's deck: \d+ cards? left\. They draw one at the start of their turn/);
    expect(oppDeck).toContain('10 cards');
    expect(await title(page, '[data-testid="my-deck"] .bt-pile')).toMatch(/^Your deck: \d+ cards? left\. You draw one at the start of your turn/);
  });

  test('an empty deck says so and promises no draw; End Turn explains itself during your own choice', async ({ page, request }) => {
    await toPromotion(request);
    await page.route('**/api/state', async (route) => {
      const body = await (await route.fetch()).json();
      body.players[1].deckCount = 0;
      await route.fulfill({ json: body });
    });
    await open(page);
    expect(await title(page, '[data-testid="opp-deck"] .bt-pile')).toBe("Opponent's deck: empty");
    await expect(page.locator('.bt-endturn')).toBeDisabled();
    expect(await title(page, '.bt-endturn')).toBe('Answer the choice first');
  });
});

test.describe('condition markers', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('all five show with engine-true text; three at once still fit the card at 390', async ({ page, request }) => {
    await atFirstTurn(request, 7, SQUIRTLE_BOT);
    await page.route('**/api/state', async (route) => {
      const body = await (await route.fetch()).json();
      Object.assign(body.players[0].active, { poisoned: true, burned: true, confused: true }); // Poison + Burn + the special slot
      Object.assign(body.players[1].active, { asleep: true });
      Object.assign(body.players[0].bench.find(Boolean) ?? {}, {});
      await route.fulfill({ json: body });
    });
    await open(page);
    const chips = page.getByTestId('my-active').getByTestId('status');
    await expect(chips).toHaveCount(3);
    await page.screenshot({ path: 'verify-evidence/readable/conditions-round3-390x844.png' });
    const card = (await page.locator('[data-testid="my-active"] .bt-card').first().boundingBox())!;
    const hp = (await page.getByTestId('my-active').locator('.bt-hp').first().boundingBox().catch(() => null));
    const boxes = await chips.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
    for (const [i, b] of boxes.entries()) {
      expect(b.x, `chip ${i}`).toBeGreaterThanOrEqual(card.x - 1);
      expect(b.x + b.width).toBeLessThanOrEqual(card.x + card.width + 1);
      expect(b.y + b.height).toBeLessThanOrEqual(card.y + card.height + 1);
      if (hp) expect(b.x + b.width <= hp.x || b.y + b.height <= hp.y || b.y >= hp.y + hp.height, `chip ${i} clear of HP`).toBe(true);
      if (i) expect(b.y, 'stacked, not overlapping').toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].height - 1);
    }
    const t = async (loc: ReturnType<Page['locator']>) => [await loc.getAttribute('title'), await loc.getAttribute('aria-label')];
    for (const [kind, text] of [['poisoned', /10 damage between turns/], ['burned', /20 damage.*coin flip.*heads cures/], ['confused', /flip a coin when it attacks; tails, the attack fails/]] as const) {
      const [title, aria] = await t(chips.and(page.locator(`[data-status="${kind}"]`)));
      expect(title).toMatch(text);
      expect(aria).toBe(title);
    }
    const sleep = page.getByTestId('opp-active').locator('[data-status="asleep"]');
    await expect(sleep).toHaveAttribute('title', /can't attack or retreat.*heads wakes it up/);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.screenshot({ path: 'verify-evidence/readable/conditions-390x844.png' });
  });
});

test('the board re-centres when the docked History closes', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await toPromotion(request);
  await open(page);
  const centre = async () => { const b = (await page.getByTestId('battle-board').boundingBox())!; return b.x + b.width / 2; };
  await expect(page.getByTestId('history-panel')).toBeVisible();
  const log = (await page.getByTestId('history-panel').boundingBox())!;
  expect(Math.abs((await centre()) - (log.x - 16) / 2)).toBeLessThan(2);
  await page.getByTestId('history-close').click();
  await expect(page.getByTestId('history-panel')).toHaveCount(0);
  await expect.poll(async () => Math.abs((await centre()) - 640)).toBeLessThan(2);
});

// Evidence shots with real card art: several conditions on one Pokémon, an enemy Active hover, a hover while choosing an Energy target.
for (const size of SIZES) {
  test.describe(`evidence ${size.width}x${size.height}`, () => {
    test.use({ viewport: size, isMobile: false, hasTouch: false });
    test('conditions, enemy hover, hover during Energy target choice', async ({ page, request }) => {
      await toEnergyTurn(request);
      await page.route('**/api/state', async (route) => {
        const body = await (await route.fetch()).json();
        Object.assign(body.players[0].active, { poisoned: true, burned: true, confused: true });
        Object.assign(body.players[1].active, { asleep: true });
        await route.fulfill({ json: body });
      });
      await open(page);
      const shot = async (name: string) => { await page.waitForFunction(() => [...document.images].every((i) => i.complete)); await page.screenshot({ path: `verify-evidence/readable/${name}-${size.width}x${size.height}.png` }); };
      await shot('conditions');
      const o = (await page.locator('[data-testid="opp-active"] .bt-card').first().boundingBox())!;
      await page.mouse.move(o.x + 12, o.y + o.height / 2);
      await expect(page.getByTestId('hover-preview')).toBeVisible();
      await shot('enemy-hover');
      await page.mouse.move(2, 2);
      const z = (await page.locator('[data-pick="energy"]').first().boundingBox())!;
      await page.mouse.click(z.x + z.width / 2, z.y + z.height / 2);
      await page.mouse.move(o.x + 12, o.y + o.height / 2);
      await expect(page.getByTestId('hover-preview')).toBeVisible();
      await shot('energy-target-hover');
    });
  });
}

// ---- round 3 ----

const ACTIVE_BOT = ['A1-211', 'A1-202', 'B4-015', 'B4-112', 'A3-044', 'A2-112', 'A1-150', 'B4-036', 'P-A-001', 'A4b-373'].flatMap((id) => [id, id]);

// Seed 7 as in active-card.spec.ts: Entei ex Active, Heatran on the Bench, Fire on the Active, so Retreat is legal.
async function toRetreatTurn(api: APIRequestContext) {
  const post7 = (url: string, data?: object) => post(api, url, data);
  const botTurn = async () => { for (let i = 0; i < 40; i++) { const v = await post7('/api/bot'); if (v.phase !== 'main' || (v.pending ? v.pending.player : v.active) === 0) return; } };
  await post7('/api/new', { seed: 7, bot: ACTIVE_BOT, preset: 'fire' });
  await post7('/api/move', { type: 'SetupActive', player: 0, cardId: 'B2a-126' });
  await post7('/api/move', { type: 'SetupBench', player: 0, cardId: 'A4b-076', slot: 0 });
  await post7('/api/move', { type: 'SetupReady', player: 0 });
  for (let i = 0; i < 6 && (await post7('/api/bot')).phase === 'setup'; i++);
  await botTurn();
  await post7('/api/move', { type: 'AttachEnergy', player: 0, target: 0 });
  await post7('/api/move', { type: 'EndTurn', player: 0 });
  await botTurn();
  await post7('/api/move', { type: 'AttachEnergy', player: 0, target: 0 });
}

const centre = async (page: Page, sel: string) => { const b = (await page.locator(sel).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; };
const hitsAny = (p: { x: number; y: number; width: number; height: number }, others: { x: number; y: number; width: number; height: number }[]) =>
  others.some((b) => p.x < b.x + b.width && b.x < p.x + p.width && p.y < b.y + b.height && b.y < p.y + p.height);

test.describe('round 3: hover follows animation, hides under controls, keeps choices visible', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('with motion on, a still mouse on your Bench slot follows Retreat to the card that lands there', async ({ page, request }) => {
    await toRetreatTurn(request);
    await page.emulateMedia({ reducedMotion: 'no-preference' }); // Playwright has no such test option; the suite default is reduced
    await page.addInitScript(() => { // count the app's own slides (motion.ts: ease-out), to prove they really ran
      const animate = Element.prototype.animate;
      (window as unknown as { slides: number }).slides = 0;
      Element.prototype.animate = function (this: Element, ...a: Parameters<Element['animate']>) { if ((a[1] as KeyframeAnimationOptions | undefined)?.easing === 'ease-out') (window as unknown as { slides: number }).slides++; return animate.apply(this, a); };
    });
    await open(page);
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: no-preference)').matches), 'motion is really on').toBe(true);
    await page.getByTestId('active-card').click();
    await page.getByTestId('active-sheet').getByTestId('sheet-retreat').click();
    const slot = page.getByTestId('my-bench').locator('[data-slot="left"]');
    const b = (await slot.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await expect(page.getByTestId('hover-preview').locator('img')).toHaveAttribute('alt', 'Heatran');
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); // the swap; the mouse now stays still
    // The cards slide into place after a swap; hold the slot's card away for a while so the look at the moment the
    // board changes sees it mid-slide, as a slow phone or a long animation would.
    await page.evaluate(() => { document.querySelector('[data-testid="my-bench"] [data-slot="left"]')!.animate([{ translate: '500px 0' }, { translate: '0 0' }], 900); });
    await expect.poll(() => page.evaluate(() => (window as unknown as { slides: number }).slides), 'the real slide ran').toBeGreaterThan(0);
    await expect(page.getByTestId('my-bench').locator('[data-slot="left"] img')).toHaveAttribute('alt', 'Entei ex');
    await expect(page.getByTestId('hover-preview').locator('img'), 'preview shows the card now under the mouse').toHaveAttribute('alt', 'Entei ex', { timeout: 5000 });
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('hover-preview').locator('img')).toHaveAttribute('alt', 'Entei ex');
  });

  test('the preview stays out of the docked History, whichever card is pointed at', async ({ page, request }) => {
    await page.setViewportSize({ width: 960, height: 640 }); // little room beside the board, so the log's column matters
    await toPromotion(request);
    await open(page);
    const log = (await page.getByTestId('history-panel').boundingBox())!;
    const preview = page.getByTestId('hover-preview');
    const cards = page.locator('[data-testid="battle-board"] [data-zoom]');
    const n = await cards.count();
    expect(n).toBeGreaterThan(3);
    for (let i = 0; i < n; i++) {
      const b = await cards.nth(i).boundingBox();
      if (!b) continue;
      await page.mouse.move(2, 2);
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      if (!(await preview.isVisible().catch(() => false))) continue;
      await expect(preview).toBeVisible();
      expect(hitsAny((await preview.boundingBox())!, [log]), `card ${i}: preview over the History log`).toBe(false);
    }
  });

  test('pressing a card hides the preview, and a drag keeps it hidden', async ({ page, request }) => {
    await toPromotion(request);
    await open(page);
    const c = await centre(page, '[data-testid="opp-active"] .bt-card');
    await page.mouse.move(c.x, c.y);
    await expect(page.getByTestId('hover-preview')).toBeVisible();
    await page.mouse.down();
    await expect(page.getByTestId('hover-preview')).toBeHidden();
    await page.mouse.move(c.x + 8, c.y + 8);
    await page.mouse.move(c.x + 16, c.y + 16);
    await expect(page.getByTestId('hover-preview')).toBeHidden();
    await page.mouse.up();
  });

  test('ending the battle with the mouse resting on a card leaves no preview on the end screen', async ({ page, request }) => {
    await atFirstTurn(request, 7, SQUIRTLE_BOT);
    await open(page);
    const c = await centre(page, '[data-testid="opp-active"] .bt-card');
    await page.mouse.move(c.x, c.y);
    await expect(page.getByTestId('hover-preview')).toBeVisible();
    for (const id of ['menu', 'menu-concede', 'confirm-ok']) { // keyboard only: the mouse stays on the card
      await page.getByTestId(id).focus();
      await page.keyboard.press('Enter');
    }
    await expect(page.getByTestId('end-result')).toBeVisible();
    await expect(page.getByTestId('hover-preview')).toHaveCount(0);
  });
});

test.describe('round 3: a choice stays visible', () => {
  for (const width of [390, 700]) {
    test(`at ${width} wide with a mouse, the preview leaves every lit option showing and clickable`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 844 });
      const v = await toPromotion(request);
      await open(page);
      const options = v.players[0].legalMoves.filter((m) => m.type === 'ChooseNewActive').map((m) => m.benchIndex as number);
      expect(options.length).toBeGreaterThan(1);
      const first = await centre(page, `[data-testid="my-bench"] [data-pos="${options[0] + 1}"]`);
      await page.mouse.move(first.x, first.y);
      const preview = page.getByTestId('hover-preview');
      await expect(preview).toBeVisible();
      const lit = await page.locator('.bt-lit[data-pickable="true"]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
      expect(lit.length).toBe(options.length);
      expect(hitsAny((await preview.boundingBox())!, lit), 'preview hides a lit option').toBe(false);
      await page.screenshot({ path: `verify-evidence/readable/bench-choice-hover-${width}.png` });
      const other = await centre(page, `[data-testid="my-bench"] [data-pos="${options[1] + 1}"]`);
      await page.mouse.click(other.x, other.y);
      await expect(page.getByTestId('choice-dim')).toHaveCount(0);
      await expect(page.getByTestId('my-active').locator('[title]').first()).toHaveAttribute('title', v.players[0].bench[options[1]]!.card.name);
    });
  }
});

test.describe('round 3: hover text on the other side of the turn', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  const title = (page: Page, sel: string) => page.locator(sel).first().getAttribute('title');

  test("on the opponent's turn your Energy Zone says it is left unattached, theirs says it can be attached", async ({ page, request }) => {
    await toEnergyTurn(request);
    await page.route('**/api/bot', () => new Promise(() => {})); // freeze the bot so its turn stays on screen
    await open(page);
    await page.locator('.bt-endturn').click();
    if (await page.getByTestId('confirm-ok').isVisible().catch(() => false)) await page.getByTestId('confirm-ok').click();
    await expect(page.locator('.bt-endturn')).toBeDisabled();
    expect(await title(page, '.bt-endturn')).toBe('Wait for your turn');
    expect(await title(page, '[data-testid="my-energy"] [data-testid="energy-current"]')).toMatch(/^Your Energy Zone: \w+ Energy, left unattached\. It is discarded at the start of your next turn\./);
    expect(await title(page, '[data-testid="opp-energy"] [data-testid="energy-current"]')).toMatch(/^Opponent's Energy Zone: \w+ Energy to attach this turn\. If left, it is discarded at the start of their next turn\./);
  });

  test('your own empty deck says so; End Turn says the opponent is choosing', async ({ page, request }) => {
    await toPromotion(request);
    await page.route('**/api/bot', () => new Promise(() => {}));
    await page.route('**/api/state', async (route) => {
      const body = await (await route.fetch()).json();
      body.players[0].deckCount = 0;
      body.pending = { player: 1, kind: 'new_active' };
      await route.fulfill({ json: body });
    });
    await open(page);
    expect(await title(page, '[data-testid="my-deck"] .bt-pile')).toBe('Your deck: empty');
    expect(await title(page, '.bt-endturn')).toBe('Waiting for the opponent to choose');
  });

  test('in setup the player going first is told Energy comes on their second turn; the other, their next', async ({ page, request }) => {
    const start = (await post(request, '/api/new', { seed: 5, bot: BOT, preset: 'fire' })) as View & { firstPlayer: number };
    await page.goto('/?battle');
    await expect(page.getByTestId('battle-board')).toBeVisible();
    const next = (zone: string) => page.locator(`[data-testid="${zone}"] [data-testid="energy-next"]`).first().getAttribute('title');
    const [first, second] = start.firstPlayer === 0 ? ['my-energy', 'opp-energy'] : ['opp-energy', 'my-energy'];
    expect(await next(first)).toMatch(/at the start of (your|their) second turn\./);
    expect(await next(second)).toMatch(/at the start of (your|their) next turn\./);
  });
});

test.describe('round 3: Paralyzed and the other markers', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('Paralyzed says when it ends; all five use full words, below the name and clear of HP', async ({ page, request }) => {
    await atFirstTurn(request, 7, SQUIRTLE_BOT);
    await page.route('**/api/state', async (route) => {
      const body = await (await route.fetch()).json();
      Object.assign(body.players[0].active, { paralyzed: true, paralyzedEndsThisTurn: true, poisoned: true, burned: true });
      Object.assign(body.players[1].active, { paralyzed: true, paralyzedEndsThisTurn: false });
      await route.fulfill({ json: body });
    });
    await open(page);
    const mine = page.getByTestId('my-active').getByTestId('status');
    await expect(mine).toHaveText(['Poisoned', 'Burned', 'Paralyzed']);
    await expect(page.getByTestId('my-active').locator('[data-status="paralyzed"]')).toHaveAttribute('title', "Paralyzed: can't attack or retreat. It wears off at the end of this turn");
    await expect(page.getByTestId('opp-active').locator('[data-status="paralyzed"]')).toHaveAttribute('title', "Paralyzed: can't attack or retreat. It wears off at the end of its owner's next turn");
    await expect(page.getByTestId('opp-active').locator('[data-status="paralyzed"]')).toHaveAttribute('aria-label', "Paralyzed: can't attack or retreat. It wears off at the end of its owner's next turn");
    await page.screenshot({ path: 'verify-evidence/readable/conditions-round3-390x844.png' });
    const card = (await page.locator('[data-testid="my-active"] .bt-card').first().boundingBox())!;
    const hp = (await page.getByTestId('my-active').getByTestId('hp').boundingBox())!;
    for (const b of await mine.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }))) {
      expect(b.y, 'below the name strip').toBeGreaterThanOrEqual(card.y + card.height * 0.1);
      expect(b.x + b.width, 'inside the card').toBeLessThanOrEqual(card.x + card.width);
      expect(hitsAny(b, [hp]), 'clear of HP').toBe(false);
    }
  });

  for (const [width, height] of [[700, 900], [1280, 800], [1920, 1080]]) {
    test(`three conditions at once at ${width} wide, for the screenshot`, async ({ page, request }) => {
      await page.setViewportSize({ width, height });
      await atFirstTurn(request, 7, SQUIRTLE_BOT);
      await page.route('**/api/state', async (route) => {
        const body = await (await route.fetch()).json();
        Object.assign(body.players[0].active, { paralyzed: true, poisoned: true, burned: true });
        Object.assign(body.players[1].active, { asleep: true, confused: true, poisoned: true });
        await route.fulfill({ json: body });
      });
      await open(page);
      await expect(page.getByTestId('my-active').getByTestId('status')).toHaveCount(3);
      await page.screenshot({ path: `verify-evidence/readable/conditions-round3-${width}x${height}.png` });
    });
  }

  test("the opponent's hand count sits on the cards it counts", async ({ page, request }) => {
    await toPromotion(request);
    await open(page);
    const backs = await page.getByTestId('opp-hand').locator('.bt-back').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right }; }));
    const count = (await page.getByTestId('opp-hand').locator('.bt-count').boundingBox())!;
    expect(backs.length).toBeGreaterThan(0);
    const last = backs.reduce((a, b) => (b.right > a.right ? b : a));
    const middle = count.x + count.width / 2;
    expect(middle, 'count sits on the last card, not in the empty space beside the fan').toBeGreaterThanOrEqual(last.left);
    expect(middle).toBeLessThanOrEqual(last.right);
  });
});

// ---- round 4 ----

const FOUR = [{ width: 390, height: 844 }, { width: 700, height: 900 }, { width: 1280, height: 800 }, { width: 1920, height: 1080 }];
type R = { x: number; y: number; width: number; height: number };
const rectsOf = (page: Page, sel: string) => page.locator(sel).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })) as Promise<R[]>;
const overlapsAny = (a: R, b: R) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// Owner 2026-12-24 (items 11, 12): on a wide window the preview has one steady place beside the field.
test.describe('round 4: where the preview opens', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  for (const [scene, bench] of [['a normal turn, the opponent Bench', 'opp-bench'], ['a choice open, your lit Bench', 'my-bench']] as const) for (const size of [FOUR[2], FOUR[3]]) {
    test(`${scene}: at ${size.width} wide the leftmost and rightmost cards open their preview in the same place, off the field and the log`, async ({ page, request }) => {
      await page.setViewportSize(size);
      if (bench === 'my-bench') await toPromotion(request); else await atFirstTurn(request, 7, SQUIRTLE_BOT);
      await open(page);
      const log = (await box(page, '[data-testid="history-panel"]'));
      const preview = page.getByTestId('hover-preview');
      const filled = await rectsOf(page, `[data-testid="${bench}"] .bt-card:not(.bt-slot-empty)`);
      expect(filled.length).toBeGreaterThan(1);
      const bySide = filled.sort((p, q) => p.x - q.x);
      const places: R[] = [];
      for (const [slot, c] of [['left', bySide[0]], ['right', bySide[bySide.length - 1]]] as const) {
        await page.mouse.move(2, 2);
        await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
        await expect(preview).toBeVisible();
        const p = (await preview.boundingBox())!;
        places.push(p);
        expect(overlapsAny(p, log), `${slot} card: preview over the log`).toBe(false);
        for (const card of await rectsOf(page, '[data-testid="battle-board"] .bt-card')) expect(overlapsAny(p, card), `${slot} card: preview over the field`).toBe(false);
        await page.screenshot({ path: `verify-evidence/readable/hover-${slot}-bench-${size.width}x${size.height}.png` });
      }
      expect([places[1].x, places[1].y, places[1].width]).toEqual([places[0].x, places[0].y, places[0].width]);
    });
  }
});

test.describe('round 4: the labels and heading keep clear', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  for (const size of FOUR) {
    test(`at ${size.width}x${size.height}: DISCARD keeps 3px clear of its outline, the heading clears the YOU pill, End Turn and the centre line`, async ({ page, request }) => {
      await page.setViewportSize(size);
      await toPromotion(request);
      await open(page);
      for (const who of ['my-discard', 'opp-discard']) {
        const gaps = await page.locator(`[data-testid="${who}"] .bt-discard`).evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const t = range.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          return { left: t.left - (r.left + el.clientLeft), right: r.right - el.clientLeft - t.right, size: parseFloat(getComputedStyle(el).fontSize) };
        });
        expect(gaps.left, `${who} left gap`).toBeGreaterThanOrEqual(3);
        expect(gaps.right, `${who} right gap`).toBeGreaterThanOrEqual(3);
        expect(gaps.size, 'text not shrunk').toBeGreaterThanOrEqual(10.5);
      }
      const heading = await box(page, '[data-testid="choice-prompt"]');
      const board = await box(page, '[data-testid="battle-board"]');
      const unit = board.width / 390;
      expect(heading.y + heading.height, 'above the centre line').toBeLessThanOrEqual(board.y + 417 * unit);
      for (const sel of ['[data-testid="my-points"] .bt-points', '.bt-endturn', '[data-testid="opp-active"] .bt-card']) {
        expect(overlapsAny(heading, await box(page, sel)), `heading over ${sel}`).toBe(false);
      }
      // The opponent Active's Energy icons hang below its card: 4px clear of every one.
      const lowest = await page.locator('[data-testid="opp-active"] .bt-energy').evaluateAll((els) => Math.max(0, ...els.map((e) => e.getBoundingClientRect().bottom)));
      expect(lowest, 'the opponent Active has Energy icons to clear').toBeGreaterThan(0);
      expect(heading.y - lowest, 'heading clear of the opponent Active Energy icons').toBeGreaterThanOrEqual(4);
      await page.screenshot({ path: `verify-evidence/readable/choice-open-${size.width}x${size.height}.png` });
    });
  }

  test('the centre line does not run through End Turn', async ({ page, request }) => {
    await toPromotion(request);
    await open(page);
    const e = await box(page, '.bt-endturn');
    const bg = await page.locator('.bt-endturn').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg, 'End Turn is solid, so the line cannot show through').not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
    expect(e.width).toBeGreaterThan(0);
  });
});

test.describe('round 4: no look while pressing, and the loop ends', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('right after the opponent turn a pressed card shows no preview, and the board look-loop stops once the animations end', async ({ page, request }) => {
    await toEnergyTurn(request);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => {
      const calls = { n: 0 };
      (window as unknown as { calls: typeof calls }).calls = calls;
      const get = Document.prototype.getAnimations;
      Document.prototype.getAnimations = function (this: Document) { calls.n++; return get.call(this); };
    });
    await open(page);
    const c = await centre(page, '[data-testid="opp-active"] .bt-card');
    await page.mouse.move(c.x, c.y);
    await expect(page.getByTestId('hover-preview')).toBeVisible();
    await page.locator('.bt-endturn').click();
    await page.mouse.move(c.x, c.y);
    await expect(page.locator('.bt-endturn')).toBeEnabled({ timeout: 30000 }); // the opponent has played and it is your turn again
    await page.mouse.down();
    for (let i = 0; i < 6; i++) { await page.waitForTimeout(100); await expect(page.getByTestId('hover-preview'), 'a pressed card shows none').toHaveCount(0); }
    await page.mouse.up();
    await page.mouse.move(2, 2);
    await page.waitForTimeout(1500); // the turn banner and slides are over
    const before = await page.evaluate(() => (window as unknown as { calls: { n: number } }).calls.n);
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => (window as unknown as { calls: { n: number } }).calls.n);
    expect(after - before, 'no frame-by-frame looking once the board is still').toBe(0);
  });
});

test.describe('round 4: a choice in a short phone window', () => {
  test.use({ viewport: { width: 390, height: 664 }, isMobile: false, hasTouch: false });
  test('the preview never covers the heading or the lit options; with no room it shows nothing', async ({ page, request }) => {
    await toPromotion(request);
    await open(page);
    const c = await centre(page, '[data-testid="opp-active"] .bt-card');
    await page.mouse.move(c.b.x + 10, c.y);
    await page.waitForTimeout(200);
    const must = [...(await rectsOf(page, '[data-testid="choice-prompt"]')), ...(await rectsOf(page, '.bt-lit[data-pickable="true"]'))];
    const preview = page.getByTestId('hover-preview');
    if (await preview.count()) for (const m of must) expect(overlapsAny((await preview.boundingBox())!, m)).toBe(false);
    await page.screenshot({ path: 'verify-evidence/readable/choice-hover-390x664.png' });
  });
});

test.describe('round 4: a board change under a held mouse', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  const retreatClick = async (page: Page, request: APIRequestContext) => {
    await toRetreatTurn(request);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => {
      const calls = { n: 0 };
      (window as unknown as { calls: typeof calls }).calls = calls;
      const get = Document.prototype.getAnimations;
      Document.prototype.getAnimations = function (this: Document) { calls.n++; return get.call(this); };
    });
    await open(page);
    await page.getByTestId('active-card').click();
    await page.getByTestId('active-sheet').getByTestId('sheet-retreat').click();
    const slot = page.getByTestId('my-bench').locator('[data-slot="left"]');
    const b = (await slot.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const calls = (page: Page) => page.evaluate(() => (window as unknown as { calls: { n: number } }).calls.n);

  for (const target of ['opp-active', 'opp-bench', 'my-active']) test(`${target}: a card pressed while the opponent plays shows no preview until the button is up`, async ({ page, request }) => {
    await toEnergyTurn(request);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page);
    const c = await centre(page, `[data-testid="${target}"] .bt-card:not(.bt-slot-empty)`);
    await page.mouse.move(c.x, c.y);
    await expect(page.getByTestId('hover-preview')).toBeVisible();
    await page.locator('.bt-endturn').click();
    await page.mouse.move(c.x, c.y);
    await page.mouse.down(); // held through the opponent's whole turn
    const end = Date.now() + 4000;
    while (Date.now() < end) { await expect(page.getByTestId('hover-preview'), 'pressed: no preview').toHaveCount(0); await page.waitForTimeout(60); }
    await page.mouse.up();
  });

  test('the look-loop ends when the animations end, even one that keeps its end state', async ({ page, request }) => {
    const at = await retreatClick(page, request);
    await page.mouse.down();
    await page.mouse.up(); // swap
    await page.evaluate(() => { document.querySelector('[data-testid="my-bench"] [data-slot="left"]')!.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 200, fill: 'forwards' }); });
    await page.mouse.move(at.x, at.y);
    await page.waitForTimeout(2000);
    const before = await calls(page);
    await page.waitForTimeout(700);
    expect((await calls(page)) - before, 'no looking once everything has finished').toBe(0);
  });
});

test.describe('round 5: no blank preview while the picture is missing', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  const IMAGES = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';

  test('card pictures blocked: the preview shows the card name, its facts and its attack text, never an empty box', async ({ page, request }) => {
    await page.route(IMAGES, (r) => r.abort());
    const v = await toEnergyTurn(request);
    const mon = (v.players[0] as unknown as { active: { card: { name: string; attacks: { name: string }[] } } }).active.card;
    await open(page);
    await expect.poll(() => page.evaluate(() => [...document.images].filter((i) => i.src.includes('digitaloceanspaces')).every((i) => i.complete && i.naturalWidth === 0))).toBe(true);
    const c = await centre(page, '[data-testid="my-active"] .bt-card');
    await page.mouse.move(c.x, c.y);
    const preview = page.getByTestId('hover-preview');
    await expect(preview).toBeVisible();
    await expect(preview.getByTestId('hover-text')).toContainText(mon.name);
    for (const a of mon.attacks) await expect(preview.getByTestId('hover-text')).toContainText(a.name);
    await expect(preview.locator('img')).toHaveAttribute('data-loaded', 'false'); // a failed picture stays invisible, never a broken icon over the text
    expect(await preview.locator('img').evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
    await page.screenshot({ path: 'verify-evidence/readable/hover-no-art-1280x800.png' });
  });
});

test.describe('round 5: the pressed guard', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  // The only thing that re-checks the card under a resting mouse is a change of the game's view. Hold End Turn's
  // answer back, press the opponent's Active (a press on it starts no hold or zoom of its own), then let the
  // answer through: the view changes under a pressed button, and no preview may come back until it is released.
  test('a view change under a pressed button brings no preview back; releasing it does', async ({ page, request }) => {
    await toEnergyTurn(request);
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    await page.route('**/api/move', async (route) => { await held; await route.continue(); });
    await open(page);
    const c = await centre(page, '[data-testid="opp-active"] .bt-card');
    await page.mouse.move(c.x, c.y);
    await expect(page.getByTestId('hover-preview')).toBeVisible();
    await page.locator('.bt-endturn').click();
    await page.getByTestId('confirm').getByRole('button', { name: 'End turn' }).click({ noWaitAfter: true }); // an Energy is still unattached
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await expect(page.getByTestId('hover-preview')).toHaveCount(0);
    // A press held 350ms opens the card's zoom, which hides the preview by its own route. So watch only the first 300ms:
    // let the answer through and record whether a preview ever appears in that window.
    const appeared = page.evaluate(() => new Promise<boolean>((done) => {
      let seen = false;
      const look = () => { if (document.querySelector('[data-testid="hover-preview"]')) seen = true; };
      const tick = setInterval(look, 5);
      setTimeout(() => { clearInterval(tick); done(seen); }, 300);
    }));
    release();
    expect(await appeared, 'a preview came back under a pressed button').toBe(false);
    await page.mouse.move(5, 5); // drag off the card and let go there: no click on the card, so no card sheet
    await page.mouse.up();
    await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 15000 });
    await page.mouse.move(c.x, c.y);
    await expect(page.getByTestId('hover-preview')).toBeVisible({ timeout: 10000 });
  });
});

// Every title the engine can send to askChoice (grep askChoice in engine/), plus the kind titles the board words itself.
const CHOICE_TITLES = [
  "Choose a Basic Pokémon for your opponent's Bench", // 49 characters, the longest fixed one
  'Choose a Pokémon to switch with your deck',
  'Choose a card to shuffle into your deck',
  'Choose the Stage 2 to evolve into',
  'Choose the Energy to move',
  'Choose a Pokémon',
  'Choose 1',
  'Discard down to 10 cards',
  'Top of your deck: Heatran, Torkoal, Entei ex',
  'Choose your new Active',
  'Choose energy to discard',
];

test.describe('round 6: every choice heading fits above the centre line', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  for (const size of FOUR) {
    test(`at ${size.width}x${size.height}: ${CHOICE_TITLES.length} titles, with lit options and with answer buttons`, async ({ page, request }) => {
      test.setTimeout(120_000);
      await page.setViewportSize(size);
      await toPromotion(request);
      let mode = { title: '', buttons: false };
      await page.route('**/api/state', async (route) => {
        const body = await (await route.fetch()).json();
        body.pending.title = mode.title;
        if (mode.buttons) {
          body.pending.labels = ['Heatran', 'Torkoal', 'Entei ex'];
          body.players[0].legalMoves = [0, 1, 2].map((index) => ({ type: 'ChooseOption', index }));
        }
        await route.fulfill({ json: body });
      });
      for (const buttons of [false, true]) {
        for (const title of CHOICE_TITLES) {
          mode = { title, buttons };
          await open(page);
          const heading = await box(page, '[data-testid="choice-prompt"]');
          const board = await box(page, '[data-testid="battle-board"]');
          const u = (await box(page, '.bt-unit')).width / 100;
          const wide = size.width >= 900;
          const where = `"${title}" (${buttons ? 'buttons' : 'lit'})`;
          expect(heading.y + heading.height, `${where} above the centre line`).toBeLessThanOrEqual(board.y + (wide ? 377 : 417) * u);
          for (const sel of ['[data-testid="my-points"] .bt-points', '.bt-endturn', '[data-testid="opp-active"] .bt-card']) {
            expect(overlapsAny(heading, await box(page, sel)), `${where} over ${sel}`).toBe(false);
          }
          const lowest = await page.locator('[data-testid="opp-active"] .bt-energy').evaluateAll((els) => Math.max(0, ...els.map((e) => e.getBoundingClientRect().bottom)));
          expect(heading.y - lowest, `${where} clear of the Energy icons`).toBeGreaterThanOrEqual(4);
          const fontPx = await page.locator('[data-testid="choice-prompt"]').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
          expect(fontPx, `${where} stays readable`).toBeGreaterThanOrEqual(wide ? 13 : 7.5 * u);
          if (buttons) {
            const mine = await box(page, '[data-testid="my-active"] .bt-card');
            for (const b of await page.getByTestId('choice-button').all()) {
              const r = (await b.boundingBox())!;
              expect(overlapsAny(r, mine), `${where} button on your Active`).toBe(false);
              expect(r.x, `${where} button inside the board`).toBeGreaterThanOrEqual(board.x);
              expect(r.height, `${where} button is a tap target`).toBeGreaterThanOrEqual(44 * Math.min(1, u) - 0.5);
            }
          }
          if (title === CHOICE_TITLES[0]) await page.screenshot({ path: `verify-evidence/readable/long-heading-${buttons ? 'buttons' : 'lit'}-${size.width}x${size.height}.png` });
        }
      }
    });
  }
});

test.describe('round 6: the preview keeps off the answer buttons', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  for (const size of [{ width: 390, height: 664 }, { width: 700, height: 900 }, { width: 1280, height: 800 }]) {
    test(`at ${size.width}x${size.height} a hovered card's preview never covers a choice button`, async ({ page, request }) => {
      await page.setViewportSize(size);
      await toPromotion(request);
      await page.route('**/api/state', async (route) => {
        const body = await (await route.fetch()).json();
        body.pending.labels = ['Heatran', 'Torkoal', 'Entei ex'];
        body.players[0].legalMoves = [0, 1, 2].map((index) => ({ type: 'ChooseOption', index }));
        await route.fulfill({ json: body });
      });
      await open(page);
      const buttons = await rectsOf(page, '[data-testid="choice-button"]');
      expect(buttons.length).toBe(3);
      let shown = 0;
      for (const sel of ['[data-testid="my-active"] .bt-card', '[data-testid="my-bench"] .bt-card:not(.bt-slot-empty)', '[data-testid="opp-active"] .bt-card']) {
        const els = page.locator(sel);
        for (let i = 0; i < (await els.count()); i++) {
          const b = await els.nth(i).boundingBox({ timeout: 2000 }).catch(() => null);
          if (!b) continue;
          await page.mouse.move(2, 2);
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
          await page.waitForTimeout(80);
          if (!(await page.getByTestId('hover-preview').count())) continue;
          const p = (await box(page, '[data-testid="hover-preview"]'));
          shown++;
          expect(overlapsAny(p, ...buttons), `${sel} #${i}: preview over an answer button`).toBe(false);
        }
      }
      expect(shown).toBeGreaterThan(0);
    });
  }
});
