import { expect, test } from '@playwright/test';

test('a walk around the set moves only what you pick up', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  test.setTimeout(90_000);
  await page.goto('./');
  const plan = () =>
    page.evaluate(() => {
      const text = Object.entries(localStorage).find(([k, v]) => k.startsWith('lfpd.project.') && v.includes('"scenes"'))?.[1];
      if (!text) return null;
      const q = JSON.parse(text);
      return JSON.stringify((q.project ?? q).scenes);
    });
  await expect.poll(plan).not.toBeNull();
  const was = await plan();
  if (info.project.name === 'phone') {
    await page.locator('#phone-more').click();
    await page.locator('#more-walk').click();
  } else await page.locator('#walk-set').click();
  const walk = page.getByRole('dialog', { name: 'Walk around the set' });
  await expect(walk).toHaveClass(/fly-on/);
  await expect(walk.locator('.view3d-loading')).toHaveCount(0, { timeout: 30_000 });
  await expect(walk.getByRole('button', { name: 'Close the walk' })).toBeInViewport({ ratio: 1 });
  if (info.project.name === 'phone') await expect(walk.getByRole('button', { name: 'Forward' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('w');
  await page.waitForTimeout(800);
  // One key saves what's on screen, also mid-walk.
  const file = page.waitForEvent('download');
  await page.keyboard.press('p');
  expect((await file).suggestedFilename()).toBe('Walk around view.png');
  if (info.project.name === 'desktop') {
    // Back where the camera beside you is in the middle: click it, and carry it off.
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape');
    await walk.getByRole('button', { name: 'Back to start' }).click();
    await walk.locator('.view3d-canvas').click();
    await expect(walk.locator('.walk-dot')).toHaveCount(1);
    await page.waitForTimeout(1600);
    await page.mouse.down({ button: 'right' });
    await expect(walk.locator('.walk-picked')).toHaveText(/Cam/);
    await page.waitForTimeout(500);
    // Turned by hand and let go at once, before the view has caught up. (Playwright's own mouse
    // jumps back after every move while it's captured, so the turn is reported directly.)
    await page.evaluate(() => {
      for (let k = 0; k < 4; k++) window.dispatchEvent(new MouseEvent('mousemove', { movementX: 50 }));
    });
    await page.mouse.up({ button: 'right' });
    await expect.poll(plan, { timeout: 30_000 }).not.toBe(was);
    await page.keyboard.press('Control+z');
    await expect.poll(plan, { timeout: 30_000 }).toBe(was);
    // The left button only takes a reading: nothing is moved.
    await page.mouse.down();
    await page.evaluate(() => window.dispatchEvent(new MouseEvent('mousemove', { movementX: 50 })));
    await page.mouse.up();
    await page.waitForTimeout(500);
    expect(await plan()).toBe(was);
  }
  await page.keyboard.press('Escape');
  await expect(walk).not.toHaveClass(/fly-on/);
  // A walking key carries on (and isn't the Move tool).
  await page.keyboard.press('d');
  await expect(walk).toHaveClass(/fly-on/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(walk).toHaveCount(0);
  expect(await plan()).toBe(was);
});
