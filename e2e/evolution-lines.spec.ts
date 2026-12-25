import { THEMES, useTheme } from './helpers/theme';
import { test, expect, type Page } from '@playwright/test';

// Evolution-line help in the deckbuilder, at phone size. A draft saved at the
// deckbuilding step holds a Stage 2, two Stage 1s, Rare Candy and 16 Basics.

import { BASICS, BLASTOISE, RAICHU, NO_RAICHU_PICKS, seed, PICKS } from './helpers/deckbuild';

const SHOTS = 'verify-evidence/evolution-lines';

// Two of each of the first n Basics.
const basics = (n: number) => Object.fromEntries(BASICS.slice(0, n).map((id) => [id, 2]));
const count = (page: Page, n: number) => expect(page.getByText(`Deck: ${n} / 20`)).toBeVisible();
const deckList = (page: Page) => page.getByRole('complementary');
const add = (page: Page, name: string) => page.getByRole('button', { name: `+ Add ${name}`, exact: true }).first().click();
const inDeck = (page: Page, name: string) => deckList(page).getByRole('button', { name: new RegExp(`^${name}, \\d in deck`) });
const toggleDeck = (page: Page) => page.getByRole('button', { name: /^Deck \(\d+\/20\)/ });
const openDeck = async (page: Page) => {
  if (!(await deckList(page).isVisible())) await toggleDeck(page).click();
};

// Opens the card's own view, takes one copy out, closes.
async function takeOne(page: Page, name: string) {
  await openDeck(page);
  await inDeck(page, name).click();
  await page.getByRole('button', { name: new RegExp(`^Take one ${name} out`) }).click();
  await page.getByRole('button', { name: 'Done' }).click();
}
const swapDialog = (page: Page) => page.getByRole('dialog', { name: 'Deck is full' });

const takeOutChoice = (page: Page, copy: string) => swapDialog(page).getByRole('button', { name: new RegExp(`^Take out ${copy}`) });

async function takeOut(page: Page, copies: string[]) {
  for (const copy of copies) await takeOutChoice(page, copy).click();
  await swapDialog(page).getByRole('button', { name: 'Swap', exact: true }).click();
  await expect(swapDialog(page)).toBeHidden();
}

// The deck is locked in: a draft loaded from storage lands on Home, its run waiting.
const finalized = (page: Page) => expect(page.getByRole('button', { name: 'Continue run' })).toBeVisible();

async function noSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

async function shoot(page: Page, name: string) {
  // Lazy images off screen never load: wait for the ones in view.
  await page.waitForFunction(() => [...document.images].every((i) => i.complete || i.getBoundingClientRect().top > window.innerHeight || i.getBoundingClientRect().bottom < 0));
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

test('adding an evolution brings its lower stages, Undo reverts, and a fix lets you choose what comes out', async ({ page }) => {
  test.setTimeout(60_000);
  // One pick is one copy: each Basic drafted twice so it can be added twice.
  await seed(page, {}, { picks: [...PICKS, ...BASICS] });

  await add(page, 'Blastoise');
  await count(page, 3);
  await openDeck(page);
  for (const name of ['Squirtle', 'Wartortle', 'Blastoise']) await expect(inDeck(page, name)).toHaveCount(1);
  await expect(page.getByTestId('deck-notice')).toContainText('Added Squirtle and Wartortle with Blastoise');
  await shoot(page, 'auto-add-phone');
  await page.getByRole('button', { name: 'Undo' }).click();
  await count(page, 0);

  // A full deck with a dead evolution: Raichu whose Pikachu was taken out.
  await add(page, 'Raichu');
  await takeOne(page, 'Pikachu');
  for (const id of ['Pinsir', 'Jynx', 'Stunfisk', 'Wobbuffet', 'Sudowoodo', 'Zangoose', 'Volbeat', 'Dhelmise', 'Heatmor']) {
    await add(page, id);
    await add(page, id);
  }
  await add(page, 'Bruxish');
  await count(page, 20);

  await expect(inDeck(page, 'Raichu')).toHaveAccessibleName(/No Pikachu/);
  await expect(page.getByRole('button', { name: "1 card can't be played" })).toBeVisible();
  // The missing card is listed first in the card list.
  await expect(page.locator('main section').first()).toContainText('Your deck needs');
  await expect(page.locator('main section').first().getByRole('button', { name: '+ Add Pikachu' })).toBeEnabled();
  await noSidewaysScroll(page);
  await shoot(page, 'warning-phone');
  await page.getByRole('button', { name: "1 card can't be played" }).click();
  await shoot(page, 'warning-list-phone');

  await page.getByRole('button', { name: 'Swap in Pikachu' }).click();
  await expect(swapDialog(page)).toContainText('Choose 1 card to take out');
  await expect(swapDialog(page).getByRole('button', { name: 'Swap', exact: true })).toBeDisabled();
  await shoot(page, 'choose-phone');
  await swapDialog(page).getByRole('button', { name: /^Take out Bruxish/ }).click();
  await swapDialog(page).getByRole('button', { name: 'Swap', exact: true }).click();

  await count(page, 20);
  await expect(inDeck(page, 'Pikachu')).toHaveCount(1);
  await expect(inDeck(page, 'Bruxish')).toHaveCount(0);
  await expect(page.getByText(/can't be played/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Finalize deck' }).click();
  await finalized(page);
});

test('cancelling the choice changes nothing, and finalizing with a dead card stays possible', async ({ page }) => {
  await seed(page, { [RAICHU]: 2, ...basics(9) });
  await count(page, 20);
  await openDeck(page);

  await page.getByRole('button', { name: 'Swap in Pikachu' }).click();
  await swapDialog(page).getByRole('button', { name: 'Cancel' }).click();
  await count(page, 20);
  await expect(inDeck(page, 'Pikachu')).toHaveCount(0);

  await page.getByRole('button', { name: 'Finalize anyway' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('Raichu ×2');
  await shoot(page, 'finalize-anyway-phone');
  await confirm.getByRole('button', { name: 'Go back' }).click();
  await page.getByRole('button', { name: 'Finalize anyway' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize anyway' }).click();
  await finalized(page);
});

test('Fix all adds every missing card, the player picks what comes out, and Undo reverts it', async ({ page }) => {
  await seed(page, { [BLASTOISE]: 1, [RAICHU]: 1, ...basics(9) });
  await count(page, 20);
  await expect(page.getByRole('button', { name: "2 cards can't be played" })).toBeVisible();

  // By keyboard: Escape leaves the choice, and focus goes back to the button that opened it.
  await page.getByRole('button', { name: 'Fix all' }).press('Enter');
  await expect(swapDialog(page).locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(swapDialog(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Fix all' })).toBeFocused();
  await count(page, 20);

  await openDeck(page);
  await page.getByRole('button', { name: 'Fix all' }).click();
  await expect(swapDialog(page)).toContainText('Choose 3 cards to take out');
  await takeOut(page, ['Pinsir, copy 1', 'Jynx, copy 1', 'Stunfisk, copy 1']);
  await count(page, 20);
  for (const name of ['Squirtle', 'Wartortle', 'Pikachu', 'Blastoise', 'Raichu', 'Pinsir', 'Jynx', 'Stunfisk']) {
    await expect(inDeck(page, name), name).toHaveCount(1);
  }
  for (const name of ['Wobbuffet', 'Sudowoodo', 'Zangoose', 'Volbeat', "Team Rocket's Mr\\. Mime", 'Dhelmise']) {
    await expect(inDeck(page, name), name).toHaveAccessibleName(/, 2 in deck/);
  }
  await expect(page.getByText(/can't be played/)).toHaveCount(0);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(inDeck(page, 'Squirtle')).toHaveCount(0);
  await expect(page.getByRole('button', { name: "2 cards can't be played" })).toBeVisible();
});

for (const theme of THEMES) {
  test(`desktop, ${theme}: the warning and the choice fit`, async ({ page }) => {
    await useTheme(page, theme);
    await page.setViewportSize({ width: 1280, height: 800 });
    await seed(page, { [BLASTOISE]: 2, [RAICHU]: 2, ...basics(8) });
    await noSidewaysScroll(page);
    await shoot(page, `warning-desktop-${theme}`);
    await page.getByRole('button', { name: 'Fix all' }).click();
    await shoot(page, `choose-desktop-${theme}`);
    await swapDialog(page).getByRole('button', { name: 'Cancel' }).click();
    await takeOne(page, 'Pinsir');
    await takeOne(page, 'Pinsir');
    await page.getByRole('button', { name: 'Add Pikachu', exact: true }).click();
    await shoot(page, `auto-add-desktop-${theme}`);

    await page.setViewportSize({ width: 390, height: 844 });
    await noSidewaysScroll(page);
    await shoot(page, `warning-phone-${theme}`);
  });
}

const confirmBox = (page: Page) => page.getByRole('alertdialog', { name: 'Finalize deck' });
const finalizeAnyway = (page: Page) => page.getByRole('button', { name: 'Finalize anyway' });
const heading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Deckbuilding' });

test('removing a card with the confirm open closes it: a 19-card deck cannot be locked', async ({ page }) => {
  await seed(page, { [RAICHU]: 2, ...basics(9) });
  await finalizeAnyway(page).click();
  await takeOne(page, 'Pinsir');
  await count(page, 19);
  await expect(confirmBox(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Finalize deck' })).toBeDisabled();
});

test('a fix made with the confirm open closes it, and Undo does not bring it back', async ({ page }) => {
  await seed(page, { [RAICHU]: 2, ...basics(9) });
  await finalizeAnyway(page).click();
  await page.getByRole('button', { name: 'Fix all' }).click();
  await takeOut(page, ['Pinsir, copy 1']);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(finalizeAnyway(page)).toBeVisible();
  await expect(confirmBox(page)).toHaveCount(0);
});

test('Escape closes the confirm after focus has left it', async ({ page }) => {
  await seed(page, { [RAICHU]: 2, ...basics(9) });
  await finalizeAnyway(page).click();
  await heading(page).click();
  await page.keyboard.press('Escape');
  await expect(confirmBox(page)).toHaveCount(0);
});

test('+ on an evolution at 19 cards opens the choice', async ({ page }) => {
  await seed(page, { ...basics(9), 'B4-029': 1 });
  await count(page, 19);
  await add(page, 'Blastoise');
  await expect(swapDialog(page)).toContainText('Choose 2 cards to take out');
});

test('+ on a plain Basic at 20 opens the choice', async ({ page }) => {
  await seed(page, basics(10));
  await count(page, 20);
  await add(page, 'Bruxish');
  await expect(swapDialog(page)).toContainText('Adding Bruxish. Choose 1 card to take out.');
  await takeOut(page, ['Pinsir, copy 2']);
  await count(page, 20);
  await openDeck(page);
  await expect(inDeck(page, 'Bruxish')).toHaveCount(1);
});

test('one shop ticket allows one copy, also through the choice', async ({ page }) => {
  await seed(page, basics(10), { bought: ['A1-219'] });
  await add(page, 'Erika');
  await takeOut(page, ['Pinsir, copy 1']);
  await openDeck(page);
  await expect(inDeck(page, 'Erika')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '+ Add Erika' })).toBeDisabled();
});

test('the choice marks dead cards and the one being fixed, which can still be taken out', async ({ page }) => {
  await seed(page, { [BLASTOISE]: 1, [RAICHU]: 1, ...basics(9) });
  await openDeck(page);
  await page.getByRole('button', { name: 'Swap in Pikachu' }).click();
  await expect(takeOutChoice(page, 'Raichu')).toHaveAccessibleName('Take out Raichu (being fixed)');
  await expect(takeOutChoice(page, 'Blastoise')).toHaveAccessibleName("Take out Blastoise (can't play)");
  await expect(swapDialog(page).locator('.dead-flag')).toHaveText(["Can't play", 'Being fixed']);
  await shoot(page, 'choose-marked-phone');
  await page.setViewportSize({ width: 1280, height: 800 });
  await shoot(page, 'choose-marked-desktop');
  await takeOutChoice(page, 'Raichu').click();
  await expect(takeOutChoice(page, 'Raichu')).toHaveAttribute('aria-pressed', 'true');
});

test('Remove on a dead card says how many, and Undo brings them back', async ({ page }) => {
  // No fix to offer: Raichu was not drafted, so its Pikachu is not in the collection.
  await seed(page, { [RAICHU]: 2, ...basics(9) }, { picks: NO_RAICHU_PICKS });
  await openDeck(page);
  await page.getByRole('button', { name: 'Remove Raichu ×2' }).click();
  await count(page, 18);
  await expect(page.getByTestId('deck-notice')).toContainText('Took out Raichu ×2.');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
  await page.keyboard.press('Enter');
  await count(page, 20);
  await expect(heading(page)).toBeFocused();
});

test('Undo and Dismiss send focus back to where the change started', async ({ page }) => {
  await seed(page);
  const plus = page.getByRole('button', { name: '+ Add Blastoise', exact: true });
  for (const name of ['Undo', 'Dismiss']) {
    await plus.press('Enter');
    await page.getByRole('button', { name, exact: true }).press('Enter');
    await expect(plus, name).toBeFocused();
  }
});

test('a Fix all that cannot fit is not offered, and the list says what to do', async ({ page }) => {
  const stage2 = ['C1-031', 'C1-071', 'B4b-073', 'B4b-080', 'B4b-164', 'B3a-033', 'B3a-048', 'B1a-034', 'B1-027', 'B1-043'];
  await seed(page, Object.fromEntries(stage2.map((id) => [id, 2])), { picks: [...stage2, ...BASICS.slice(0, 10)] });
  await count(page, 20);
  await openDeck(page);
  await expect(page.getByRole('button', { name: "20 cards can't be played" })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fix all' })).toHaveCount(0);
  await expect(page.getByText('Too many to fix at once. Fix them one at a time.')).toBeVisible();
});
