import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

// F14 at phone size: the bot's turn can be followed on the board alone (owner
// 2026-12-22): each play shows its card, then what it did, nothing is left over
// the board after, and Skip jumps to the end of its whole turn.

type Card = { id: string; stage: string };
type View = { phase: string; active: number; turn: number; pending: { player: number } | null; players: { hand: Card[] }[] };

// Pinned so draft-pool changes can't shift the bot's play.
const BOT = ['A3-005', 'A4-101', 'A1-065', 'A3b-044', 'B1a-044', 'A2b-063', 'A1-155', 'A1-218', 'B4-031', 'A3-145', 'A3-005', 'A1-010', 'B1-123', 'P-A-006', 'B2-047', 'A4-122', 'A4-101', 'A1-010', 'A4-122', 'A1-065'];

async function post(api: APIRequestContext, url: string, data?: object): Promise<View> {
  const res = await api.post(url, data ? { data } : undefined);
  const body = await res.json();
  return body.state ?? body;
}

const actor = (v: View) => (v.pending ? v.pending.player : v.active);

// Seed 1: you go first; on turn 4 the bot attaches energy, then its
// Tyrogue attacks your Active (the attack ends its turn). Everything up to
// your turn 3 is played through the API. On that turn it benches a Basic first.
async function reachTurn3(api: APIRequestContext) {
  const start = await post(api, '/api/new', { seed: 1, bot: BOT, preset: 'fire' });
  const basic = start.players[0].hand.find((c) => c.stage === 'Basic')!;
  await post(api, '/api/move', { type: 'SetupActive', player: 0, cardId: basic.id });
  await post(api, '/api/move', { type: 'SetupReady', player: 0 });
  for (let i = 0; i < 6 && (await post(api, '/api/bot')).phase === 'setup'; i++);
  let v = await post(api, '/api/move', { type: 'EndTurn', player: 0 });
  for (let i = 0; i < 10 && actor(v) === 1; i++) v = await post(api, '/api/bot');
  expect(v.turn).toBe(3);
}

// Records, in page time, every playback step shown and when End Turn comes back.
async function watchPlayback(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { pbLog: { t: number; step: string; kind: string; zone: string }[] };
    w.pbLog = [];
    const root = document.querySelector('.bt-root')!;
    new MutationObserver(() => {
      const step = root.getAttribute('data-bot-step') ?? '';
      const last = w.pbLog[w.pbLog.length - 1];
      if (step && step !== last?.step)
        w.pbLog.push({ t: performance.now(), step, kind: root.getAttribute('data-bot-kind') ?? '', zone: root.getAttribute('data-flash-zone') ?? '' });
    }).observe(root, { subtree: true, attributes: true, childList: true });
  });
}

async function endTurn3(page: Page) {
  await page.getByTestId('end-turn').getByRole('button').click();
  await page.getByTestId('confirm-ok').click(); // energy is waiting on turn 3
  return page.evaluate(() => performance.now());
}

test('each bot play shows its card, then what it did, on the board alone', async ({ page, request }) => {
  await reachTurn3(request);
  await page.goto('/?battle');
  const myHp = page.getByTestId('my-active').getByTestId('hp');
  const hpBefore = Number(await myHp.textContent());
  await watchPlayback(page);

  const t0 = await endTurn3(page);
  const root = page.locator('.bt-root');
  const card = page.getByTestId('bot-card');
  const line = page.getByTestId('bot-line');
  await expect(root).toHaveAttribute('data-bot-kind', 'play_basic');
  await expect(card.locator('img')).toHaveAttribute('alt', 'Sableye');
  await expect(line).toHaveText('Opponent played Sableye to the bench.');
  await expect(page.getByTestId('opp-bench').locator('img')).toHaveCount(0); // the board waits for the card

  await expect(root).toHaveAttribute('data-bot-kind', 'attack');
  await expect(card.locator('img')).toHaveAttribute('alt', 'Tyrogue');
  await expect(line).toHaveText("Opponent's Tyrogue used Slappy Knuckle.");
  await expect(myHp).toHaveText(String(hpBefore));
  await page.screenshot({ path: 'test-results/opponent-turn-card-390x844.png' });

  await expect(card).toHaveCount(0);
  await expect(line).toHaveText("Opponent's Tyrogue used Slappy Knuckle for 20.");
  await expect(root).toHaveAttribute('data-flash-zone', 'my-active');
  await expect(myHp).toHaveText(String(hpBefore - 20));
  await expect(page.getByTestId('turn-banner')).toHaveCount(0); // YOUR TURN must not cover the hit
  await page.screenshot({ path: 'test-results/opponent-turn-390x844.png' });

  const log = await page.evaluate(() => (window as unknown as { pbLog: { t: number; kind: string; zone: string }[] }).pbLog);
  expect(log.map((e) => e.kind)).toEqual(['play_basic', 'attach_energy', 'attack']);
  expect(log[1].zone).toBe('opp-active');
  // Long enough to read each one, short enough not to drag.
  const [start, basic, energy] = [log[0].t - t0, log[1].t - log[0].t, log[2].t - log[1].t];
  expect(start).toBeLessThan(2500);
  expect(basic).toBeGreaterThan(1900);
  expect(basic).toBeLessThan(3500);
  expect(energy).toBeGreaterThan(850);
  expect(energy).toBeLessThan(2500);
  // Then nothing is left over the board and YOUR TURN flashes.
  await expect(root).not.toHaveAttribute('data-bot-step', /./, { timeout: 3000 });
  await expect(line).toHaveCount(0);
  await expect(page.getByTestId('turn-banner')).toHaveText('YOUR TURN');
  expect((await (await request.get('/api/state')).json()).turn).toBe(5);
});

test('Skip while a card is up drops it at once', async ({ page, request }) => {
  await reachTurn3(request);
  await page.goto('/?battle');
  await endTurn3(page);
  await expect(page.locator('.bt-root')).toHaveAttribute('data-bot-kind', 'attack');
  await expect(page.getByTestId('bot-card')).toBeVisible();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByTestId('bot-card')).toHaveCount(0, { timeout: 300 });
  await expect(page.locator('.bt-root')).not.toHaveAttribute('data-bot-step', /./);
  await expect(page.getByTestId('end-turn').getByRole('button')).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeHidden();
});

test('Skip jumps to the end of the bot turn', async ({ page, request }) => {
  await reachTurn3(request);
  await page.goto('/?battle');
  await watchPlayback(page);

  await endTurn3(page);
  const skip = page.getByRole('button', { name: 'Skip' });
  await skip.click();
  const tSkip = await page.evaluate(() => performance.now());

  await expect.poll(async () => (await (await request.get('/api/state')).json()).turn, { timeout: 2000 }).toBe(5);
  const tDone = await page.evaluate(() => performance.now());
  expect(tDone - tSkip).toBeLessThan(500);
  await expect(page.locator('.bt-root')).not.toHaveAttribute('data-bot-step', /./);
  await expect(skip).toBeHidden();
  await expect(page.getByTestId('end-turn').getByRole('button')).toBeEnabled();
  // Nothing past the moment of Skip was played back.
  const log = await page.evaluate(() => (window as unknown as { pbLog: { kind: string }[] }).pbLog);
  expect(log.map((e) => e.kind)).not.toContain('attack');
});

test('a knock-out is shown before you are asked for a new Active', async ({ page, request }) => {
  await reachTurn3(request);
  // Tyrogue hits for 20 a turn: by turn 9 your Active has 20 HP left.
  for (let turn = 3; turn < 9; turn += 2) {
    const v = await (await request.get('/api/state')).json();
    const basic = v.players[0].legalMoves.find((m: { type: string }) => m.type === 'PlayBasic');
    if (basic) await post(request, '/api/move', basic);
    let now = await post(request, '/api/move', { type: 'EndTurn', player: 0 });
    while (actor(now) === 1) now = await post(request, '/api/bot');
  }
  await page.goto('/?battle');
  await expect(page.getByTestId('my-active').getByTestId('hp')).toHaveText('20');
  await endTurn3(page);

  const line = page.getByTestId('bot-line');
  await expect(line).toContainText('was Knocked Out.', { timeout: 15_000 });
  await expect(page.getByTestId('choice-prompt')).toHaveCount(0); // it dims the board
  await expect(page.getByTestId('choice-prompt')).toHaveText(/Choose your new Active/, { timeout: 4000 });
  await expect(line).toHaveCount(0);
});

// Puts one bot play (an attack unless told otherwise) with these result lines on the screen, as if it had just been played.
async function showAttack(page: Page, result: string[], { kind = 'attack', confused = false } = {}) {
  await page.waitForLoadState('networkidle'); // the screen's own first load would replace it
  await page.evaluate(async ({ lines, kind, confused }) => {
    const { useGameStore } = await import('/src/game/store.ts');
    const v = useGameStore.getState().view!;
    const attack = { ...v.actions[v.actions.length - 1], player: 1, kind, card: v.players[1].active!.card, target: null, flips: [], result: lines };
    v.players[1].active!.confused = confused;
    useGameStore.setState({ view: { ...v, actions: [...v.actions, attack] } as typeof v });
  }, { lines: result, kind, confused });
}

test('the card up is named by its own attack, whatever else happened first', async ({ page, request }) => {
  await reachTurn3(request);
  await page.goto('/?battle');
  const card = page.getByTestId('bot-card');
  const line = page.getByTestId('bot-line');

  await showAttack(page, ["P1's Zangoose's Counterattack.", 'Tyrogue took 20 damage.', "P2's Tyrogue used Slappy Knuckle for 20."]);
  await expect(card).toBeVisible();
  await expect(line).toHaveText("Opponent's Tyrogue used Slappy Knuckle.");
  await expect(line).toHaveCount(0, { timeout: 8000 });

  // A Stadium that replaces another: the old one's discard is told first.
  await showAttack(page, ['Arena of Antiquity was discarded.', 'P2 played Mesagoza.'], { kind: 'play_trainer' });
  await expect(card).toBeVisible();
  await expect(line).toHaveText('Opponent played Mesagoza.');
  await expect(line).toHaveCount(0, { timeout: 8000 });

  // A Confused attacker's flip is not given away before the play lands: heads and tails read the same.
  for (const result of ["P2's Tyrogue is Confused: tails, the attack failed.", "P2's Tyrogue used Slappy Knuckle for 20."]) {
    await showAttack(page, [result], { confused: true });
    await expect(card).toBeVisible();
    await expect(line).toHaveText("Opponent's Tyrogue attacks.");
    await expect(line).toHaveCount(0, { timeout: 8000 });
  }
});

test('the card up can be held to read it large', async ({ page, request }) => {
  await reachTurn3(request);
  await page.goto('/?battle');
  await showAttack(page, ["P2's Tyrogue used Slappy Knuckle for 20."]);
  const box = (await page.getByTestId('bot-card').locator('img').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByTestId('card-zoom').locator('img')).toHaveAttribute('alt', 'Tyrogue');
  await page.mouse.up();
  await expect(page.getByTestId('card-zoom')).toHaveCount(0);
});

test('a long result stays clear of the Bench', async ({ page, request }) => {
  await reachTurn3(request);
  await page.goto('/?battle');
  await showAttack(page, ["P2's Umbreon ex used Darkness Fang for 100 (+20 weakness).", "P1's Team Rocket's Mr. Mime was Knocked Out.", 'P2 scored 1 (2/3).', "P2's Umbreon ex took 10 from poison."]);
  const line = page.getByTestId('bot-line');
  await expect(line).toContainText('from poison', { timeout: 5000 });
  const box = (await line.boundingBox())!;
  const bench = (await page.getByTestId('opp-bench').boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(bench.y);
});
