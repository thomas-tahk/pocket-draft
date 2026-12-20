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

  test('the enemy Active preview sits outside the board and covers neither the heading nor End Turn', async ({ page, request }) => {
    await toPromotion(request);
    await open(page);
    const preview = await hoverOppActive(page);
    await expect(preview).toBeVisible();
    const p = (await preview.boundingBox())!;
    const hit = (b: { x: number; y: number; width: number; height: number }) => p.x < b.x + b.width && b.x < p.x + p.width && p.y < b.y + b.height && b.y < p.y + p.height;
    expect(hit((await page.getByTestId('battle-board').boundingBox())!), 'outside the board').toBe(false);
    expect(hit((await page.getByTestId('choice-prompt').boundingBox())!)).toBe(false);
    expect(hit((await page.locator('.bt-endturn').boundingBox())!)).toBe(false);
  });

  for (const width of [390, 500, 700]) {
    test(`at ${width} wide the preview is readable and leaves the hovered card visible`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 844 });
      await toPromotion(request);
      await open(page);
      for (const sel of ['[data-testid="opp-active"] .bt-card', '[data-testid="my-bench"] .bt-card:not(.bt-slot-empty)']) {
        const b = (await page.locator(sel).first().boundingBox())!;
        await page.mouse.move(b.x + 10, b.y + b.height / 2);
        const p = (await page.getByTestId('hover-preview').boundingBox())!;
        expect(p.width, sel).toBeGreaterThanOrEqual(215);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x + p.width).toBeLessThanOrEqual(width + 1);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y + p.height).toBeLessThanOrEqual(845);
        const covers = p.x < b.x + b.width && b.x < p.x + p.width && p.y < b.y + b.height && b.y < p.y + p.height;
        expect(covers, `${sel} not covered`).toBe(false);
        await page.screenshot({ path: `verify-evidence/readable/hover-active-${width}.png` });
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
