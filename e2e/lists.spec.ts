import { expect, test } from '@playwright/test';

test('lights have a trash can in the list, and picking one turns the camera to it', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'checked once');
  const slow = { timeout: 30_000 }; // every step of the turn is drawn in 3D, in software on a slow runner
  await page.goto('./');
  await expect(page.locator('.camera-dock')).toBeVisible();
  const cam = () =>
    page.evaluate(() => {
      for (const v of Object.values(localStorage)) {
        if (!/"scenes"/.test(v)) continue;
        const s = (JSON.parse(v).project ?? JSON.parse(v)).scenes[0];
        const all = [...s.items, ...s.setItems];
        return { cam: all.find((i) => i.kind === 'camera'), lights: all.filter((i) => i.kind === 'light') };
      }
      return null;
    });
  await page.locator('#mode-lights').click();
  const rows = page.locator('.row-list .bin-row');
  const n = await rows.count();
  expect(n).toBeGreaterThan(0);
  await rows.first().locator('.row').click();
  await expect
    .poll(async () => {
      const s = await cam();
      if (!s) return 999;
      const off = s.lights.map((l) => (Math.atan2(l.pos.x - s.cam.pos.x, s.cam.pos.y - l.pos.y) * 180) / Math.PI - s.cam.rotationDeg);
      return Math.min(...off.map((d) => Math.abs(((((d % 360) + 540) % 360)) - 180)));
    }, slow)
    .toBeLessThan(0.5);
  expect((await cam())!.cam.camera.focusActorId).toBeUndefined();
  await page.locator('#undo').click(); // the whole turn is one step
  await expect.poll(async () => (await cam())!.cam.camera.focusActorId ?? (await cam())!.cam.camera.twoShot, slow).toBeTruthy();
  if (await page.locator('#panel-back').isVisible()) await page.locator('#panel-back').click();
  await rows.first().locator('.icon-btn').click();
  await expect(rows).toHaveCount(n - 1, slow);
});
