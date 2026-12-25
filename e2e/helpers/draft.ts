import { expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Drives the real draft: 20 packs, skip shop, deckbuild to 20, finalize.

type Raw = { id: string; name: string; stage: string };
const stageById = new Map(
  (JSON.parse(readFileSync('public/data/cards.json', 'utf8')) as Raw[]).map((c) => [c.id, c]),
);

export const idOf = (title: string) => title.split(' · ').pop() ?? '';

export async function draftTwenty(page: Page): Promise<Set<string>> {
  const picked = new Set<string>();
  const held = new Map<string, number>();
  for (let pack = 1; pack <= 20; pack++) {
    await expect(page.getByText(`Pack ${pack} / 20`)).toBeVisible();
    const offer = page.locator('main button[title]');
    await expect(offer).toHaveCount(5);
    const ids = (await offer.evaluateAll((els) => els.map((e) => e.getAttribute('title') ?? ''))).map(idOf);
    // A name picked twice never comes back.
    for (const id of ids) expect(held.get(stageById.get(id)!.name) ?? 0, `pack ${pack} re-offered ${id}`).toBeLessThan(2);
    const id = ids.find((i) => stageById.get(i)!.stage === 'Basic') ?? ids[0];
    const name = stageById.get(id)!.name;
    picked.add(id);
    held.set(name, (held.get(name) ?? 0) + 1);
    await offer.nth(ids.indexOf(id)).click();
  }
  return picked;
}

// The draft gives 20 copies; a card that had to be backed out leaves room for free expansions.
export async function buildFromDraft(page: Page) {
  await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
  const drafted = page.locator('section', { has: page.getByRole('heading', { name: /^Your draft/ }) });
  await fillFrom(drafted);
  await fillFrom(page.locator('main'));
  await expect(page.getByText('Deck: 20 / 20')).toBeVisible();
  await page.getByRole('button', { name: 'Finalize deck' }).click();
}

// Adds up to two copies of every card in the section, in order, until 20.
// An evolution brings its lower stages; one that no longer fits asks what to take out, so back out.
// At 20 every "+" still works (it asks what to take out), so the count is what ends the loop.
export async function fillFrom(section: Locator) {
  const plus = section.getByRole('button', { name: '+' });
  const full = section.page().getByRole('dialog', { name: 'Deck is full' });
  for (let i = 0; i < (await plus.count()); i++) {
    for (let copy = 0; copy < 2 && (await plus.nth(i).isEnabled()); copy++) {
      if (await section.page().getByText('Deck: 20 / 20').isVisible()) return;
      await plus.nth(i).click();
      if (!(await full.isVisible())) continue;
      await full.getByRole('button', { name: 'Cancel' }).click();
      break;
    }
  }
}


// A whole real draft, ending on the review screen with the first run active.
export async function draftRealDeck(page: Page) {
  await page.getByRole('button', { name: 'Start draft' }).click();
  await draftTwenty(page);
  await page.getByRole('button', { name: 'Skip shop' }).click();
  await buildFromDraft(page);
}
