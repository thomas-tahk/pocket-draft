import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { playBattleToEnd } from './helpers/play';

// Verify-skill journey "practice battle": Home -> Auto-draft -> Home -> Practice -> play the whole
// game by touch gestures -> end screen. Screenshots land in verify-evidence/practice/<WxH>/.
// Only the Auto-draft shortcut is not a real user path (it replaces the 20-pack draft).

const SIZES = [{ w: 390, h: 844 }, { w: 1280, h: 800 }];

for (const { w, h } of SIZES) {
  test.describe(`${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h } });

    test(`practice battle played to its end at ${w}x${h}`, async ({ page, request }) => {
      test.setTimeout(600_000);
      const dir = `verify-evidence/practice/${w}x${h}`;
      mkdirSync(dir, { recursive: true });
      const shot = async (name: string) => { await page.screenshot({ path: `${dir}/${name}.png` }); };

      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Practice' })).toBeDisabled();
      await shot('01-home-no-deck');
      await page.getByRole('button', { name: 'Auto-draft (test)' }).click();
      await expect(page.getByRole('button', { name: 'Next battle' })).toBeVisible();
      await shot('02-deck-review');

      await page.getByRole('button', { name: /^Home$/ }).click();
      await expect(page.getByRole('button', { name: 'Practice' })).toBeEnabled();
      await shot('03-home-with-deck');
      await page.getByRole('button', { name: 'Practice' }).click();
      await expect(page.getByTestId('battle-board')).toBeVisible();

      const view = await playBattleToEnd({ page, api: request, shot });
      expect(view.phase).toBe('over');
      const end = page.getByTestId('end-screen');
      await expect(end).toBeVisible();
      await expect(end.getByTestId('end-reason')).not.toHaveText('Concede');
      await page.waitForFunction(() => [...document.images].every((i) => i.complete));
      await shot('04-end-screen');
      await end.getByRole('button', { name: 'Back' }).click();
      await expect(page.getByRole('button', { name: 'Next battle' })).toBeVisible(); // Back lands on the deck screen, not Home
      await shot('05-back-to-deck');
    });
  });
}
