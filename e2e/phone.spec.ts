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

test('a camera and the walk are moved with a stick', async ({ page }) => {
  await page.locator('.camera-tile').first().click();
  const view = page.locator('.camera-window').first();
  await view.getByRole('button', { name: 'Manual control', exact: true }).click();
  const camera = () =>
    page.evaluate(() => {
      const text = Object.entries(localStorage).find(([k, v]) => k.startsWith('lfpd.project.') && v.includes('"scenes"'))?.[1] ?? '{}';
      const q = JSON.parse(text);
      return JSON.stringify((q.project ?? q).scenes?.[0].items.find((i: { kind: string }) => i.kind === 'camera')?.pos);
    });
  await expect.poll(camera).toContain('x');
  const was = await camera();
  const push = async (stick: ReturnType<typeof page.locator>) => {
    const b = (await stick.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + 10, { steps: 3 });
    await page.waitForTimeout(600);
    await expect(stick.locator('.fly-knob')).toHaveClass(/held/);
    await page.mouse.up();
    await expect(stick.locator('.fly-knob')).not.toHaveClass(/held/);
  };
  await push(view.locator('.fly-stick'));
  await expect.poll(camera, { timeout: 20_000 }).not.toBe(was);
  await view.getByRole('button', { name: 'Back to the plan' }).click();
  // The walk's picture is the whole screen, with the stick and crouching over it.
  await page.locator('#walk-set').click();
  const walk = page.locator('.walk');
  const vp = page.viewportSize()!;
  expect(await walk.locator('.walk-picture').boundingBox()).toMatchObject({ x: 0, y: 0, width: vp.width, height: vp.height });
  await push(walk.locator('.fly-stick'));
  const crouch = walk.getByRole('button', { name: 'Crouch' });
  await crouch.click();
  await expect(crouch).toHaveAttribute('aria-pressed', 'true');
});

test('on its side, the open category’s tab puts the panel away and brings it back', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  const panel = page.locator('.panel');
  await expect(panel).toBeVisible();
  const narrow = (await page.locator('.stage').boundingBox())!.width;
  await page.locator('#mode-all').click();
  await expect(panel).toBeHidden();
  expect((await page.locator('.stage').boundingBox())!.width).toBeGreaterThan(narrow + 150);
  await page.locator('#mode-lights').click();
  await expect(panel).toBeVisible();
  await page.getByRole('button', { name: 'Close the panel' }).click();
  await expect(panel).toBeHidden();
});
