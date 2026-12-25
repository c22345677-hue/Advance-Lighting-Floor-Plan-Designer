import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'only on a phone held upright');
  await page.goto('./');
  await expect(page.locator('.stage canvas').first()).toBeVisible();
});

/** Steps are added to the history shortly after a tap. */
const layer = (page: Page, n: number) => expect.poll(() => page.evaluate(() => (history.state as { layer?: number } | null)?.layer ?? 0)).toBe(n);

test('Back closes what is open, the topmost first, and stays in the app', async ({ page }) => {
  const panel = page.locator('.panel.open');
  await page.locator('#mode-all').click();
  await layer(page, 1);
  await page.locator('.head-power').click();
  await layer(page, 2);
  const back = () => page.evaluate(() => history.back());
  await back();
  await expect(page.locator('.dialog')).toHaveCount(0);
  await expect(panel).toBeVisible();
  await back();
  await expect(panel).toHaveCount(0);
  await page.locator('#phone-more').click();
  await layer(page, 1);
  await back();
  await expect(page.locator('.menu-pop')).toHaveCount(0);
  await page.locator('#walk-set').click();
  await layer(page, 1);
  await back();
  await expect(page.locator('.walk')).toHaveCount(0);
  await page.locator('.camera-tile').first().click();
  await layer(page, 1);
  await back();
  await expect(page.locator('.camera-window.full')).toHaveCount(0);
  await expect(page.locator('.stage')).toBeVisible();
});

test('a long panel has its sections in a row, and a tap goes to one', async ({ page }) => {
  await page.locator('#mode-scene').click();
  const nav = page.locator('.section-nav');
  await nav.getByRole('button', { name: 'Doors' }).click();
  await expect(page.locator('.tile', { hasText: 'Single door' })).toBeInViewport();
  await expect(nav.getByRole('button', { name: 'Doors' })).toHaveClass('on');
});

test('walls are drawn with taps and finished from the plan', async ({ page }) => {
  await page.locator('#mode-scene').click();
  await page.locator('#draw-walls').click();
  await expect(page.locator('.panel.open')).toHaveCount(0);
  const bar = page.locator('.wall-bar');
  for (const [x, y] of [[60, 300], [300, 300], [300, 540]]) {
    await page.touchscreen.tap(x!, y!);
    await page.waitForTimeout(400); // two quick taps would end the wall
  }
  await expect(page.locator('.tool-badge.walls')).toContainText('3 corners');
  await bar.getByRole('button', { name: 'Undo corner' }).click();
  await expect(page.locator('.tool-badge.walls')).toContainText('2 corners');
  await bar.getByRole('button', { name: 'Done' }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.locator('#undo')).toBeEnabled();
});
