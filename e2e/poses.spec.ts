import { expect, test } from '@playwright/test';

test('someone dragged onto a bed gets onto it in their pose, holds on, and comes off when pulled away', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop' && info.project.name !== 'tablet-landscape', 'checked with a mouse and by touch size');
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
        { id: 'bed', kind: 'prop', catalogId: 'generic.prop.bed', pos: { x: 0, y: 0 }, rotationDeg: 0 },
        { id: 'who', kind: 'person', catalogId: 'generic.person', label: 'Dana', pos: { x: 260, y: 0 }, rotationDeg: 180, pose: 'standing' },
      ];
      localStorage[k] = JSON.stringify(q);
      sessionStorage.setItem('put', '1');
    }
  });
  await page.reload();
  type Who = { pos: { x: number; y: number }; rotationDeg: number; pose: string; onProp?: { to: string; side?: number } };
  const read = (id: string) =>
    page.evaluate((id) => {
      const k = Object.keys(localStorage).find((k) => k.startsWith('lfpd.project.') && localStorage[k].includes('"scenes"'))!;
      const q = JSON.parse(localStorage[k]!);
      return (q.project ?? q).scenes[0].items.find((i: { id: string }) => i.id === id);
    }, id) as Promise<Who>;
  /** Where a plan position is on the screen. */
  const at = (x: number, y: number) =>
    page.evaluate(
      ([x, y]) => {
        const stage = (window as unknown as { Konva: { stages: { findOne: (s: string) => { getAbsoluteTransform: () => { point: (p: object) => { x: number; y: number } }; getParent: () => { getAbsoluteTransform: () => { point: (p: object) => { x: number; y: number } } } }; container: () => HTMLElement }[] } }).Konva.stages.find((s) => s.findOne('#who'))!;
        const p = stage.findOne('#who').getParent().getAbsoluteTransform().point({ x, y });
        const r = stage.container().getBoundingClientRect();
        return { x: r.x + p.x, y: r.y + p.y };
      },
      [x, y] as const,
    );
  const drag = async (to: { x: number; y: number }) => {
    const w = await read('who');
    const a = await at(w.pos.x, w.pos.y);
    const b = await at(to.x, to.y);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.up();
  };
  await page.waitForTimeout(500);
  await drag({ x: 30, y: 20 });
  await expect.poll(async () => (await read('who')).onProp?.to).toBe('bed');
  expect((await read('who')).pose).toBe('standing');

  // Pulled a little past the edge they stay on it.
  await drag({ x: 100, y: 20 });
  await expect.poll(async () => Math.round((await read('who')).pos.x)).toBe(60);
  expect((await read('who')).onProp?.to).toBe('bed');

  // Sitting: on the edge, legs over it. Lying: head on the pillows.
  await page.getByRole('button', { name: 'Configure' }).click();
  await page.locator('#pose-seated').click();
  await expect.poll(async () => (await read('who')).onProp?.side).toBe(1);
  expect((await read('who')).rotationDeg).toBe(90);
  await page.locator('#pose-lying').click();
  await expect.poll(async () => (await read('who')).rotationDeg).toBe(0);
  await page.locator('#pose-side-right').click();
  await page.locator('#pose-side-left-way').click();
  await expect.poll(async () => (await read('who')).pose).toBe('side-left');
  expect((await read('who')).onProp?.to).toBe('bed');

  // Pulled well away, they're on the floor, as they were.
  await drag({ x: 240, y: 20 });
  await expect.poll(async () => (await read('who')).onProp).toBeUndefined();
  expect((await read('who')).pose).toBe('side-left');
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await read('who')).onProp?.to).toBe('bed');
});

test('someone sitting with their chair running into a bed gets onto the bed; a rug takes a pattern and a colour', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'checked with a mouse');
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
        { id: 'bed', kind: 'prop', catalogId: 'generic.prop.bed', pos: { x: 0, y: 0 }, rotationDeg: 0 },
        { id: 'who', kind: 'person', catalogId: 'generic.person', label: 'Dana', pos: { x: 260, y: 0 }, rotationDeg: 180, pose: 'seated' },
        { id: 'rug', kind: 'prop', catalogId: 'generic.prop.rug', pos: { x: 0, y: 300 }, rotationDeg: 0 },
      ];
      localStorage[k] = JSON.stringify(q);
      sessionStorage.setItem('put', '1');
    }
  });
  await page.reload();
  const read = (id: string) =>
    page.evaluate((id) => {
      const k = Object.keys(localStorage).find((k) => k.startsWith('lfpd.project.') && localStorage[k].includes('"scenes"'))!;
      const q = JSON.parse(localStorage[k]!);
      return (q.project ?? q).scenes[0].items.find((i: { id: string }) => i.id === id);
    }, id);
  const at = (x: number, y: number) =>
    page.evaluate(
      ([x, y]) => {
        const stage = (window as unknown as { Konva: { stages: { findOne: (s: string) => { getParent: () => { getAbsoluteTransform: () => { point: (p: object) => { x: number; y: number } } } }; container: () => HTMLElement }[] } }).Konva.stages.find((s) => s.findOne('#who'))!;
        const p = stage.findOne('#who').getParent().getAbsoluteTransform().point({ x, y });
        const r = stage.container().getBoundingClientRect();
        return { x: r.x + p.x, y: r.y + p.y };
      },
      [x, y] as const,
    );
  await page.waitForTimeout(500);
  const a = await at(260, 0);
  const b = await at(112, 0);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, a.y, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await read('who')).onProp?.to).toBe('bed');

  const r = await at(0, 300);
  await page.mouse.click(r.x, r.y);
  await page.getByRole('button', { name: 'Configure' }).click();
  await page.getByRole('radio', { name: 'Persian' }).click();
  await page.getByRole('radio', { name: 'Navy' }).click();
  await expect.poll(async () => (await read('rug')).rug).toEqual({ pattern: 'persian', color: '#2c3e5c' });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.getByRole('radio', { name: 'Solid' }).click();
  await page.getByLabel('Custom rug colour').fill('#123456');
  await expect.poll(async () => (await read('rug')).rug).toEqual({ pattern: 'plain', color: '#123456' });
});
