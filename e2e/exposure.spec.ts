import { expect, test } from '@playwright/test';

test('a camera is on auto exposure until its slider is moved, and undo brings auto back', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop' && info.project.name !== 'phone', 'the controls are the same on every screen');
  await page.goto('/');
  const cam = page.locator('.camera-dock .camera-window').first();
  const auto = cam.getByLabel('Auto exposure');
  await expect(auto).toBeChecked();
  await cam.getByRole('slider', { name: 'Exposure' }).fill('-4');
  await expect(auto).not.toBeChecked();
  await expect(cam.locator('.exposure-now')).toHaveText('T20 · ISO 320 · 1/50');
  await page.locator('#undo').click();
  await expect(auto).toBeChecked();
});
