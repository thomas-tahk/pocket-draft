import { test, expect, type Locator, type Page } from '@playwright/test';

// A keyboard user gets the card preview on any Gauntlet card face, or the button around one, as the
// draft and deckbuild tiles give it (#156). Screens: starter, route, reward, swap, run over.

test.use({ hasTouch: false, isMobile: false, viewport: { width: 1280, height: 800 } });

const KEY = 'pocket-draft-gauntlet';
const preview = (page: Page) => page.getByTestId('card-preview');

// Focus by keyboard (a key press first puts the app in keyboard mode), then the preview must show; Escape hides it.
async function focusShowsPreview(page: Page, target: Locator, what: string) {
  await page.mouse.move(2, 2); // a resting pointer over a face would show a hover preview too
  await page.keyboard.press('Shift');
  await target.focus();
  await expect(preview(page), `${what}: preview on keyboard focus`).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview(page), `${what}: Escape hides it`).toHaveCount(0);
  await page.getByRole('heading', { level: 1 }).focus();
}

async function setRun(page: Page, patch: Record<string, unknown>) {
  await page.evaluate(([k, p]) => {
    const all = JSON.parse(localStorage.getItem(k as string)!);
    Object.assign(all.state.run, p);
    localStorage.setItem(k as string, JSON.stringify(all));
  }, [KEY, patch] as const);
  await page.reload();
  await page.getByRole('button', { name: /(Continue|Start) Gauntlet/ }).click();
}

test('keyboard focus previews Gauntlet card faces and the buttons around them', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start Gauntlet' }).click();

  // starter: the button around three faces, then the list's own faces
  await focusShowsPreview(page, page.getByRole('button', { name: /Grass Starter/ }), 'starter button');
  await page.getByRole('button', { name: /Grass Starter/ }).click();
  await focusShowsPreview(page, page.locator('#g-starter-list .g-face .tile-sm').first(), 'starter list face');
  await page.getByRole('button', { name: /^Start run with/ }).click();

  // route: the opponent button, then a face in its list
  await focusShowsPreview(page, page.getByRole('group', { name: 'Opponents' }).getByRole('button').first(), 'opponent button');
  await focusShowsPreview(page, page.locator('.g-list:visible .g-face .tile-sm').first(), 'opponent list face');

  // reward: the offer's faces
  const run = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).state.run, KEY);
  await setRun(page, { phase: 'reward', stop: 1, opponentId: run.options[0], results: [{ stop: 0, opponentId: run.options[0], result: 'win' }] });
  await focusShowsPreview(page, page.locator('.g-offer .g-face .tile-sm').first(), 'offer face');

  // swap: the cards coming in, and the deck slot buttons
  await page.getByRole('button', { name: /^Take / }).first().click();
  await focusShowsPreview(page, page.locator('.g-coming .g-face .tile-sm').first(), 'coming-in face');
  await focusShowsPreview(page, page.locator('.g-slot').first(), 'deck slot button');

  // run over: the final deck's faces
  await setRun(page, { phase: 'fight', stop: 0, lives: 1, results: [], opponentId: run.options[0], inProgress: undefined });
  await page.getByRole('button', { name: /^Battle / }).click();
  await page.getByTestId('menu').click();
  await page.getByTestId('menu-concede').click();
  await page.getByTestId('confirm-ok').click();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Out of lives' })).toBeVisible();
  await focusShowsPreview(page, page.locator('.g-over-deck .g-face .tile-sm').first(), 'final deck face');
});
