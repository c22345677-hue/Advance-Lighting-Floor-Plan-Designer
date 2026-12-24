import { expect, test, type Page } from '@playwright/test';

const PHONE_MAX = 520;

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./');
  await expect(page.locator('.stage canvas').first()).toBeVisible();
  return errors;
}

const box = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())!;

test('loads without errors and fits the screen', async ({ page }) => {
  const errors = await open(page);
  const vp = page.viewportSize()!;
  // The page itself never scrolls (the plan and the panel scroll on their own).
  const scrolled = await page.evaluate(() => {
    window.scrollTo(9999, 9999);
    return { x: window.scrollX, y: window.scrollY, w: document.documentElement.scrollWidth };
  });
  expect(scrolled).toMatchObject({ x: 0, y: 0 });
  expect(scrolled.w).toBeLessThanOrEqual(vp.width);
  // Top bar and status bar are on screen.
  const top = await box(page, '.topbar');
  const status = await box(page, vp.width > PHONE_MAX ? '.statusbar' : '.modes');
  expect(top.y).toBeGreaterThanOrEqual(0);
  expect(status.y + status.height).toBeLessThanOrEqual(vp.height + 1);
  expect(errors).toEqual([]);
});

test('menu and plan are both visible (side by side unless on a phone)', async ({ page }) => {
  await open(page);
  const vp = page.viewportSize()!;
  const stage = await box(page, '.stage');
  const panel = await box(page, '.panel');
  expect(stage.width).toBeGreaterThan(200);
  if (vp.width > PHONE_MAX) {
    // Panel beside the plan, fully on screen.
    expect(panel.x).toBeGreaterThanOrEqual(stage.x + stage.width - 1);
    expect(panel.x + panel.width).toBeLessThanOrEqual(vp.width + 1);
    expect(panel.height).toBeGreaterThan(300);
  } else {
    // Phone: the plan has nearly all of it; the panel is a sheet that a category's tab opens and closes.
    expect(stage.height).toBeGreaterThan(vp.height * 0.8);
    await expect(page.locator('.panel')).toBeHidden();
    await page.locator('#mode-lights').click();
    await expect(page.locator('.sheet-toggle')).toBeInViewport();
    // Pulled up by its header it's taller, pulled down it closes.
    const pull = async (dy: number) => {
      const head = await box(page, '.panel-head');
      await page.mouse.move(150, head.y + 30);
      await page.mouse.down();
      await page.mouse.move(150, head.y + 30 + dy / 2);
      await page.mouse.move(150, head.y + 30 + dy);
      await page.mouse.up();
      await page.waitForTimeout(400);
    };
    await page.waitForTimeout(400);
    const half = (await box(page, '.panel')).height;
    await pull(-120);
    expect((await box(page, '.panel')).height).toBeGreaterThan(half * 1.3);
    await pull(560);
    await expect(page.locator('.panel')).toBeHidden();
    await page.locator('#mode-lights').click();
    await page.locator('#mode-lights').click();
    await expect(page.locator('.panel')).toBeHidden();
  }
});

test('categories switch and an item can be added', async ({ page }) => {
  await open(page);
  const vp = page.viewportSize()!;
  await page.locator('#mode-scene').click();
  await page.locator('.tile', { hasText: 'Sofa' }).click();
  // The panel stays on adding; Configure opens the new item's settings.
  if (vp.width > PHONE_MAX) await expect(page.locator('.tile', { hasText: 'Sofa' })).toBeVisible();
  // On phones the sheet gets out of the way by itself, so the new item and its bar are in reach.
  await expect(page.locator('.panel.open')).toHaveCount(0);
  await page.locator('#configure').click();
  await expect(page.locator('.insp-title')).toHaveText('Sofa');
  // The category's tab goes back to its list.
  await page.locator('#mode-scene').click();
  await expect(page.locator('.tile', { hasText: 'Sofa' })).toBeVisible();
});

test('touch screens get a selection bar', async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch, 'touch only');
  await open(page);
  const vp = page.viewportSize()!;
  await page.locator('#mode-scene').click();
  await page.locator('.tile', { hasText: 'Sofa' }).click();
  const bar = page.locator('.selection-bar');
  await expect(bar).toBeVisible();
  // A phone has room for one row.
  if (vp.width <= PHONE_MAX) expect((await bar.boundingBox())!.height).toBeLessThan(70);
  await bar.getByLabel('Duplicate').click();
  await bar.getByLabel('Delete').click();
  await expect(bar).toBeHidden();
});
