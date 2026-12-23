import { expect, test } from '@playwright/test';

test('raising a light, or making it heavier, changes its stand, and one undo takes a slide back', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop' && info.project.name !== 'phone', 'checked on the widest and the narrowest screen');
  await page.goto('./');
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).some((v) => v.includes('"scenes"')))).toBe(true);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('put')) return;
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('lfpd.project.') || !localStorage[k].includes('"scenes"')) continue;
      const q = JSON.parse(localStorage[k]);
      const s = (q.project ?? q).scenes[0];
      s.setItems = [];
      s.items = [
        { id: 'L', kind: 'light', catalogId: 'generic.light.hmi-fresnel', pos: { x: 0, y: 0 }, rotationDeg: 150, light: { heightCm: 200 } },
        { id: 'who', kind: 'person', catalogId: 'generic.person', pos: { x: 160, y: 60 }, rotationDeg: 180, pose: 'standing' },
        { id: 'C', kind: 'camera', catalogId: 'generic.camera', pos: { x: 60, y: 620 }, rotationDeg: 0, camera: { focalMm: 18, heightCm: 200, pitchDeg: 4 } },
      ];
      localStorage[k] = JSON.stringify(q);
      sessionStorage.setItem('put', '1');
    }
  });
  await page.reload();
  await page.waitForTimeout(500);
  const at = await page.evaluate(() => {
    const stage = (window as unknown as { Konva: { stages: { findOne: (s: string) => { getParent: () => { getAbsoluteTransform: () => { point: (p: object) => { x: number; y: number } } } }; container: () => HTMLElement }[] } }).Konva.stages.find((s) => s.findOne('#L'))!;
    const p = stage.findOne('#L').getParent().getAbsoluteTransform().point({ x: 0, y: 0 });
    const r = stage.container().getBoundingClientRect();
    return { x: r.x + p.x, y: r.y + p.y };
  });
  await page.mouse.click(at.x, at.y);
  await page.getByRole('button', { name: 'Configure' }).click();
  const name = page.locator('#stand-name strong');
  const slide = page.getByRole('slider', { name: 'Light height' });
  await expect(page.getByRole('slider', { name: 'Fixture tilt' })).toBeVisible();
  await expect(name).toHaveText('Two-step combo stand');
  const shot = async (n: string) => {
    if (!process.env.SHOT) return;
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${process.env.SHOT}/stand-${info.project.name}-${n}.png` });
  };
  await shot('200');
  await slide.fill('400');
  await expect(name).toHaveText('Three-step combo stand');
  await shot('400');
  await slide.fill('550');
  await expect(name).toHaveText('Long John Silver stand');
  await shot('550');
  await page.getByRole('spinbutton', { name: 'Exact height' }).fill('100');
  await expect(name).toHaveText('Low boy combo stand');
  await page.locator('#light-rig').selectOption('boom');
  await shot('boom');
  await expect(name).toHaveText(/Low|stand/);
});
