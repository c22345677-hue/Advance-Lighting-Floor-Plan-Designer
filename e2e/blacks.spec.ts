import { expect, test } from '@playwright/test';

test('a black flag is turned, and a 4×4 opened to a 4×8, from its control square', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  await page.goto('./');
  await page.getByRole('button', { name: /^Fold the camera views/ }).click();
  await page.locator('#mode-grip').click();
  const t = page.locator('.sheet-toggle');
  if (info.project.name === 'phone' && (await t.getAttribute('aria-expanded')) === 'false') await t.click();
  await page.locator('.tile').filter({ hasText: 'Floppy 4×4' }).click();
  await page.getByRole('button', { name: 'Configure' }).first().click();
  await expect(page.locator('#black-preview')).toBeVisible();
  const at = (name: string) => page.getByRole('button', { name, exact: true });
  await at('45°').click();
  await expect(at('45°')).toHaveAttribute('aria-pressed', 'true');
  await at('Horizontal').click();
  await page.getByLabel(/^Floppy/).check();
  await expect(at('Vertical')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.insp-title')).toHaveText('Floppy 4×8');
});
