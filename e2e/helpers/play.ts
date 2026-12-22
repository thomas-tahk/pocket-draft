import { expect, type APIRequestContext, type Page } from '@playwright/test';
import type { GameView, Move } from '../../src/game/types';
import { settled } from '../fx-log';

// Gesture-only battle player for the verify skill (.claude/skills/verify/SKILL.md).
// A trimmed copy of the play loop in e2e/full-game.spec.ts (a spec file cannot be
// imported). It plays your seat with touch gestures, lets the bot play itself, and
// stops when the game is over. Policy: bench every Basic, evolve, attach energy to
// the Active, use the hardest attack, else End Turn.

type Pt = { x: number; y: number };
const SLOTS = ['left', 'behind', 'right'];

export const state = async (api: APIRequestContext): Promise<GameView> => (await api.get('/api/state')).json();
const actor = (v: GameView) => (v.pending ? v.pending.player : v.active);
const movesOf = <T extends Move['type']>(v: GameView, type: T) =>
  v.players[0].legalMoves.filter((m): m is Extract<Move, { type: T }> => m.type === type);
const xy = (p: Pt): [number, number] => [p.x, p.y];

async function touchDrag(page: Page, from: Pt, to: Pt) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', p: Pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [p] });
  await send('touchStart', from);
  for (let i = 1; i <= 8; i++) await send('touchMove', { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 });
  await send('touchEnd', to);
  await cdp.detach();
}

async function centre(page: Page, selector: string): Promise<Pt> {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`no box for ${selector}`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

// Hand cards overlap, so aim where this card is on top.
async function handPoint(page: Page, index: number): Promise<Pt> {
  const p = await page.evaluate((i) => {
    const el = document.querySelector(`[data-testid="my-hand"] [data-pick="hand:${i}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    for (const y of [0.5, 0.3, 0.7].map((f) => Math.round(r.top + r.height * f))) {
      const xs: number[] = [];
      for (let x = Math.ceil(r.left); x < r.right; x++) if (document.elementFromPoint(x, y)?.closest('[data-pick]') === el) xs.push(x);
      if (xs.length > 0) return { x: xs[Math.floor(xs.length / 2)], y };
    }
    return null;
  }, index);
  if (!p) throw new Error(`hand card ${index} has no visible point`);
  return p;
}

const spot = (target: number) =>
  target === 0 ? '[data-testid="my-active"] [data-spot="active"]' : `[data-testid="my-bench"] [data-slot="${SLOTS[target - 1]}"]`;

export type Play = { page: Page; api: APIRequestContext; shot: (name: string) => Promise<void> };

// Do one gesture; wait until the server records a new action.
async function act(p: Play, step: string, gesture: () => Promise<void>) {
  await settled(p.page);
  const before = (await state(p.api)).actions.length;
  await gesture();
  await expect.poll(async () => (await state(p.api)).actions.length, { message: `no move recorded for: ${step}`, timeout: 5000 }).toBeGreaterThan(before);
}

async function dragCard(p: Play, cardId: string, target: string) {
  await act(p, `drag ${cardId} to ${target}`, async () => {
    const i = (await state(p.api)).players[0].hand.findIndex((c) => c.id === cardId);
    await touchDrag(p.page, await handPoint(p.page, i), await centre(p.page, target));
  });
}

export async function setUp(p: Play) {
  await expect(p.page.getByTestId('setup-intro')).toBeVisible({ timeout: 10_000 });
  await p.shot('battle-1-coin-flip');
  await expect(p.page.getByTestId('setup-intro')).toHaveCount(0, { timeout: 6000 });
  const basics = (await state(p.api)).players[0].hand.filter((c) => c.stage === 'Basic');
  expect(basics.length, 'a Basic in the opening hand').toBeGreaterThan(0);
  await dragCard(p, basics[0].id, spot(0));
  for (let i = 1; i < basics.length && i <= 3; i++) await dragCard(p, basics[i].id, spot(i));
  await expect(p.page.getByTestId('setup-ready')).toBeEnabled();
  await p.shot('battle-2-setup-placed');
  await act(p, 'Ready', async () => p.page.touchscreen.tap(...xy(await centre(p.page, '[data-testid="setup-ready"]'))));
}

// An optional prompt (e.g. an Ability on evolving) is declined with its last button.
async function declinePrompt(p: Play) {
  if ((await state(p.api)).pending?.kind !== 'choose') return;
  await act(p, 'decline optional prompt', () => p.page.getByTestId('choice-button').last().click());
}

async function evolveAndBench(p: Play) {
  for (let i = 0; i < 6; i++) {
    await declinePrompt(p);
    const v = await state(p.api);
    const evolve = movesOf(v, 'Evolve')[0];
    if (evolve) { await dragCard(p, evolve.handCardId, spot(evolve.target)); continue; }
    const basic = movesOf(v, 'PlayBasic')[0];
    if (!basic) return;
    await dragCard(p, basic.cardId, spot(basic.slot + 1));
  }
}

async function attachEnergy(p: Play) {
  const options = movesOf(await state(p.api), 'AttachEnergy');
  if (options.length === 0) return;
  const target = (options.find((m) => m.target === 0) ?? options[0]).target;
  await act(p, 'attach energy', async () =>
    touchDrag(p.page, await centre(p.page, '[data-testid="my-energy"] [data-testid="energy-current"]'), await centre(p.page, spot(target))));
}

async function attackOrEnd(p: Play) {
  const { page } = p;
  const v = await state(p.api);
  const attacks = movesOf(v, 'UseAttack');
  await page.touchscreen.tap(...xy(await centre(page, '[data-testid="active-card"]')));
  const sheet = page.getByTestId('active-sheet');
  await expect(sheet).toBeVisible().catch(async (e) => {
    await p.shot('STUCK-no-active-sheet');
    const v2 = await state(p.api);
    throw new Error(`tapping the Active opened no card; phase=${v2.phase} turn=${v2.turn} active=${v2.active} pending=${JSON.stringify(v2.pending)}\n${e}`);
  });
  if (attacks.length > 0) {
    const dmg = v.players[0].active!.card.attacks;
    const best = attacks.reduce((a, b) => (dmg[b.index].damage > dmg[a.index].damage ? b : a));
    await act(p, 'attack', async () => page.touchscreen.tap(...xy(await centre(page, `[data-testid="sheet-attack"] >> nth=${best.index}`))));
    return;
  }
  await page.touchscreen.tap(page.viewportSize()!.width / 2, 20); // off the card: closes it
  await expect(sheet).toHaveCount(0);
  await act(p, 'End Turn', async () => {
    await page.touchscreen.tap(...xy(await centre(page, '[data-testid="end-turn"] button')));
    const confirm = page.getByTestId('confirm');
    if (await confirm.isVisible({ timeout: 500 }).catch(() => false)) await page.getByTestId('confirm-ok').click();
  });
}

async function chooseNewActive(p: Play, v: GameView) {
  const pick = movesOf(v, 'ChooseNewActive')[0];
  await expect(p.page.getByTestId('choice-prompt')).toHaveText(/Choose your new Active/);
  await act(p, 'choose new Active', async () =>
    p.page.touchscreen.tap(...xy(await centre(p.page, `[data-testid="my-bench"] [data-pos="${pick.benchIndex + 1}"] [data-lit="true"]`))));
}

async function waitForYou(p: Play, skip: boolean): Promise<GameView> {
  const skipButton = p.page.getByRole('button', { name: 'Skip' });
  if (skip && (await skipButton.isVisible({ timeout: 1500 }).catch(() => false))) await skipButton.click().catch(() => {});
  let v = await state(p.api);
  const deadline = Date.now() + 60_000;
  while (v.phase !== 'over' && actor(v) !== 0) {
    if (Date.now() > deadline) throw new Error("the bot's turn never handed back");
    await p.page.waitForTimeout(200);
    v = await state(p.api);
  }
  // The screen shows the bot's last play before it hands over.
  await expect(p.page.locator('.bt-root[data-bot-step]')).toHaveCount(0, { timeout: 15_000 });
  return v;
}

// Plays from the opening coin flip to the end screen. Throws when a prompt the policy can't answer appears.
export async function playBattleToEnd(p: Play): Promise<GameView> {
  await setUp(p);
  let shotMid = false;
  for (let round = 0; round < 60; round++) {
    const v = await waitForYou(p, round % 2 === 1);
    if (v.phase === 'over') return v;
    if (v.pending?.kind === 'new_active') await chooseNewActive(p, v);
    else if (v.pending?.kind === 'choose') await act(p, 'decline optional prompt', () => p.page.getByTestId('choice-button').last().click());
    else if (v.pending) throw new Error(`a ${v.pending.kind} prompt the play policy doesn't answer`);
    else {
      await expect(p.page.getByTestId('end-turn').getByRole('button')).toBeEnabled({ timeout: 10_000 });
      if (round === 2 && !shotMid) { shotMid = true; await p.shot('battle-3-mid-game-your-turn'); }
      await evolveAndBench(p);
      await declinePrompt(p);
      await attachEnergy(p);
      await attackOrEnd(p);
    }
  }
  throw new Error('no end after 60 of your moves');
}
