import { expect, test } from '@playwright/test';

test('a walk around the set moves nothing on the plan', async ({ page }, info) => {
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
  await expect(walk.getByRole('radio', { name: '28 mm' })).toBeChecked();
  await expect(walk.locator('.view3d-loading')).toHaveCount(0, { timeout: 30_000 });
  await expect(walk.getByRole('button', { name: 'Close the walk' })).toBeInViewport({ ratio: 1 });
  if (info.project.name === 'phone') await expect(walk.getByRole('button', { name: 'Forward' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('w');
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await expect(walk).not.toHaveClass(/fly-on/);
  await walk.getByRole('radio', { name: '35 mm' }).click();
  await expect(walk.getByRole('radio', { name: '35 mm' })).toBeChecked();
  // A walking key carries on (and isn't the Move tool).
  await page.keyboard.press('d');
  await expect(walk).toHaveClass(/fly-on/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(walk).toHaveCount(0);
  expect(await plan()).toBe(was);
});
