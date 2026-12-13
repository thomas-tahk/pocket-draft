import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

// #155: screenshots of the Gauntlet run-over screen at 390x844 and 1280x800, light and dark, to
// docs/chief/look/m5/built/<light|dark>/gauntlet-runover-<phone|desktop>.png (and -won-). Only when PD_SHOTS=1.
// Real run: 3 Concede losses. The "won" variant rewrites that saved run into a clean sweep of 6 fights.

const OUT = 'docs/chief/look/m5/built';
const KEY = 'pocket-draft-gauntlet';
const IMAGE_HOST = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';

test.skip(!process.env.PD_SHOTS, 'screenshots are written only when PD_SHOTS=1');

for (const vp of [{ name: 'phone', width: 390, height: 844 }, { name: 'desktop', width: 1280, height: 800 }])
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`run over at ${vp.width}x${vp.height}, ${theme}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.width < 700, hasTouch: vp.width < 700, deviceScaleFactor: 1, colorScheme: theme });

      async function shot(page: Page, name: string) {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(250);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${name}: horizontal scroll`).toBe(true);
        mkdirSync(`${OUT}/${theme}`, { recursive: true });
        await page.screenshot({ path: `${OUT}/${theme}/gauntlet-${name}-${vp.name}.png`, fullPage: true });
      }

      test('lost and won', async ({ page }) => {
        test.setTimeout(120_000);
        await page.route(IMAGE_HOST, (route) => route.abort());
        await page.goto('/');
        await page.getByRole('button', { name: 'Start Gauntlet' }).click();
        await page.getByRole('button', { name: /Grass Starter/ }).click();
        await page.getByRole('button', { name: /^Start run with Grass Starter/ }).click();
        await page.getByRole('group', { name: 'Opponents' }).getByRole('button').first().click();
        await page.getByRole('button', { name: /^Battle / }).click();
        const concede = async () => {
          await expect(page.getByTestId('battle-board')).toBeVisible();
          await page.getByTestId('menu').click();
          await page.getByTestId('menu-concede').click();
          await page.getByTestId('confirm-ok').click();
          await expect(page.getByTestId('end-result')).toHaveText('Loss');
          await page.getByRole('button', { name: 'Back' }).click();
        };
        for (let i = 0; i < 3; i++) {
          await concede();
          if (i < 2) await page.getByRole('button', { name: /^Battle again / }).click();
        }
        await expect(page.getByRole('heading', { name: 'Gauntlet lost' })).toBeVisible();
        await shot(page, 'runover');

        // A deeper run: three fights won (rewritten from the real record), then one last life lost at fight 4.
        await page.reload();
        await page.getByRole('button', { name: 'Start Gauntlet' }).click();
        await page.getByRole('button', { name: /Grass Starter/ }).click();
        await page.getByRole('button', { name: /^Start run with Grass Starter/ }).click();
        await page.getByRole('group', { name: 'Opponents' }).getByRole('button').first().click();
        await page.getByRole('button', { name: /^Battle / }).click();
        await concede();
        await page.evaluate((k) => {
          const all = JSON.parse(localStorage.getItem(k)!);
          const run = all.state.run;
          const first = run.results[0];
          const won = ['t1-scalehand', 't1-daytripper', 'leader-quarry'].map((opponentId, stop) => ({ stop, opponentId, result: 'win', battle: { ...first.battle, seed: 900 + stop, result: 'win' } }));
          Object.assign(run, { results: [...won, { ...first, stop: 3, opponentId: 't2-forge' }], stop: 3, options: ['t2-forge', 't2-reef'], opponentId: 't2-forge', lives: 1, phase: 'fight', inProgress: undefined });
          localStorage.setItem(k, JSON.stringify(all));
        }, KEY);
        await page.reload();
        await page.getByRole('button', { name: 'Continue Gauntlet' }).click();
        await page.getByRole('button', { name: /^Battle again|^Battle / }).click();
        await concede();
        await expect(page.getByRole('heading', { name: 'Gauntlet lost' })).toBeVisible();
        await shot(page, 'runover-deep');
      });
    });
  }
