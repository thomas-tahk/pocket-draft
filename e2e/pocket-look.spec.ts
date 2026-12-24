import { test, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { buildFromDraft, draftTwenty } from './helpers/draft';
import { useTheme } from './helpers/theme';
import { encodeDeck } from '../src/share/deckCode';

// #120: one Pocket-style look across every screen. This spec
//  1. visits each screen at 390x844 and 1440x900 and saves test-results/look/<screen>-<w>.png,
//  2. checks that a screen change has no transition with reduced motion (and a short one without),
//  3. checks that hovering a draft offer never covers the other offers.
//
// The card-image CDN is blocked in this sandbox, so every card image is answered with a local
// placeholder card (page.route): the screenshots show the layout, not broken images.

const OUT = 'test-results/look';
const IMAGE_HOST = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';
const KEY = 'pocket-draft-v0.4';

// A neutral 5:7 card face: rounded frame, art window, name bar. Not a real card.
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350">
<rect width="250" height="350" rx="14" fill="#f4f1e6"/>
<rect x="10" y="10" width="230" height="330" rx="10" fill="#fff8d8" stroke="#c9b458" stroke-width="4"/>
<rect x="24" y="48" width="202" height="150" rx="6" fill="#bfe3f2"/>
<circle cx="125" cy="123" r="42" fill="#7fc4e0"/>
<rect x="24" y="22" width="120" height="14" rx="7" fill="#8a8466"/>
<rect x="24" y="214" width="150" height="10" rx="5" fill="#8a8466"/>
<rect x="24" y="236" width="202" height="8" rx="4" fill="#bdb58f"/>
<rect x="24" y="254" width="180" height="8" rx="4" fill="#bdb58f"/>
<rect x="24" y="272" width="190" height="8" rx="4" fill="#bdb58f"/>
</svg>`;

async function stubImages(page: Page) {
  await page.route(IMAGE_HOST, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER }));
}

const offers = (page: Page) => page.locator('.offer-grid button');

// Images in view have loaded (lazy ones off screen are not waited for).
const settled = (page: Page) =>
  page.waitForFunction(() =>
    [...document.images].every((i) => {
      const r = i.getBoundingClientRect();
      const onScreen = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
      return !onScreen || (i.complete && i.naturalWidth > 0);
    }),
  );

async function shot(page: Page, name: string) {
  // (name already carries any -dark suffix)
  await settled(page);
  // The screen fade is 160 ms at most; with reduced motion it is already done.
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/${name}-${page.viewportSize()!.width}.png` });
}

const state = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY);

for (const vp of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test.describe(`screens at ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp, isMobile: vp.width < 700, hasTouch: vp.width < 700, deviceScaleFactor: 1 });

    test('every screen has a screenshot', async ({ page }) => {
      test.setTimeout(240_000);
      await stubImages(page);

      // home
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible();
      await shot(page, 'home');

      // draft
      await page.getByRole('button', { name: 'Start draft' }).click();
      await expect(offers(page)).toHaveCount(5);
      await shot(page, 'draft');
      await draftTwenty(page);

      // shop
      await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
      await shot(page, 'shop');
      await page.getByRole('button', { name: 'Skip shop' }).click();

      // deckbuild, with the Energy Zone picker on screen
      await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
      await page.getByTestId('energy-picker').scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(page.getByTestId('energy-picker')).toBeInViewport();
      await shot(page, 'deckbuild');
      await buildFromDraft(page);

      // run (fresh), then review: the same deck screen with no run behind it
      await expect(page.getByTestId('run-record')).toHaveText('Run: 0–0');
      await shot(page, 'run');
      const saved = (await state(page))!;
      const noRun = JSON.parse(saved);
      noRun.state.run = null;
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(noRun)]);
      await page.goto('/?replay=99'); // a replay with no battle behind it opens the deck screen
      await expect(page.getByRole('heading', { name: 'Deck finalized' })).toBeVisible();
      await expect(page.getByTestId('run-record')).toHaveCount(0);
      await shot(page, 'review');
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, saved]);
      await page.goto('/');
      await page.getByRole('button', { name: 'Continue run' }).click();
      await expect(page.getByTestId('run-record')).toHaveText('Run: 0–0');

      // battle, its end screen, and the run with a battle in the list
      await page.getByRole('button', { name: 'Next battle' }).click();
      await expect(page.getByTestId('battle-board')).toBeVisible();
      await page.getByTestId('menu').click();
      await page.getByTestId('menu-concede').click();
      await page.getByTestId('confirm-ok').click();
      await expect(page.getByTestId('end-result')).toHaveText('Loss');
      await shot(page, 'battle-end');
      await page.getByRole('button', { name: 'Back' }).click();
      await expect(page.getByTestId('run-battles').locator('li')).toHaveCount(1);
      await shot(page, 'run-after-battle');

      // replay of that battle
      await page.getByRole('button', { name: 'Replay' }).click();
      await expect(page.getByTestId('replay-exit')).toBeVisible();
      await shot(page, 'replay');
      await page.getByTestId('replay-exit').click();

      // end-of-run summary
      await page.getByRole('button', { name: 'Quit run' }).click();
      await page.getByTestId('quit-confirm').click();
      await expect(page.getByRole('main', { name: 'Run summary' })).toBeVisible();
      await shot(page, 'summary');

      // history, collapsed and with the entry open
      await page.getByRole('button', { name: 'Home' }).click();
      await page.getByRole('button', { name: /Past runs/ }).click();
      await expect(page.getByRole('heading', { name: 'Draft history' })).toBeVisible();
      await shot(page, 'history');
      await page.getByRole('button', { name: 'View' }).first().click();
      await shot(page, 'history-open');

      // a shared deck, read-only
      const ids = (JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as { id: string }[]).slice(0, 10);
      const code = encodeDeck(Object.fromEntries(ids.map((c) => [c.id, 2])));
      await page.goto(`/?deck=${encodeURIComponent(code)}`);
      await expect(page.getByRole('heading', { name: 'Shared deck' })).toBeVisible();
      await shot(page, 'shared');
    });

    // The board in play: setup finished through the API, so no coin-flip overlay is on top.
    test('the battle board in play', async ({ page, request }) => {
      await stubImages(page);
      await toYourSecondTurn(request);
      await page.goto('/?battle');
      await expect(page.getByTestId('battle-board')).toBeVisible();
      await expect(page.getByTestId('turn-banner')).toBeHidden({ timeout: 5000 });
      await shot(page, 'battle');
    });

    // The same three screens in Daylight Sky, the other theme.
    test.describe('daylight', () => {
      test('home, draft and deckbuild', async ({ page }) => {
        test.setTimeout(120_000);
        await useTheme(page, 'daylight');
        await stubImages(page);
        await page.goto('/');
        await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible();
        await shot(page, 'home-daylight');
        await page.getByRole('button', { name: 'Start draft' }).click();
        await expect(offers(page)).toHaveCount(5);
        await shot(page, 'draft-daylight');
        await draftTwenty(page);
        await page.getByRole('button', { name: 'Skip shop' }).click();
        await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
        await expect(page.getByTestId('energy-picker')).toBeInViewport();
        await shot(page, 'deckbuild-daylight');
      });
    });
  });
}

// A game at the start of your second turn (same pinned game as card-zoom.spec.ts).
const BOT = ['A1-211', 'A1-202', 'B4-015', 'B4-112', 'A3-044', 'A2-112', 'A1-150', 'B4-036', 'P-A-001', 'A4b-373'].flatMap((id) => [id, id]);
type View = { phase: string; active: number; pending: { player: number } | null; players: { hand: { id: string; stage: string }[] }[] };
async function post(api: APIRequestContext, url: string, data?: object): Promise<View> {
  const body = await (await api.post(url, data ? { data } : undefined)).json();
  return body.state ?? body;
}
async function toYourSecondTurn(api: APIRequestContext) {
  const start = await post(api, '/api/new', { seed: 7, bot: BOT, preset: 'fire' });
  const basic = start.players[0].hand.find((c) => c.stage === 'Basic')!;
  await post(api, '/api/move', { type: 'SetupActive', player: 0, cardId: basic.id });
  await post(api, '/api/move', { type: 'SetupReady', player: 0 });
  for (let i = 0; i < 6 && (await post(api, '/api/bot')).phase === 'setup'; i++);
  await post(api, '/api/move', { type: 'EndTurn', player: 0 });
  for (let i = 0; i < 40; i++) {
    const v = await post(api, '/api/bot');
    if (v.phase !== 'main' || (v.pending ? v.pending.player : v.active) === 0) break;
  }
}

const bodyLuminance = async (page: Page) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Start draft' })).toBeVisible();
  return page.evaluate(() => {
    const lum = (css: string) => {
      const [r, g, b] = css.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
        const c = Number(v) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const st = getComputedStyle(document.body);
    return { bg: lum(st.backgroundColor), fg: lum(st.color) };
  });
};

test.describe('themes', () => {
  test.use({ colorScheme: 'light' });
  test('the default page is dark with light text, even on a light system', async ({ page }) => {
    const { bg, fg } = await bodyLuminance(page);
    expect(bg).toBeLessThan(0.05);
    expect(fg).toBeGreaterThan(0.6);
  });
  test('Daylight Sky is a light page with dark text', async ({ page }) => {
    await useTheme(page, 'daylight');
    const { bg, fg } = await bodyLuminance(page);
    expect(bg).toBeGreaterThan(0.8);
    expect(fg).toBeLessThan(0.1);
  });
});

test.describe('screen change motion', () => {
  const toDraft = async (page: Page) => {
    await stubImages(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    await expect(offers(page)).toHaveCount(5);
    return page.locator('[data-screen="draft"]');
  };
  const durations = (l: Locator) =>
    l.evaluate((el) => {
      const s = getComputedStyle(el);
      return { animation: s.animationDuration, transition: s.transitionDuration, name: s.animationName };
    });

  test('with reduced motion a screen change has no transition', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const screen = await toDraft(page);
    const d = await durations(screen);
    expect(d.animation).toBe('0s');
    expect(d.transition).toBe('0s');
    expect(d.name).toBe('none');
    expect(await screen.evaluate((el) => el.getAnimations().length)).toBe(0);
  });

  test('without reduced motion the change is a fade of at most 200 ms, opacity only', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await stubImages(page);
    await page.goto('/');
    // Watch the incoming screen for its animation as it mounts.
    await page.evaluate(() => {
      (window as unknown as { seen: unknown[] }).seen = [];
      new MutationObserver(() => {
        for (const el of document.querySelectorAll('[data-screen="draft"]')) {
          for (const a of el.getAnimations()) {
            const t = a.effect!.getTiming();
            const props = new Set(a.effect!.getKeyframes().flatMap((k) => Object.keys(k)));
            (window as unknown as { seen: unknown[] }).seen.push({ ms: t.duration, props: [...props] });
          }
        }
      }).observe(document.body, { childList: true, subtree: true });
    });
    await page.getByRole('button', { name: 'Start draft' }).click();
    await expect(offers(page)).toHaveCount(5);
    const seen = (await page.evaluate(() => (window as unknown as { seen: { ms: number; props: string[] }[] }).seen)) ?? [];
    expect(seen.length).toBeGreaterThan(0);
    for (const s of seen) {
      expect(s.ms).toBeGreaterThan(0);
      expect(s.ms).toBeLessThanOrEqual(200);
      expect(s.props.filter((p) => !['offset', 'easing', 'composite', 'computedOffset', 'opacity'].includes(p))).toEqual([]);
    }
  });
});

test.describe('hover on draft offers', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  test('the hovered offer grows in place and stays on screen', async ({ page }) => {
    await stubImages(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    await expect(offers(page)).toHaveCount(5);
    await settled(page);
    for (let i = 0; i < 5; i++) {
      const rest = (await offers(page).nth(i).boundingBox())!;
      await offers(page).nth(i).hover();
      await expect(offers(page).nth(i)).toHaveAttribute('data-grown', 'true');
      await settled(page);
      const g = (await offers(page).nth(i).boundingBox())!;
      expect(g.width).toBeGreaterThan(rest.width * 1.3);
      expect(g.x).toBeGreaterThanOrEqual(0);
      expect(g.y).toBeGreaterThanOrEqual(0);
      expect(g.x + g.width).toBeLessThanOrEqual(1440);
      expect(g.y + g.height).toBeLessThanOrEqual(900);
      if (i === 4) await page.screenshot({ path: `${OUT}/draft-hover-1440.png` });
    }
    await page.mouse.move(5, 5);
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(0);
  });
});

test.describe('hover at a narrow window', () => {
  test.use({ viewport: { width: 600, height: 900 }, isMobile: false, hasTouch: false });

  test('a mouse still grows the offer, inside a narrow window', async ({ page }) => {
    await stubImages(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    await expect(offers(page)).toHaveCount(5);
    await offers(page).first().hover();
    await expect(offers(page).first()).toHaveAttribute('data-grown', 'true');
    const g = (await offers(page).first().boundingBox())!;
    expect(g.x).toBeGreaterThanOrEqual(0);
    expect(g.x + g.width).toBeLessThanOrEqual(600);
  });
});
