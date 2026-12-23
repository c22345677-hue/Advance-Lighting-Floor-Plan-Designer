import { expect, test } from '@playwright/test';

test('a backdrop takes chroma green or blue at one tap, a pattern, a colour, a size, or no paper', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked with a mouse and on a phone');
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
        { id: 'drop', kind: 'grip', catalogId: 'generic.grip.backdrop', pos: { x: 0, y: 0 }, rotationDeg: 0 },
        { id: 'cam', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 420 }, rotationDeg: 0, camera: { focalMm: 24, heightCm: 150, pitchDeg: 0 } },
        { id: 'l', kind: 'light', catalogId: 'generic.light.cob-softbox', pos: { x: -180, y: 300 }, rotationDeg: 31, light: { heightCm: 220 } },
      ];
      localStorage[k] = JSON.stringify(q);
      sessionStorage.setItem('put', '1');
    }
  });
  await page.reload();
  const read = () =>
    page.evaluate(() => {
      const k = Object.keys(localStorage).find((k) => k.startsWith('lfpd.project.') && localStorage[k].includes('"scenes"'))!;
      const q = JSON.parse(localStorage[k]!);
      return (q.project ?? q).scenes[0].items.find((i: { id: string }) => i.id === 'drop');
    });
  await page.waitForTimeout(600);
  const at = await page.evaluate(() => {
    const stage = (window as unknown as { Konva: { stages: { findOne: (s: string) => { getParent: () => { getAbsoluteTransform: () => { point: (p: object) => { x: number; y: number } } } }; container: () => HTMLElement }[] } }).Konva.stages.find((s) => s.findOne('#drop'))!;
    const p = stage.findOne('#drop').getParent().getAbsoluteTransform().point({ x: 60, y: 0 });
    const r = stage.container().getBoundingClientRect();
    return { x: r.x + p.x, y: r.y + p.y };
  });
  if (info.project.name === 'phone') await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
  await page.getByRole('button', { name: 'Configure' }).click();
  await page.locator('.chroma-picks').getByRole('radio', { name: 'Chroma blue' }).click();
  await expect.poll(async () => (await read()).backdrop).toEqual({ pattern: 'plain', color: '#0047bb' });
  await page.locator('.chroma-picks').getByRole('radio', { name: 'Chroma green' }).click();
  await expect.poll(async () => (await read()).backdrop).toEqual({ pattern: 'plain', color: '#00b140' });
  if (process.env.SHOTS) await page.waitForTimeout(2500), await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-backdrop.png` });
  await page.getByRole('radio', { name: 'Concrete' }).click();
  await page.getByRole('radio', { name: 'Beige' }).click();
  await page.getByRole('slider', { name: 'Paper width' }).fill('355');
  await page.getByRole('slider', { name: 'Out on the floor' }).fill('200');
  await expect.poll(async () => (await read()).sizeCm?.w).toBe(355);
  await expect.poll(async () => (await read()).backdrop).toEqual({ pattern: 'concrete', color: '#d9c7a6', sweepCm: 200 });
  await page.locator('#backdrop-paper').click();
  await expect.poll(async () => (await read()).backdrop.bare).toBe(true);
  await expect(page.getByRole('radio', { name: 'Concrete' })).toHaveCount(0);
});

test('the green screen template comes with a chroma green backdrop', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one is enough');
  await page.goto('./');
  await page.getByRole('button', { name: 'Start from a template…' }).click();
  await page.getByRole('radio', { name: 'Doc' }).or(page.getByRole('button', { name: 'Doc', exact: true })).first().click();
  await page.getByText('Green screen', { exact: true }).first().click();
  await page.locator('#add-template').click();
  const drop = () =>
    page.evaluate(() => {
      const k = Object.keys(localStorage).find((k) => k.startsWith('lfpd.project.') && localStorage[k].includes('"scenes"'))!;
      const q = JSON.parse(localStorage[k]!);
      return (q.project ?? q).scenes[0].setItems[0];
    });
  await expect.poll(async () => (await drop())?.catalogId).toBe('generic.grip.backdrop');
  expect((await drop()).backdrop.color).toBe('#00b140');
  if (process.env.SHOTS) await page.waitForTimeout(8000), await page.screenshot({ path: `${process.env.SHOTS}/template.png` });
});
