import { test, expect, type Locator, type Page } from '@playwright/test';
import { RAICHU, seed } from './helpers/deckbuild';

// Screenshots only when asked for: SHOTS=/some/dir
const SHOTS = process.env.SHOTS;

// Draft feedback 2026-12-24: editing the deck.

const add = (page: Page, name: string) => page.getByRole('button', { name: `+ Add ${name}`, exact: true }).first().click();

test('the 2nd copy of an evolution brings the 2nd copies of its lower stages', async ({ page }) => {
  await seed(page);
  await add(page, 'Blastoise');
  await expect(page.getByText('Deck: 3 / 20')).toBeVisible();
  await add(page, 'Blastoise');
  await expect(page.getByText('Deck: 6 / 20')).toBeVisible();
  await expect(page.getByTestId('deck-notice')).toContainText('Added Squirtle and Wartortle with Blastoise');
});

const deckToggle = (page: Page) => page.getByRole('button', { name: /^Deck \(\d+\/20\)/ });
const deckList = (page: Page) => page.getByRole('complementary');
const width = (l: Locator) => l.boundingBox().then((b) => b!.width);
const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

async function shoot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.waitForFunction(() => [...document.images].every((i) => i.complete || i.getBoundingClientRect().top > window.innerHeight || i.getBoundingClientRect().bottom < 0));
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

for (const [label, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1440, height: 900 }]] as const) {
  test(`${label}: the deck list is closed at the start, opens by keyboard, and warnings show while closed`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seed(page, { [RAICHU]: 1, 'B4a-001': 2 });
    await expect(deckList(page)).toBeHidden();
    await expect(deckToggle(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('button', { name: "1 card can't be played" })).toBeVisible();
    await expect(page.locator('.shelf-cell .dead-flag')).toHaveText("Can't play: no Pikachu");
    const main = page.getByRole('main');
    expect(await width(main)).toBeGreaterThan((await width(page.locator('.screen'))) - 2);
    await noSidewaysScroll(page);
    await shoot(page, `deckbuild-closed-${label}`);
    await deckToggle(page).press('Enter');
    await expect(deckList(page)).toBeVisible();
    await noSidewaysScroll(page);
    await shoot(page, `deckbuild-open-${label}`);
    await page.keyboard.press('Escape');
    await expect(deckList(page)).toBeHidden();
    await expect(deckToggle(page)).toBeFocused();
    await page.getByRole('button', { name: "1 card can't be played" }).click();
    await expect(page.getByRole('heading', { name: "Can't be played" })).toBeFocused();
  });

  test(`${label}: a deck card opens large, and copies change there with their lower stages`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seed(page);
    await add(page, 'Blastoise');
    await deckToggle(page).click();
    await deckList(page).getByRole('button', { name: /^Blastoise, 1 in deck/ }).click();
    const card = page.getByRole('dialog', { name: 'Blastoise' });
    await card.getByRole('button', { name: 'Put one more Blastoise in' }).press('Enter');
    await expect(card).toContainText('2 in deck');
    await expect(card).toContainText('Squirtle ×2');
    await expect(card).toContainText('Added Squirtle and Wartortle with Blastoise');
    await expect(card.getByRole('button', { name: 'Put one more Blastoise in' })).toBeDisabled();
    await expect(card.getByRole('heading')).toBeFocused();
    await shoot(page, `deck-card-${label}`);
    await card.getByRole('button', { name: 'Take one Blastoise out' }).click();
    await card.getByRole('button', { name: 'Take one Blastoise out' }).click();
    await expect(card).toContainText('0 in deck');
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
    await expect(deckList(page)).toBeVisible();
    await expect(deckList(page).getByRole('button', { name: /^Squirtle, 2 in deck/ })).toHaveCount(1);
    await expect(deckToggle(page)).toBeFocused();
  });

  test(`${label}: search and filters narrow the collection`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seed(page);
    const cells = page.locator('.shelf-cell');
    const all = await cells.count();
    const search = page.getByRole('searchbox', { name: 'Search by name' });
    await search.fill('blasto');
    await expect(cells).toHaveCount(1);
    await search.fill('zzz');
    await expect(page.getByText('No cards match.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(cells).toHaveCount(all);
    await page.getByRole('combobox', { name: 'Type' }).selectOption('Water');
    await page.getByRole('combobox', { name: 'Kind' }).selectOption('Stage 2');
    await expect(cells).toHaveCount(1);
    await search.scrollIntoViewIfNeeded();
    await noSidewaysScroll(page);
    await shoot(page, `filters-${label}`);
  });
}
