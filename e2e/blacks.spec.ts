import { expect, test } from '@playwright/test';

test('a 4×4 flag and a floppy are separate, each set from its control square', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  await page.goto('./');
  await page.getByRole('button', { name: /^Fold the camera views/ }).click();
  await page.locator('#mode-grip').click();
  const t = page.locator('.sheet-toggle');
  if (info.project.name === 'phone' && (await t.getAttribute('aria-expanded')) === 'false') await t.click();
  await page.locator('.tile').filter({ hasText: 'Flag 4×4' }).click();
  await page.getByRole('button', { name: 'Configure' }).first().click();
  await expect(page.locator('#black-preview')).toBeVisible();
  const at = (name: string) => page.getByRole('button', { name, exact: true });
  await at('45°').click();
  await expect(at('45°')).toHaveAttribute('aria-pressed', 'true');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-45.png` });
  await at('Vertical').click();
  await page.waitForTimeout(200);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-vert.png` });
  await at('Horizontal').click();
  await expect(page.locator('.insp-title')).toHaveText('Flag 4×4');
  const flap = page.getByLabel(/^Flap open/);
  await expect(flap).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-flag44.png` });

  await page.locator('#mode-grip').click();
  await page.locator('.tile').filter({ hasText: 'Floppy 4×8' }).click();
  await page.getByRole('button', { name: 'Configure' }).first().click();
  await expect(page.locator('.insp-title')).toHaveText('Floppy 4×8');
  await expect(flap).toBeChecked();
  await expect(at('Vertical')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(300);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-floppy.png` });
  await page.getByLabel('Extended arm').check();
  await page.waitForTimeout(300);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-out.png` });
  await flap.uncheck();
  await expect(page.locator('.insp-title')).toHaveText('Floppy 4×4 (folded)');
});
