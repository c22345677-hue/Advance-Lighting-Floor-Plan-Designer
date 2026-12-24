import { expect, test } from '@playwright/test';

test('undoing an item that is still selected, by button or key, keeps the app running', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await page.locator('#mode-notes').click();
  const t = page.locator('.sheet-toggle');
  for (const how of ['button', 'key']) {
    if (info.project.name === 'phone' && (await t.getAttribute('aria-expanded')) === 'false') await page.locator('#mode-notes').click();
    await page.locator('.tile').filter({ hasText: 'Arrow · 30° left' }).click();
    await expect(page.locator('.selection-count')).toContainText('Arrow');
    if (how === 'button') await page.locator('#undo').click();
    else await page.keyboard.press('Control+z');
    await expect(page.locator('.selection-count')).toHaveCount(0);
    await expect(page.locator('.stage')).toBeVisible();
  }
  expect(errors).toEqual([]);
});
