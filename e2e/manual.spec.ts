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
