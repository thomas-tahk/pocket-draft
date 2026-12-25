import { test, expect, type Locator, type Page } from '@playwright/test';
import { BASICS, BLASTOISE, RAICHU, seed } from './helpers/deckbuild';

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
    await expect(card).toContainText('Ready: 2 Squirtle, 2 Wartortle.');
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

const plus = (page: Page, name: string) => page.getByRole('button', { name: `+ Add ${name}`, exact: true });
const openTile = async (page: Page, name: string) => {
  await deckList(page).getByRole('button', { name: new RegExp(`^${name}, \\d in deck`) }).click();
  return page.getByRole('dialog', { name });
};

test('a printing drafted once cannot be added twice', async ({ page }) => {
  await seed(page, {}, { picks: ['B3b-022', RAICHU, ...BASICS, BLASTOISE] });
  const b450 = page.locator('.shelf-cell', { has: page.locator(`[title$="${RAICHU}"]`) });
  await b450.getByRole('button', { name: '+ Add Raichu' }).click();
  await expect(b450.getByRole('button', { name: '+ Add Raichu' })).toBeDisabled();
  await deckToggle(page).click();
  const card = await openTile(page, 'Raichu');
  await expect(card.getByRole('button', { name: 'Put one more Raichu in' })).toBeDisabled();
});

test('two Eevee evolutions bring two Eevee', async ({ page }) => {
  await seed(page, {}, { picks: ['B3-037', 'A2a-010', ...BASICS, BLASTOISE] });
  await plus(page, 'Vaporeon ex').click();
  await plus(page, 'Leafeon ex').click();
  await expect(page.getByText('Deck: 4 / 20')).toBeAttached();
});

test('no empty message while a match is listed under what the deck needs', async ({ page }) => {
  await seed(page, { [RAICHU]: 1 });
  await page.getByRole('searchbox').fill('pikachu');
  await expect(page.getByRole('heading', { name: /^Your deck needs/ })).toBeVisible();
  await expect(page.getByText('No cards match.')).toBeHidden();
});

test('a deck card the collection does not hold can still be opened and taken out', async ({ page }) => {
  await seed(page, { 'A1-001': 1 });
  await deckToggle(page).click();
  const card = await openTile(page, 'Bulbasaur');
  await expect(card.getByRole('button', { name: 'Put one more Bulbasaur in' })).toBeDisabled();
  await card.getByRole('button', { name: 'Take one Bulbasaur out' }).click();
  await expect(card).toContainText('0 in deck');
});

test('Clear all puts the keyboard in the search box', async ({ page }) => {
  await seed(page);
  const search = page.getByRole('searchbox');
  await search.fill('zzz');
  await page.getByRole('button', { name: 'Clear all' }).press('Enter');
  await expect(search).toBeFocused();
});

test('phone: Tab never lands behind the open list', async ({ page }) => {
  await seed(page);
  await deckToggle(page).click();
  await page.getByRole('searchbox').focus();
  const sheetTop = (await deckList(page).boundingBox())!.y;
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    const bottom = await page.evaluate(() => document.activeElement!.closest('main') ? document.activeElement!.getBoundingClientRect().bottom : 0);
    expect(bottom, `tab ${i}`).toBeLessThanOrEqual(sheetTop + 1);
  }
});

test('the card dialog only reports changes made in it, and no toast behind it', async ({ page }) => {
  await seed(page);
  await add(page, 'Blastoise');
  await expect(page.getByTestId('deck-notice')).toBeVisible();
  await deckToggle(page).click();
  const card = await openTile(page, 'Squirtle');
  await expect(card).not.toContainText('Added');
  await expect(page.getByTestId('deck-notice')).toHaveCount(0);
});

for (const width of [1280, 1440]) {
  test(`${width}: the header is one row with the list open, Finalize last, and no ×1`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page, { [RAICHU]: 1, [BASICS[0]]: 2 });
    await deckToggle(page).click();
    const header = page.locator('.screen-header');
    expect((await header.boundingBox())!.height).toBeLessThan(90);
    const finalize = (await page.locator('#finalize-open').boundingBox())!;
    for (const b of await header.locator('.screen-header-actions button:visible').all()) {
      const box = (await b.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(finalize.x + finalize.width + 1);
    }
    await expect(deckList(page)).not.toContainText('×1');
    await expect(page.getByText(/Deck \(3\/20\)/)).toHaveCount(1);
  });
}

for (const [label, width] of [['phone', 390], ['desktop', 1440]] as const) {
  test(`${label}: the header stays at the top of a scrolled deckbuild`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await seed(page);
    await page.mouse.wheel(0, 900);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
    expect((await page.locator('.screen-header').boundingBox())!.y).toBe(0);
  });
}

for (const width of [1100, 1280, 1440]) {
  test(`${width}: three energies and dead cards keep one header row, nothing wrapped`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page, { [RAICHU]: 2, [BLASTOISE]: 2 });
    await page.getByTestId('energy-summary').click();
    for (const type of ['Water', 'Lightning', 'Grass']) {
      const chip = page.locator('.zone-picker-row button').filter({ hasText: type });
      if ((await chip.getAttribute('aria-pressed')) !== 'true') await chip.click();
    }
    await deckToggle(page).click();
    const header = page.locator('.screen-header');
    expect((await header.boundingBox())!.height).toBeLessThan(110); // the note over the dead-card count, beside the buttons
    for (const b of await header.locator('button:visible').all()) {
      const box = (await b.boundingBox())!;
      expect(box.height, (await b.textContent()) ?? "").toBeLessThanOrEqual(46);
      expect(box.y).toBeGreaterThanOrEqual(6);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  });
}

test('on a phone, Energy and Finalize share a row so the header stays short', async ({ page }) => {
  await seed(page);
  await add(page, 'Blastoise');
  const energy = await page.getByTestId('energy-summary').boundingBox();
  const finalize = await page.locator('#finalize-open').boundingBox();
  expect(Math.abs(energy!.y + energy!.height / 2 - finalize!.y - finalize!.height / 2)).toBeLessThan(6);
  await noSidewaysScroll(page);
  await shoot(page, 'phone-header');
});
