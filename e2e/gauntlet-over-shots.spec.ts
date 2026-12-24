import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { THEMES, useTheme } from './helpers/theme';

// #155: screenshots of the Gauntlet run-over screen at 390x844 and 1280x800, light and dark, to
// docs/chief/look/m5/built/<light|dark>/gauntlet-runover[-deep|-won|-deck]-<phone|desktop>.png. Only when PD_SHOTS=1.
// runover: a real run lost by 3 Concedes. deep / won: that run's saved record rewritten (3 fights won then
// lost; all 6 won) and pushed into the running app's store, because a finished run can only be shown the moment its last battle ends.
// Math.random is pinned so light and dark show the same opponents.

const OUT = 'docs/chief/look/m5/built';
const IMAGE_HOST = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';

const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350"><rect width="250" height="350" rx="14" fill="#f4f1e6"/><rect x="10" y="10" width="230" height="330" rx="10" fill="#fff8d8" stroke="#c9b458" stroke-width="4"/><rect x="24" y="48" width="202" height="150" rx="6" fill="#bfe3f2"/><circle cx="125" cy="123" r="42" fill="#7fc4e0"/></svg>`;

test.skip(!process.env.PD_SHOTS, 'screenshots are written only when PD_SHOTS=1');

// Runs in the page: copies the first fight's record into the given stops and ends the run.
async function endRunAs(page: Page, status: 'won' | 'lost') {
  await page.evaluate(async (end) => {
    const { gauntletStore } = await import('/src/gauntlet/session.ts');
    const run = gauntletStore.getState().run!;
    const first = run.results[0];
    const ids = ['t1-scalehand', 't1-daytripper', 'leader-quarry', 't2-forge', 't2-reef', 'champion-tide'];
    const entry = (stop: number, result: 'win' | 'loss', seed: number) => ({ stop, opponentId: ids[stop], result, battle: { ...first.battle!, seed, result } });
    const wonStops = end === 'won' ? ids.map((_, stop) => stop) : [0, 1, 2];
    const lostAt = end === 'won' ? [1] : [3, 3, 3]; // a won run lost one life; a lost run lost all three
    const losses = lostAt.map((stop, i) => entry(stop, 'loss', 950 + i));
    const wins = wonStops.map((stop) => entry(stop, 'win', 900 + stop));
    const results = [...wins.filter((w) => w.stop < lostAt[0]), ...losses, ...wins.filter((w) => w.stop >= lostAt[0])];
    gauntletStore.getState().setRun({ ...run, results, outcome: end, phase: 'over', stop: end === 'won' ? 6 : 3, lives: end === 'won' ? 2 : 0, inProgress: undefined });
  }, status);
}

for (const vp of [{ name: 'phone', width: 390, height: 844 }, { name: 'desktop', width: 1280, height: 800 }])
  for (const theme of THEMES) {
    test.describe(`run over at ${vp.width}x${vp.height}, ${theme}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.width < 700, hasTouch: vp.width < 700, deviceScaleFactor: 1 });
    test.beforeEach(({ page }) => useTheme(page, theme));

      async function shot(page: Page, name: string) {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(250);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${name}: horizontal scroll`).toBe(true);
        mkdirSync(`${OUT}/${theme}`, { recursive: true });
        await page.screenshot({ path: `${OUT}/${theme}/gauntlet-${name}-${vp.name}.png` });
      }

      test('lost, deep, won', async ({ page }) => {
        test.setTimeout(120_000);
        await page.addInitScript(() => { Math.random = () => 0.37; });
        await page.route(IMAGE_HOST, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER }));
        await page.goto('/');
        await page.getByRole('button', { name: 'Start Gauntlet' }).click();
        await page.getByRole('button', { name: /Grass Starter/ }).click();
        await page.getByRole('button', { name: /^Start run with Grass Starter/ }).click();
        await page.getByRole('group', { name: 'Opponents' }).getByRole('button').first().click();
        await page.getByRole('button', { name: /^Battle / }).click();
        for (let i = 0; i < 3; i++) {
          await expect(page.getByTestId('battle-board')).toBeVisible();
          await page.getByTestId('menu').click();
          await page.getByTestId('menu-concede').click();
          await page.getByTestId('confirm-ok').click();
          await expect(page.getByTestId('end-result')).toHaveText('Loss');
          await page.getByRole('button', { name: 'Back' }).click();
          if (i < 2) {
            await page.getByRole('button', { name: 'Skip reward' }).click(); // a loss offers a consolation pair first
            await page.getByRole('button', { name: /^Battle again / }).click();
          }
        }
        await expect(page.getByRole('heading', { name: 'Out of lives' })).toBeVisible();
        await shot(page, 'runover');

        await endRunAs(page, 'lost');
        await expect(page.getByText(/beat you at fight 4 of 6/)).toBeVisible();
        await shot(page, 'runover-deep');
        if (vp.name === 'phone') {
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
          await shot(page, 'runover-deck');
        }

        await endRunAs(page, 'won');
        await expect(page.getByRole('heading', { name: 'Champion beaten' })).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, 0));
        await shot(page, 'runover-won');
      });
    });
  }
