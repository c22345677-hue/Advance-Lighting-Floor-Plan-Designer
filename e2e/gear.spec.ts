import { expect, test, type Page, type TestInfo } from '@playwright/test';

const small = (info: TestInfo) => info.project.name === 'phone';
/** A picture to look at, when SHOTS names a folder. */
const shot = async (page: Page, info: TestInfo, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${name}.png` });
};

test('a flag takes another cloth and size', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  await page.goto('./');
  await page.getByRole('button', { name: /^Fold the camera views/ }).click();
  await page.locator('#mode-grip').click();
  const t = page.locator('.sheet-toggle');
  if (small(info) && (await t.getAttribute('aria-expanded')) === 'false') await t.click();
  await page.locator('.tile').filter({ hasText: 'Single net 24×36' }).click();
  await page.getByRole('button', { name: 'Configure' }).first().click();
  await expect(page.locator('#black-preview')).toBeVisible();
  await expect(page.locator('.insp-title')).toHaveText('Single net 24×36');
  await page.waitForTimeout(300);
  await shot(page, info, 'net');
  await page.getByLabel('Cloth').selectOption({ label: 'Double net' });
  await page.getByLabel('Flag size').selectOption('48×48');
  await expect(page.locator('.insp-title')).toHaveText('Double net 4×4');
  await shot(page, info, 'net4');
  // A net isn't made as a cutter, so that size is only there for a solid.
  await expect(page.getByLabel('Flag size').locator('option', { hasText: '24×72' })).toHaveCount(0);
  await page.getByLabel('Cloth').selectOption({ label: 'Silk' });
  await shot(page, info, 'silk');
  await page.getByLabel('Cloth').selectOption({ label: 'Solid (black)' });
  await page.getByLabel('Flag size').selectOption('24×72');
  await expect(page.locator('.insp-title')).toHaveText('Cutter 24×72');
});

test('the equipment list has the lights’ power and weight, and takes stands from the catalogue', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  await page.goto('./');
  await page.locator(small(info) ? '#phone-more' : '#open-reports').click();
  await expect(page.locator('#open-gear, #more-gear')).toHaveCount(0);
  await page.locator(small(info) ? '#more-equipment' : '#open-equipment').click();
  const card = (label: string) => page.locator('.stat-card').filter({ hasText: label });
  await expect(card('Peak power').locator('b')).not.toHaveText(/^0\.00/);
  await expect(card('Weight')).toContainText(/lights [1-9][\d.]* kg · stands [1-9][\d.]* kg/);
  await expect(page.locator('.dialog, [role=dialog]').getByText('Kits', { exact: true })).toHaveCount(0);
  await shot(page, info, 'equipment');
  await page.locator('#eq-stands').click();
  await page.getByLabel('Search stands').fill('kupo wind-up');
  const first = page.getByRole('list', { name: 'Stands' }).locator('button').first();
  await expect(first).toContainText(/holds \d+ kg/);
  await first.scrollIntoViewIfNeeded();
  await shot(page, info, 'stands');
  await first.click();
  await expect(page.getByRole('button', { name: 'Remove', exact: true })).toBeVisible();
});

test('the available gear list opens from the project menu', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  await page.goto('./');
  await page.locator('#project-btn').click();
  await shot(page, info, 'menu');
  await page.locator('#open-gear').click();
  await expect(page.getByRole('dialog', { name: 'Available gear list' })).toBeVisible();
});
