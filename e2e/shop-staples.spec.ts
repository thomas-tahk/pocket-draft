import { test, expect } from '@playwright/test';
import { draftTwenty } from './helpers/draft';
import { readFileSync } from 'node:fs';

// #137/#138: the shop shows Rare Candy and sells Trainers only (no Pokémon shelf).
// Card images are blocked in this sandbox, so the CDN is answered with a placeholder.
const IMAGE_HOST = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350"><rect width="250" height="350" rx="14" fill="#f4f1e6"/></svg>`;
const OUT = 'docs/chief/look/m4-fixes';

for (const [w, h] of [[390, 844], [1440, 900]]) {
  test(`shop shows Rare Candy and no Pokémon shelf at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.route(IMAGE_HOST, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER }));
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    await draftTwenty(page);
    await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();

    await expect(page.getByRole('button', { name: '+ Add Rare Candy' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Generic staple Trainers/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /EX \/ Mega-EX/ })).toHaveCount(0);
    await expect(page.locator('main .shelf-cell')).not.toHaveCount(0);
    // Every shelf card is a Trainer: none carries an ex marker.
    await expect(page.locator('main .shelf-cell [title*=" EX "], main .shelf-cell [title*="Mega-EX"]')).toHaveCount(0);
    if (process.env.SHOP_SHOT) await page.screenshot({ path: `${OUT}/shop-${w}.png`, fullPage: true });
  });
}

// Owner 2026-12-24: a drafted staple stays for sale until you hold 2.
test('a drafted staple sells its second copy only, and a ticket cannot buy a third', async ({ page }) => {
  const cards = JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as { id: string; name: string }[];
  const sabrina = cards.find((c) => c.id === 'A1-225')!;
  const picks = Array<string>(20).fill(cards[0].id);
  picks[0] = sabrina.id;
  await page.addInitScript((pickIds) => {
    const state = { pickIds, offerIds: [], packOffers: [], shopPurchasedIds: [], shopFinalized: false, deck: {}, deckFinalized: false, history: [], run: null };
    localStorage.setItem('pocket-draft-v0.4', JSON.stringify({ version: 3, state }));
  }, picks);
  await page.goto('/');

  const add = page.getByRole('button', { name: `+ Add ${sabrina.name}` });
  const shelfCell = page.locator('main .shelf-cell', { has: add });
  await expect(shelfCell).toContainText('Have 1');
  await add.click();
  await expect(add).toBeDisabled();
  await expect(shelfCell).toContainText('×1');
  await expect(page.getByText('Tickets: 3 / 4')).toBeVisible();
});

// A draft saved before the shelf changed can hold a card the shop no longer sells.
test('a bought card that left the shop can be returned for its ticket, not bought again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const cards = JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as { id: string; name: string }[];
  const lillie = cards.find((c) => c.id === 'A3-155')!;
  await page.addInitScript(([pick, bought]) => {
    const state = { pickIds: Array<string>(20).fill(pick), offerIds: [], packOffers: [], shopPurchasedIds: [bought], shopFinalized: false, deck: {}, deckFinalized: false, history: [], run: null };
    localStorage.setItem('pocket-draft-v0.4', JSON.stringify({ version: 3, state }));
  }, [cards[0].id, lillie.id]);
  await page.goto('/');

  await expect(page.getByText('Tickets: 3 / 4')).toBeVisible();
  await expect(page.getByRole('button', { name: `+ Add ${lillie.name}` })).toBeDisabled();
  if (process.env.REFUND_SHOT) await page.screenshot({ path: process.env.REFUND_SHOT, fullPage: true });
  await page.getByRole('button', { name: `− Remove ${lillie.name}` }).click();

  await expect(page.getByText('Tickets: 4 / 4')).toBeVisible();
  await expect(page.getByRole('button', { name: `+ Add ${lillie.name}` })).toHaveCount(0);
});
