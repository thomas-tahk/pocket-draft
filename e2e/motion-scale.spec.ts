import { test, expect, type APIRequestContext } from '@playwright/test';

// A card the opponent plays flies from their face-down hand. It must start at
// the size of a card in that hand, not stretched to the whole hand zone (it
// used to start ~2.7x its size and cover the board). The one exception is a
// Trainer that was just on show in the middle: it leaves from there, at that size.

type Start = { zone: string; scale: number; width: number; inPlace: boolean };

const BOT = ['A1-211', 'A1-202', 'B4-015', 'B4-112', 'A3-044', 'A2-112', 'A1-150', 'B4-036', 'P-A-001', 'A4b-373'].flatMap((id) => [id, id]);

async function toYourFirstTurn(api: APIRequestContext) {
  const start = (await (await api.post('/api/new', { data: { seed: 7, bot: BOT, preset: 'fire' } })).json()) as { players: { hand: { id: string; stage: string }[] }[] };
  const basic = start.players[0].hand.find((c) => c.stage === 'Basic')!;
  await api.post('/api/move', { data: { type: 'SetupActive', player: 0, cardId: basic.id } });
  await api.post('/api/move', { data: { type: 'SetupReady', player: 0 } });
  for (let i = 0; i < 6; i++) {
    const v = await (await api.post('/api/bot')).json();
    if ((v.state ?? v).phase !== 'setup') break;
  }
}

test("the opponent's played cards start at hand-card size", async ({ page, request }) => {
  await toYourFirstTurn(request);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const w = window as unknown as { starts: Start[]; shown: number };
    w.starts = [];
    w.shown = 0;
    new MutationObserver(() => {
      const card = document.querySelector<HTMLElement>('.bt-botcard .bt-card');
      if (card) w.shown = card.offsetWidth;
    }).observe(document, { childList: true, subtree: true });
    const original = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, frames: Keyframe[], options?: number | KeyframeAnimationOptions) {
      const first = (frames as Keyframe[])[0] ?? {};
      const zone = this.closest('[data-testid^="opp-"]')?.getAttribute('data-testid') ?? (this.closest('.bt-board') ? 'board' : '');
      if (first.scale !== undefined && !this.closest('[data-testid$="-points"]')) {
        const scale = Number(first.scale);
        w.starts.push({ zone, scale, width: (this as HTMLElement).offsetWidth * scale, inPlace: first.translate === '0px 0px' });
      }
      return original.call(this, frames, options);
    };
  });
  await page.goto('/?battle');
  await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 10_000 });
  await page.getByTestId('end-turn').getByRole('button').click();
  const confirm = page.getByTestId('confirm-ok');
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect(page.getByTestId('end-turn').getByRole('button')).toBeEnabled({ timeout: 20_000 });

  const { starts, shown } = await page.evaluate(() => {
    const w = window as unknown as { starts: Start[]; shown: number };
    return { starts: w.starts, shown: w.shown };
  });
  const oppPlays = starts.filter((s) => s.zone === 'opp-bench' || s.zone === 'opp-active');
  expect(oppPlays.length, 'the bot played onto its board').toBeGreaterThan(0);
  const fromShow = starts.filter((s) => s.zone === 'board' && s.inPlace && s.scale > 1.5);
  expect(fromShow.length, 'a Trainer left from the card on show').toBeGreaterThan(0);
  for (const s of fromShow) expect(Math.abs(s.width - shown), `leaves at ${s.width}px, was shown at ${shown}px`).toBeLessThanOrEqual(2);
  const others = starts.filter((s) => !fromShow.includes(s));
  expect(Math.max(...others.map((s) => s.scale)), JSON.stringify(others)).toBeLessThanOrEqual(1.5);
});
