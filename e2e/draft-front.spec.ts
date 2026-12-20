import { test, expect, type Page } from '@playwright/test';
import { draftTwenty } from './helpers/draft';

// Draft front and centre: the offers are the middle of the screen, the Drafted list is a closed
// drawer, hover previews sit beside the hovered card and always work, a failed image falls back to a
// face with the card's name, and the deckbuild shows the chosen energy beside the way to battle.

const CDN = '**://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/**';
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350"><rect width="250" height="350" fill="#f4f1e6"/></svg>`;
const OUT = 'verify-evidence/draft-front';
const offers = (page: Page) => page.locator('.offer-grid button');

async function stub(page: Page) {
  await page.route(CDN, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }));
}
async function startDraft(page: Page) {
  await stub(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start draft' }).click();
  await expect(offers(page)).toHaveCount(5);
}
const box = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;

test.describe('desktop', () => {
  test.use({ isMobile: false, hasTouch: false });

  for (const vp of [{ width: 1280, height: 800 }, { width: 1920, height: 1080 }]) {
    test(`offers are horizontally centred and large at ${vp.width}x${vp.height}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await startDraft(page);
      const boxes = await Promise.all((await offers(page).all()).map(box));
      const left = Math.min(...boxes.map((b) => b.x));
      const right = Math.max(...boxes.map((b) => b.x + b.width));
      expect((left + right) / 2, 'centre of the row vs centre of the window').toBeCloseTo(vp.width / 2, -1);
      expect(Math.abs((left + right) / 2 - vp.width / 2)).toBeLessThanOrEqual(2);
      // Bigger than the old 180px tiles, whatever the window.
      expect(boxes[0].width).toBeGreaterThan(vp.width >= 1900 ? 260 : 190);
      expect(Math.max(...boxes.map((b) => b.y + b.height))).toBeLessThanOrEqual(vp.height);
      await page.screenshot({ path: `${OUT}/draft-${vp.width}x${vp.height}.png` });
    });
  }

  test('the Drafted list is closed at the start and toggles without moving the offers', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    const toggle = page.getByRole('button', { name: /^Drafted \(0\)/ });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('drafted-panel')).toBeHidden();
    const before = await Promise.all((await offers(page).all()).map(box));
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('drafted-panel')).toBeVisible();
    const after = await Promise.all((await offers(page).all()).map(box));
    expect(after).toEqual(before);
    await page.screenshot({ path: `${OUT}/drafted-open-1280x800.png` });
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('drafted-panel')).toBeHidden();
  });

  test('after a pick, mouse hover previews every offered card, right beside it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    // Pick with the mouse, as a player does, and leave the pointer where it is.
    await offers(page).nth(2).click();
    await expect(page.getByText('Pack 2 / 20')).toBeVisible();
    const preview = page.getByTestId('card-preview');
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < 5; i++) {
        const tile = offers(page).nth(i);
        const b = await box(tile);
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
        await expect(preview, `round ${round} offer ${i}`).toBeVisible();
        await expect(preview).toHaveAttribute('data-card', (await tile.getAttribute('title'))!.split(' · ').pop()!);
        const p = await box(preview);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.x + p.width).toBeLessThanOrEqual(1280);
        expect(p.y + p.height).toBeLessThanOrEqual(800);
        const overlap = p.x < b.x + b.width && p.x + p.width > b.x && p.y < b.y + b.height && p.y + p.height > b.y;
        expect(overlap, `preview covers its own tile ${i}`).toBe(false);
        const gap = p.x >= b.x + b.width ? p.x - (b.x + b.width) : b.x - (p.x + p.width);
        expect(gap, 'preview is beside the tile').toBeLessThanOrEqual(24);
        if (round === 0 && i === 1) await page.screenshot({ path: `${OUT}/hover-1280x800.png` });
      }
    }
  });

  test('after a keyboard pick, a mouse move onto a card still previews it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    await offers(page).first().focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Pack 2 / 20')).toBeVisible();
    await expect(offers(page).first()).toBeFocused();
    const b = await box(offers(page).nth(3));
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
    await expect(page.getByTestId('card-preview')).toHaveAttribute('data-card', (await offers(page).nth(3).getAttribute('title'))!.split(' · ').pop()!);
  });

  test('a failed thumb request falls back to a visible face with the card name', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.route(CDN, (r) => r.abort('failed')); // every image, thumb and full
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    await expect(offers(page)).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      const tile = offers(page).nth(i);
      const name = (await tile.getAttribute('title'))!.split(' · ')[0];
      const face = tile.locator('.card-face-text');
      await expect(face, `offer ${i}`).toBeVisible();
      await expect(face).toContainText(name);
    }
    await page.screenshot({ path: `${OUT}/image-fallback-1280x800.png` });
  });

  test('a failed thumb retries once, then the full image is used', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const seen: string[] = [];
    await page.route(CDN, (r) => {
      const u = r.request().url();
      seen.push(u);
      return /_SM\.webp/.test(u) ? r.abort('failed') : r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    await expect(offers(page)).toHaveCount(5);
    const img = offers(page).first().locator('img');
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    await page.waitForTimeout(500); // the other four tiles finish their retries
    const thumbs = seen.filter((u) => /_SM\.webp/.test(u)).map((u) => u.replace(/\?retry=1$/, ''));
    const tries = new Map<string, number>();
    for (const u of thumbs) tries.set(u, (tries.get(u) ?? 0) + 1);
    expect([...tries.values()].filter((n) => n === 2).length, 'each of the five offers\' thumbs is tried exactly twice').toBe(5);
    expect(Math.max(...tries.values())).toBe(2);
  });

  test('the preview never shows the previous card while the next one loads', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.route(CDN, async (r) => {
      if (/_SM\.webp/.test(r.request().url())) return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG });
      await new Promise((res) => setTimeout(res, 1500)); // slow full images
      return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    await expect(offers(page)).toHaveCount(5);
    const hoverTile = async (i: number) => {
      const b = await box(offers(page).nth(i));
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 3 });
    };
    await hoverTile(0);
    await expect(page.getByTestId('card-preview').locator('img.card-preview-full')).toHaveJSProperty('complete', true, { timeout: 5000 });
    await hoverTile(1);
    const full = page.getByTestId('card-preview').locator('img.card-preview-full');
    // The new card's full image is a fresh element that has not loaded: not the old, loaded one.
    await expect(full).toHaveJSProperty('complete', false);
  });
});

test.describe('phone', () => {
  test('Drafted drawer works on a phone and the offers stay on screen', async ({ page }) => {
    await stub(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    await expect(offers(page)).toHaveCount(5);
    const toggle = page.getByRole('button', { name: /^Drafted \(0\)/ });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const tb = await box(toggle);
    expect(tb.height).toBeGreaterThanOrEqual(44);
    await toggle.click();
    await expect(page.getByTestId('drafted-panel')).toBeVisible();
    await page.screenshot({ path: `${OUT}/drafted-open-390x844.png` });
    await toggle.click();
    await expect(page.getByTestId('drafted-panel')).toBeHidden();
    await page.screenshot({ path: `${OUT}/draft-390x844.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`deckbuild shows the chosen energy beside the way to battle at ${vp.width}x${vp.height}`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize(vp);
    await stub(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    await draftTwenty(page);
    await page.getByRole('button', { name: 'Skip shop' }).click();
    await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
    const summary = page.getByTestId('energy-summary');
    const finalize = page.getByRole('button', { name: 'Finalize deck' });
    await expect(summary).toBeInViewport();
    await expect(finalize).toBeInViewport();
    const s = await box(summary);
    const f = await box(finalize);
    expect(Math.abs(s.y + s.height / 2 - (f.y + f.height / 2)) < 140 || Math.abs(s.y - (f.y + f.height)) < 40, 'summary sits with the action').toBe(true);
    // Changing the picker changes the summary.
    const chip = page.getByTestId('energy-picker').getByRole('button', { name: 'Fire', exact: true });
    if ((await chip.getAttribute('aria-pressed')) !== 'true') await chip.click();
    await expect(summary).toContainText('Fire');
    await expect(page.getByRole('button', { name: /^Energy Zone: .*Change$/ })).toBeVisible();
    await page.screenshot({ path: `${OUT}/deckbuild-${vp.width}x${vp.height}.png` });
  });
}
