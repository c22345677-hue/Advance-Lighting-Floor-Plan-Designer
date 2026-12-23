import { expect, test } from '@playwright/test';

test('manual control starts from the top row and shows how to steer until it ends', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  await page.goto('./');
  const view = page.locator('.camera-window').first();
  const button = view.locator('.camera-window-head').getByRole('button', { name: 'Manual control' });
  await expect(view.locator('.fly-row')).toHaveCount(0);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  const exit = view.getByRole('button', { name: /exit manual control/ });
  await expect(exit).toBeInViewport({ ratio: 1 });
  await expect(exit).toContainText('Esc');
  await page.keyboard.press('Escape');
  await expect(view.locator('.fly-row')).toHaveCount(0);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});

test('full screen starts manual control, Esc hands the mouse back, and leaving ends it', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  await page.goto('./');
  const view = page.locator('.camera-window').first();
  const button = view.getByRole('button', { name: 'Manual control', exact: true });
  await view.getByRole('button', { name: 'Full screen' }).click();
  await expect(view).toHaveClass(/full/);
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(view.getByRole('button', { name: /exit manual control/ })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(view).toHaveClass(/full/);
  await view.getByRole('button', { name: 'Smaller' }).click();
  await view.getByRole('button', { name: 'Full screen' }).click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  // (The mouse is caught by the picture, so not by a real click.)
  await view.getByRole('button', { name: 'Smaller' }).dispatchEvent('click');
  await expect(view).not.toHaveClass(/full/);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});
