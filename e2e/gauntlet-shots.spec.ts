import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { THEMES, useTheme } from './helpers/theme';

// #151: screenshots of the Gauntlet screens (Home, starter pick, route) at 390x844 and 1280x800, light and dark.
// Written to docs/chief/look/m5/built/<light|dark>/gauntlet-<screen>-<phone|desktop>.png, only when PD_SHOTS=1,
// so a plain e2e run leaves tracked files alone. Card images are answered with a local placeholder.

const OUT = 'docs/chief/look/m5/built';
const IMAGE_HOST = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350">
<rect width="250" height="350" rx="14" fill="#f4f1e6"/>
<rect x="10" y="10" width="230" height="330" rx="10" fill="#fff8d8" stroke="#c9b458" stroke-width="4"/>
<rect x="24" y="48" width="202" height="150" rx="6" fill="#bfe3f2"/>
<circle cx="125" cy="123" r="42" fill="#7fc4e0"/>
<rect x="24" y="22" width="120" height="14" rx="7" fill="#8a8466"/>
<rect x="24" y="214" width="150" height="10" rx="5" fill="#8a8466"/>
</svg>`;

test.skip(!process.env.PD_SHOTS, 'screenshots are written only when PD_SHOTS=1');

for (const vp of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone375', width: 375, height: 812 },
]) for (const theme of THEMES) {
  test.describe(`gauntlet screens at ${vp.width}x${vp.height}, ${theme}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.width < 700, hasTouch: vp.width < 700, deviceScaleFactor: 1 });
    test.beforeEach(({ page }) => useTheme(page, theme));

    async function shot(page: Page, name: string) {
      await page.waitForFunction(() =>
        [...document.images].every((i) => {
          const r = i.getBoundingClientRect();
          return !(r.bottom > 0 && r.top < innerHeight) || (i.complete && i.naturalWidth > 0);
        }),
      );
      await page.mouse.move(0, 0); // no hover left on a button
      await page.waitForTimeout(250);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${name}: horizontal scroll`).toBe(true);
      mkdirSync(`${OUT}/${theme}`, { recursive: true });
      await page.screenshot({ path: `${OUT}/${theme}/gauntlet-${name}-${vp.name}.png` });
    }

    // The saved run, moved to the step after a win at `stop` (an Energy choice when `phase` is 'energy').
    async function atStep(page: Page, stop: number, phase: 'reward' | 'energy', result: 'win' | 'loss' = 'win') {
      await page.evaluate(([stop, phase, result]) => {
        const all = JSON.parse(localStorage.getItem('pocket-draft-gauntlet')!);
        const run = all.state.run;
        run.results = [{ stop, opponentId: run.options[0], result }];
        Object.assign(run, { stop: result === 'win' ? stop + 1 : stop, phase });
        if (result === 'loss') run.lives = 2;
        localStorage.setItem('pocket-draft-gauntlet', JSON.stringify(all));
      }, [stop, phase, result] as const);
      await page.reload();
      await page.getByRole('button', { name: 'Continue Gauntlet' }).click();
    }

    test('reward, swap, energy', async ({ page }) => {
      test.skip(vp.name === 'phone375');
      await page.route(IMAGE_HOST, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER }));
      await page.goto('/');
      await page.getByRole('button', { name: 'Start Gauntlet' }).click();
      await page.getByRole('button', { name: /Grass Starter/ }).click();
      await page.getByRole('button', { name: /^Start run/ }).click();
      await atStep(page, 0, 'reward');
      await expect(page.getByRole('heading', { name: 'Pick a reward' })).toBeVisible();
      await shot(page, 'reward');
      await page.locator('.g-offer').first().getByRole('button').click();
      await expect(page.getByRole('button', { name: 'Confirm swap' })).toBeDisabled();
      await shot(page, 'swap-empty');
      const need = Number(/Tap (\d+) cards/.exec((await page.locator('.g-head p').textContent())!)![1]);
      for (const i of [2, 5, 8, 11].slice(0, need)) await page.locator('.g-slot').nth(i).click();
      await expect(page.getByRole('button', { name: 'Confirm swap' })).toBeEnabled();
      await shot(page, 'swap');
      await atStep(page, 2, 'energy');
      await expect(page.getByRole('heading', { name: 'Add a second Energy type?' })).toBeVisible();
      await shot(page, 'energy');
      expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), 'energy: the bar sits at the foot with no extra scroll').toBe(true);
      await atStep(page, 1, 'reward', 'loss');
      await expect(page.getByRole('heading', { name: 'Take a pair anyway' })).toBeVisible();
      await expect(page.getByRole('img', { name: '2 of 3 lives left' })).toBeVisible();
      await shot(page, 'reward-consolation');
    });

    test('home, starter, route', async ({ page }) => {
      await page.route(IMAGE_HOST, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER }));
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Start Gauntlet' })).toBeVisible();
      const narrow = vp.name === 'phone375';
      if (!narrow) await shot(page, 'home');
      await page.getByRole('button', { name: 'Start Gauntlet' }).click();
      await page.getByRole('button', { name: /Grass Starter/ }).click();
      if (!narrow) await shot(page, 'starter');
      await page.getByRole('button', { name: /^Start run/ }).click();
      await expect(page.getByRole('heading', { name: 'Fight 1 of 6' })).toBeVisible();
      await shot(page, 'route');
      if (narrow) return;
      // One life gone, as after a loss.
      await page.evaluate(() => {
        const all = JSON.parse(localStorage.getItem('pocket-draft-gauntlet')!);
        all.state.run.lives = 2;
        localStorage.setItem('pocket-draft-gauntlet', JSON.stringify(all));
      });
      await page.reload();
      await page.getByRole('button', { name: 'Continue Gauntlet' }).click();
      await expect(page.getByRole('img', { name: '2 of 3 lives left' })).toBeVisible();
      await shot(page, 'route-life-lost');
    });
  });
}
