import { expect, test } from '@playwright/test';

test('a wall is painted from its settings, by swatch or any colour, and undone', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'checked on desktop');
  await page.goto('./');
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).some((v) => v.includes('"scenes"')))).toBe(true);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('put')) return;
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('lfpd.project.') || !localStorage[k].includes('"scenes"')) continue;
      const q = JSON.parse(localStorage[k]);
      const s = (q.project ?? q).scenes[0];
      s.items = [];
      s.setItems = [{ id: 'w', kind: 'set', catalogId: 'generic.set.walls', pos: { x: 0, y: 0 }, rotationDeg: 0, wall: { points: [{ x: -200, y: 0 }, { x: 200, y: 0 }], closed: false, thicknessCm: 15 } }];
      localStorage[k] = JSON.stringify(q);
      sessionStorage.setItem('put', '1');
    }
  });
  await page.reload();
  await page.locator('#mode-scene').click();
  await page.locator('.row').filter({ hasText: 'Walls' }).first().click();
  const colours = page.getByRole('radiogroup', { name: 'Wall colour' });
  await expect(colours.getByRole('radio', { name: 'Plaster' })).toHaveAttribute('aria-checked', 'true');
  await colours.getByRole('radio', { name: 'Navy' }).click();
  await expect(colours.getByRole('radio', { name: 'Navy' })).toHaveAttribute('aria-checked', 'true');
  await page.getByLabel('Custom wall colour').fill('#ff8800');
  await expect(page.getByLabel('Custom wall colour')).toHaveValue('#ff8800');
  await expect(colours.getByRole('radio', { checked: true })).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(colours.getByRole('radio', { name: 'Navy' })).toHaveAttribute('aria-checked', 'true');
});
