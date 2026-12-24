import { test, expect } from '@playwright/test';
import { seed } from './helpers/deckbuild';

// Draft feedback 2026-12-24: editing the deck.

const add = (page: import('@playwright/test').Page, name: string) => page.getByRole('button', { name: `+ Add ${name}`, exact: true }).first().click();

test('the 2nd copy of an evolution brings the 2nd copies of its lower stages', async ({ page }) => {
  await seed(page);
  await add(page, 'Blastoise');
  await expect(page.getByText('Deck: 3 / 20')).toBeVisible();
  await add(page, 'Blastoise');
  await expect(page.getByText('Deck: 6 / 20')).toBeVisible();
  await expect(page.getByTestId('deck-notice')).toContainText('Added Squirtle and Wartortle with Blastoise');
});
