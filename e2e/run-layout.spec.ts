import { test, expect, type Page } from '@playwright/test';

// The run screen and its ending use the whole panel on a wide window, and stack on a phone.

const SHOTS = process.env.SHOTS;
const shoot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};
const box = (page: Page, testid: string) => page.getByTestId(testid).boundingBox().then((b) => b!);

async function concede(page: Page) {
  await page.getByRole('button', { name: 'Next battle' }).click();
  await page.getByTestId('menu').click();
  await page.getByTestId('menu-concede').click();
  await page.getByTestId('confirm-ok').click();
  await page.getByRole('button', { name: 'Back' }).click();
}

for (const [label, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1440, height: 900 }]] as const) {
  test(`${label}: run screen and summary layout`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByRole('button', { name: 'Auto-draft (test)' }).click();
    await concede(page);
    const record = await box(page, 'run-record');
    const battles = await box(page, 'run-battles');
    const next = (await page.locator('.run-next').boundingBox())!;
    expect(battles.y).toBeGreaterThan(record.y);
    if (label === 'desktop') {
      expect(next.x).toBeGreaterThan(record.x + record.width - 1); // Next battle sits beside the record
      expect(battles.width).toBeGreaterThan(next.x + next.width - record.x - 2); // the rows span both
    }
    await shoot(page, `run-${label}`);
    await concede(page);
    await expect(page.getByTestId('run-status')).toHaveText('Run lost');
    const after = await box(page, 'run-battles');
    if (label === 'desktop') expect(after.width).toBeGreaterThan(viewport.width / 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await shoot(page, `run-summary-${label}`);
  });
}
