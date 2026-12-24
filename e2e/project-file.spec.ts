import { expect, test } from '@playwright/test';

test('a project saved to a file opens again as a new project', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'file round trip checked once');
  await page.goto('./');
  await page.locator('#project-btn').click();
  await page.getByLabel('Project name').fill('Kitchen scene');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save-file').click()]);
  expect(download.suggestedFilename()).toBe('Kitchen scene.floorplan.json');
  const path = await download.path();

  await page.locator('#project-btn').click();
  await page.getByLabel('Project name').fill('Something else');
  await page.locator('.popover input[type=file]').setInputFiles(path);
  await expect(page.locator('#project-btn .project-name')).toHaveText('Kitchen scene');
  // The other project is still there.
  await page.locator('#project-btn').click();
  await expect(page.getByRole('button', { name: /Something else/ })).toBeVisible();
});

test('the File menu saves a project, opens it on a fresh visit, and downloads the plan as a PNG', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  // Phones keep these in the "More" menu.
  const phone = info.project.name === 'phone';
  const [menu, save, open] = phone ? ['#phone-more', '#more-save', '#more-open'] : ['#open-file-menu', '#file-save', '#file-open'];
  await page.goto('./');
  if (phone) await page.locator(menu).click();
  const [image] = await Promise.all([page.waitForEvent('download'), page.locator(phone ? '#more-image' : '#export-image').click()]);
  expect(image.suggestedFilename()).toMatch(/ - 01\.png$/);

  await page.locator(menu).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator(save).click()]);
  const path = await file.path();

  // A new visitor: nothing kept in the browser.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#project-btn').click();
  await page.getByLabel('Project name').fill('Something else');
  await page.locator('#project-btn').click();
  await page.locator(menu).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator(open).click()]);
  await chooser.setFiles(path);
  await expect(page.locator('#project-btn .project-name')).toHaveText('Sample interview');
});
