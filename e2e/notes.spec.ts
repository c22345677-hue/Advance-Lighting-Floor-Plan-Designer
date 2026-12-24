import { expect, test } from '@playwright/test';

test('each stroke is its own figure unless it crosses one; notes list names, centres and deletes', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  const phone = info.project.name === 'phone';
  await page.goto('./');
  await page.getByRole('button', { name: /^Fold the camera views/ }).click();
  await page.locator('#mode-notes').click();
  const sheet = async (open: boolean) => {
    const t = page.locator('.sheet-toggle');
    if (phone && (await t.getAttribute('aria-expanded')) !== String(open)) await page.locator('#mode-notes').click();
    if (phone) await page.waitForTimeout(400);
  };
  await sheet(true);
  await page.locator('#draw-notes').click();
  await sheet(false);
  const s = (await page.locator('.stage').boundingBox())!;
  const at = (x: number, y: number) => [s.x + s.width * x, s.y + s.height * y] as const;
  const line = async (a: readonly [number, number], b: readonly [number, number]) => {
    await page.mouse.move(...a);
    await page.mouse.down();
    await page.mouse.move(...b, { steps: 6 });
    await page.mouse.up();
  };
  await line(at(0.4, 0.4), at(0.6, 0.4));
  await line(at(0.4, 0.43), at(0.6, 0.43)); // near, not touching
  await sheet(true);
  const rows = page.locator('.note-row');
  await expect(rows).toHaveCount(2);
  await page.locator('#draw-notes').click(); // finish, then start again: older drawings still join
  await page.locator('#panel-back').click({ timeout: 1000 }).catch(() => undefined);
  await sheet(true);
  await page.locator('#draw-notes').click();
  await sheet(false);
  await line(at(0.5, 0.37), at(0.5, 0.415)); // crosses the first only
  await sheet(true);
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: '2 strokes' })).toHaveCount(1);
  await page.locator('#draw-notes').click();

  await page.getByRole('button', { name: /Arrow · 60° left/ }).click();
  if (await page.locator('#panel-back').isVisible()) await page.locator('#panel-back').click();
  await sheet(true);
  const arrow = rows.filter({ hasText: 'Arrow · 60° left' });
  await expect(arrow).toContainText('Turns 60° to the left');
  await arrow.getByRole('button', { name: 'Delete Arrow · 60° left' }).click();
  await expect(arrow).toHaveCount(0);
  await expect(rows).toHaveCount(2);

  // Each turn to the left sits beside the same turn to the right.
  for (const d of [30, 60, 90]) {
    const [l, r] = await Promise.all(['left', 'right'].map((s) => page.locator('.tile').filter({ hasText: `${d}° ${s}` }).boundingBox()));
    expect(Math.abs(l!.y - r!.y)).toBeLessThan(2);
    expect(l!.x).toBeLessThan(r!.x);
  }
});
