import { expect, test } from '@playwright/test';

test('a camera is on auto exposure until its slider is moved, and undo brings auto back', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop' && info.project.name !== 'phone', 'the controls are the same on every screen');
  await page.goto('/');
  const cam = page.locator('.camera-dock .camera-window').first();
  // On a phone it's a small picture until it's tapped.
  if (info.project.name === 'phone') await cam.getByRole('button', { name: /^Open .* view$/ }).click();
  const auto = cam.getByLabel('Auto exposure');
  await expect(auto).toBeChecked();
  await cam.getByRole('slider', { name: 'Exposure' }).fill('-4');
  await expect(auto).not.toBeChecked();
  if (info.project.name === 'phone') {
    await expect(cam.getByLabel('Iris')).toHaveValue('20');
    await cam.getByRole('button', { name: 'Back to the plan' }).click();
  } else await expect(cam.locator('.exposure-now')).toHaveText('T20 · ISO 640 · 1/50');
  await page.locator('#undo').click();
  if (info.project.name === 'phone') await cam.getByRole('button', { name: /^Open .* view$/ }).click();
  await expect(auto).toBeChecked();
});
