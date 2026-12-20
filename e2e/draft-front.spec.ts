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

  test('the Drafted list is closed at the start and toggles freely; opening never covers an offer', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    const toggle = page.getByRole('button', { name: /^Drafted \(0\)/ });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('drafted-panel')).toBeHidden();
    const before = await Promise.all((await offers(page).all()).map(box));
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('drafted-panel')).toBeVisible();
    const tray = await box(page.getByTestId('drafted-panel'));
    for (const [i, o] of (await Promise.all((await offers(page).all()).map(box))).entries()) expect(overlapsBox(tray, o), `tray covers offer ${i}`).toBe(false);
    await page.screenshot({ path: `${OUT}/drafted-open-1280x800.png` });
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('drafted-panel')).toBeHidden();
    expect(await Promise.all((await offers(page).all()).map(box)), 'closing restores the size').toEqual(before);
  });

  test('hovering grows the card in place, inside the window, covering under a third of each neighbour', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    // Pick with the mouse, as a player does, and leave the pointer where it is.
    await offers(page).nth(2).click();
    await expect(page.getByText('Pack 2 / 20')).toBeVisible();
    await page.mouse.move(5, 5);
    const rest = await Promise.all((await offers(page).all()).map(box));
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 5; i++) {
        const tile = offers(page).nth(i);
        const r = rest[i];
        await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps: 5 });
        await expect(tile, `round ${round} offer ${i}`).toHaveAttribute('data-grown', 'true');
        const g = await box(tile);
        expect(g.width / r.width, 'grows about 1.45x').toBeGreaterThan(1.35);
        expect(g.x).toBeGreaterThanOrEqual(0);
        expect(g.y).toBeGreaterThanOrEqual(0);
        expect(g.x + g.width).toBeLessThanOrEqual(1280);
        expect(g.y + g.height).toBeLessThanOrEqual(800);
        for (const j of [i - 1, i + 1]) {
          if (j < 0 || j > 4) continue;
          const n = rest[j];
          const cover = Math.max(0, Math.min(g.x + g.width, n.x + n.width) - Math.max(g.x, n.x));
          expect(cover / n.width, `offer ${i} covers offer ${j}`).toBeLessThan(1 / 3);
        }
        if (round === 0 && i === 1) await page.screenshot({ path: `${OUT}/hover-1280x800.png` });
      }
    }
  });

  test('hover waits a moment, and clicking the grown card picks that card', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    const tile = offers(page).nth(3);
    const id = await idOfTile(tile);
    const r = await box(tile);
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    expect(await tile.getAttribute('data-grown'), 'not grown at once').toBeNull();
    await expect(tile).toHaveAttribute('data-grown', 'true');
    const g = await box(tile);
    await page.mouse.click(g.x + g.width - 4, g.y + g.height / 2); // the part that only the grown card covers
    await expect(page.getByText('Pack 2 / 20')).toBeVisible();
    await page.getByRole('button', { name: /^Drafted/ }).click();
    await expect(page.getByTestId('drafted-panel').locator('[title$="' + id + '"]')).toHaveCount(1);
  });

  test('after a pick, the new pack does not grow under a resting mouse until the mouse moves', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    const r = await box(offers(page).nth(1));
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await expect(offers(page).nth(1)).toHaveAttribute('data-grown', 'true');
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await expect(page.getByText('Pack 2 / 20')).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(0);
    await page.mouse.move(r.x + r.width / 2 + 1, r.y + r.height / 2); // 1px: still resting
    await page.waitForTimeout(400);
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(0);
    await page.mouse.move(r.x + r.width / 2 + 20, r.y + r.height / 2 + 10, { steps: 4 });
    await expect(page.locator('.offer-grid [data-grown]')).toHaveCount(1);
  });

  test('after a keyboard pick, a mouse move onto a card still grows it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await startDraft(page);
    await offers(page).first().focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Pack 2 / 20')).toBeVisible();
    await expect(offers(page).first()).toBeFocused();
    const b = await box(offers(page).nth(3));
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
    await expect(offers(page).nth(3)).toHaveAttribute('data-grown', 'true');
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

  test('a grown card never shows the previous card\'s image while its own loads', async ({ page }) => {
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
    await expect(offers(page).nth(0).locator('img.card-img-hot')).toHaveJSProperty('complete', true, { timeout: 5000 });
    await hoverTile(1);
    await expect(offers(page).nth(1)).toHaveAttribute('data-grown', 'true');
    await expect(offers(page).nth(0).locator('img.card-img-hot')).toHaveCount(0);
    // The new card's full image is a fresh element that has not loaded: not the old, loaded one.
    await expect(offers(page).nth(1).locator('img.card-img-hot')).toHaveJSProperty('complete', false);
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

// ---------------------------------------------------------------- review round 2

const idOfTile = async (l: ReturnType<Page['locator']>) => (await l.getAttribute('title'))!.split(' · ').pop()!;
const overlapsBox = (p: { x: number; y: number; width: number; height: number }, b: typeof p) =>
  p.x < b.x + b.width && p.x + p.width > b.x && p.y < b.y + b.height && p.y + p.height > b.y;

async function toDeckbuild(page: Page, vp: { width: number; height: number }) {
  await page.setViewportSize(vp);
  await stub(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start draft' }).click();
  await draftTwenty(page);
  await page.getByRole('button', { name: 'Skip shop' }).click();
  await expect(page.getByRole('heading', { name: 'Deckbuilding' })).toBeVisible();
}

for (const width of [390, 320]) {
  test(`phone deckbuild with three energies does not overflow at ${width}`, async ({ page }) => {
    test.setTimeout(150_000);
    await toDeckbuild(page, { width, height: 800 });
    const picker = page.getByTestId('energy-picker');
    for (const t of ['Lightning', 'Fighting', 'Darkness']) await picker.getByRole('button', { name: t, exact: true }).click();
    const summary = page.getByTestId('energy-summary');
    await expect(summary).toContainText('Darkness');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll').toBe(true);
    const b = await box(summary);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(width);
    const change = summary.getByText('Change');
    const c = await box(change);
    expect(c.x + c.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `${OUT}/deckbuild-trio-${width}.png` });
  });
}

test('the energy summary on an empty deck says so, and Change puts the keyboard on a chip', async ({ page }) => {
  test.setTimeout(150_000);
  await toDeckbuild(page, { width: 1280, height: 800 });
  const summary = page.getByTestId('energy-summary');
  // Read before any chip is touched.
  await expect(summary).toContainText('None yet');
  await expect(summary).toHaveAttribute('aria-label', /None yet/);
  expect(await summary.getAttribute('aria-label')).not.toMatch(/Zone: \./);
  await summary.click();
  const focused = page.getByTestId('energy-picker').locator('button:focus');
  await expect(focused).toHaveCount(1);
});

test('after a keyboard pick, slow 1px mouse moves onto a card still preview it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startDraft(page);
  const target = await box(offers(page).nth(3));
  await page.mouse.move(target.x + target.width / 2, target.y - 14); // rests in the gap above card 4
  await offers(page).first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Pack 2 / 20')).toBeVisible();
  await expect(offers(page).first()).toBeFocused();
  const t = await box(offers(page).nth(3));
  const x = t.x + t.width / 2;
  for (let y = t.y - 14; y < t.y + 40; y++) await page.mouse.move(x, y + 1);
  await expect(offers(page).nth(3)).toHaveAttribute('data-grown', 'true');
});

for (const width of [400, 600]) {
  test.describe(`${width}px window`, () => {
    test.use({ isMobile: false, hasTouch: false });
    test(`in a ${width}px window a grown card stays inside the window`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await startDraft(page);
      for (let i = 0; i < 5; i++) {
        const t = await box(offers(page).nth(i));
        await page.mouse.move(t.x + t.width / 2, t.y + t.height / 3, { steps: 4 });
        await expect(offers(page).nth(i), `offer ${i}`).toHaveAttribute('data-grown', 'true');
        const g = await box(offers(page).nth(i));
        expect(g.x).toBeGreaterThanOrEqual(0);
        expect(g.x + g.width).toBeLessThanOrEqual(width);
        expect(g.y).toBeGreaterThanOrEqual(0);
        expect(g.y + g.height).toBeLessThanOrEqual(900);
      }
    });
  });
}

test('a long-press zoom on a card with no image shows a text face as wide as the card image would be', async ({ page }) => {
  await page.route(CDN, (r) => r.abort('failed'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Start draft' }).click();
  await expect(offers(page)).toHaveCount(5);
  const cdp = await page.context().newCDPSession(page);
  const c = await box(offers(page).first());
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x + c.width / 2, y: c.y + c.height / 2 }] });
  const face = page.getByTestId('card-zoom').locator('.card-face-text');
  await expect(face).toBeVisible();
  const f = await box(face);
  expect(f.width).toBeGreaterThanOrEqual(Math.min(300, 390 * 0.8) - 2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
});

test.describe('desktop tray, centring, preview size, face contrast', () => {
  test.use({ isMobile: false, hasTouch: false });
  const sizes = [{ width: 1280, height: 800 }, { width: 1920, height: 1080 }];

  for (const vp of sizes) {
    test(`the open tray never covers an offer, closing restores the size, and the offers stay centred at ${vp.width}x${vp.height}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await startDraft(page);
      await offers(page).first().click();
      await expect(page.getByText('Pack 2 / 20')).toBeVisible();
      await page.mouse.move(2, 2);
      const toggle = page.getByRole('button', { name: /^Drafted/ });
      const tray = page.getByTestId('drafted-panel');
      const all = async () => Promise.all((await offers(page).all()).map(box));
      const centred = async (label: string, tol: number) => {
        const boxes = await all();
        const heading = await box(page.locator('.offer-heading'));
        const bar = await box(page.locator('.screen-toolbar'));
        const floor = (await tray.isVisible()) ? (await box(tray)).y : vp.height - 20; // the page's own bottom padding
        const space = (bar.y + bar.height + floor) / 2;
        const row = (heading.y + Math.max(...boxes.map((o) => o.y + o.height))) / 2;
        expect(Math.abs(row - space), `${label}: offers centred (row ${row}, space ${space})`).toBeLessThanOrEqual(tol);
      };
      const closed = await all();
      await centred('closed', 60); // nudged up just enough to clear the open tray (round 5)
      await toggle.click();
      await expect(tray).toBeVisible();
      const tb = await box(tray);
      const open = await all();
      for (const [i, o] of open.entries()) expect(overlapsBox(tb, o), `tray covers offer ${i}`).toBe(false);
      expect(tb.y + tb.height).toBeLessThanOrEqual(vp.height + 1);
      expect(tb.width).toBeGreaterThan(vp.width * 0.9);
      expect(await tray.evaluate((e) => getComputedStyle(e.querySelector('.drafted-row')!).flexWrap)).toBe('nowrap');
      const r0 = open[0], c0 = closed[0];
      expect(Math.abs(r0.y - c0.y), 'offers do not move when the tray opens').toBeLessThanOrEqual(2);
      await toggle.click();
      await expect(tray).toBeHidden();
      expect(await all(), 'closing restores the closed layout').toEqual(closed);
      // Escape closes it from anywhere.
      await toggle.click();
      await offers(page).nth(2).focus();
      await page.keyboard.press('Escape');
      await expect(tray).toBeHidden();
      await page.screenshot({ path: `${OUT}/tray-closed-${vp.width}x${vp.height}.png` });
    });
  }

  test('the text face is readable (4.5:1) for every card type', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.route(CDN, (r) => r.abort('failed'));
    await page.goto('/');
    await page.getByRole('button', { name: 'Start draft' }).click();
    await expect(offers(page).first().locator('.card-face-text')).toBeVisible();
    const types = ['Water', 'Colorless', 'Grass', 'Psychic', 'Fighting', 'Trainer', 'Darkness', 'Fire', 'Lightning', 'Metal', 'Dragon'];
    const ratios = await page.evaluate((ts) => {
      const lum = (rgb: string) => {
        const [r, g, b] = rgb.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
          const c = Number(v) / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ratio = (a: string, b: string) => {
        const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
        return (x + 0.05) / (y + 0.05);
      };
      const tile = document.querySelector('.offer-grid button')!;
      return ts.map((t) => {
        const clone = tile.cloneNode(true) as HTMLElement;
        clone.setAttribute('data-type', t);
        tile.parentElement!.appendChild(clone);
        const face = clone.querySelector('.card-face-text') as HTMLElement;
        const s = getComputedStyle(face);
        const r = [t, ratio(s.color, s.backgroundColor), s.backgroundColor];
        clone.remove();
        return r;
      });
    }, types);
    for (const [t, r, bg] of ratios) expect(r as number, `${t} face on ${bg}`).toBeGreaterThanOrEqual(4.5);
    await page.screenshot({ path: `${OUT}/text-face-1280x800.png` });
  });
});

test('Shift+Tab through a phone deckbuild never lands under the sticky header', async ({ page }) => {
  test.setTimeout(200_000);
  await toDeckbuild(page, { width: 390, height: 844 });
  await page.getByRole('button', { name: 'Finalize deck' }).focus();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(100);
  // Start from the last control on the page and walk backwards with real key presses.
  await page.locator('button:visible').last().focus();
  const covered: string[] = [];
  for (let n = 0; n < 60; n++) {
    await page.keyboard.press('Shift+Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const hb = document.querySelector('.screen-header')!.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      return { inHeader: el === document.body || !!el.closest('.screen-header'), top: b.top, headerBottom: hb.bottom, label: el.getAttribute('aria-label') ?? el.textContent?.slice(0, 24) ?? '' };
    });
    if (!r.inHeader && r.top < r.headerBottom - 1) covered.push(`${n}: ${r.label} top ${Math.round(r.top)} < header ${Math.round(r.headerBottom)}`);
  }
  expect(covered, 'controls hidden under the header').toEqual([]);
});
