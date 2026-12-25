import { expect, test } from '@playwright/test';

test('manual control starts from the top row and shows how to steer until it ends', async ({ page }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  await page.goto('./');
  const view = page.locator('.camera-window').first();
  const button = view.locator('.camera-window-head').getByRole('button', { name: 'Manual control' });
  if (info.project.name === 'phone') await view.getByRole('button', { name: /^Open .* view$/ }).click();
  await expect(view.locator('.fly-row')).toHaveCount(0);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  const exit = view.getByRole('button', { name: /exit manual control/ });
  await expect(exit).toBeInViewport({ ratio: 1 });
  await expect(exit).toContainText(info.project.name === 'phone' ? 'Tap' : 'Esc');
  await page.keyboard.press('Escape');
  await expect(view.locator('.fly-row')).toHaveCount(0);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});

test('a flight lands on the plan, and undo takes it back in the picture too', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'checked on desktop');
  test.setTimeout(150_000);
  await page.goto('./');
  const view = page.locator('.camera-window').first();
  const canvas = view.locator('canvas');
  const width = () => canvas.evaluate((c: HTMLCanvasElement) => c.width);
  const pixels = async () => {
    const shot = (await canvas.screenshot()).toString('base64');
    return page.evaluate(async (png) => {
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const small = document.createElement('canvas');
      [small.width, small.height] = [64, 36];
      const g = small.getContext('2d')!;
      g.drawImage(img, 0, 0, 64, 36);
      return [...g.getImageData(0, 0, 64, 36).data];
    }, shot);
  };
  const apart = (a: number[], b: number[]) => a.reduce((n, v, k) => n + Math.abs(v - b[k]!), 0) / a.length;
  const camera = () =>
    page.evaluate(() => {
      const text = Object.entries(localStorage).find(([k, v]) => k.startsWith('lfpd.project.') && v.includes('"scenes"'))?.[1];
      if (!text) return null;
      const q = JSON.parse(text);
      return (q.project ?? q).scenes[0].items.find((i: { kind: string }) => i.kind === 'camera').pos as { x: number; y: number };
    });
  await expect.poll(camera).not.toBeNull();
  const was = (await camera())!;
  const moved = async () => {
    const at = (await camera())!;
    return Math.hypot(at.x - was.x, at.y - was.y);
  };
  const sharp = await width();
  await view.getByRole('button', { name: 'Manual control' }).click();
  // Held until it's well away, however slow the machine.
  const held = async () => {
    // (Repeating, as a held key does: the window may lose it for a moment.)
    await page.keyboard.down('d');
    return moved();
  };
  await expect.poll(held, { timeout: 60_000 }).toBeGreaterThan(80);
  await page.keyboard.up('d');
  // At rest it's drawn in full again.
  await expect.poll(width, { timeout: 20_000 }).toBe(sharp);
  await page.waitForTimeout(1500);
  const there = await pixels();
  await page.keyboard.press('Control+z');
  await expect.poll(moved, { timeout: 20_000 }).toBeLessThan(1);
  await expect.poll(async () => apart(there, await pixels()), { timeout: 20_000 }).toBeGreaterThan(2);
});

test('full screen starts manual control, Esc hands the mouse back, and leaving ends it', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'checked on desktop (a phone has its own big view)');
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

test('on a phone the camera views leave the plan free, upright and on its side, and open with a tap', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phones only');
  for (const size of [{ width: 360, height: 640 }, { width: 740, height: 360 }]) {
    await page.setViewportSize(size);
    await page.goto('./');
    const view = page.locator('.camera-window').first();
    const open = view.getByRole('button', { name: /^Open .* view$/ });
    await expect(open).toBeVisible();
    const [dock, stage, bar] = await Promise.all(['.camera-dock', '.stage', '.topbar'].map(async (s) => (await page.locator(s).boundingBox())!));
    expect((dock!.width * dock!.height) / (stage!.width * stage!.height)).toBeLessThan(0.25);
    expect(bar!.height).toBeLessThan(size.height * 0.2);
    await open.click();
    const picture = view.locator('.view3d');
    await expect(picture).toBeInViewport({ ratio: 1 });
    expect((await picture.boundingBox())!.width).toBeGreaterThan(size.width * 0.6);
    // It keeps following its actor until manual control is asked for.
    await expect(view.getByRole('button', { name: 'Manual control', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await view.getByRole('button', { name: 'Back to the plan' }).click();
    await expect(open).toBeVisible();
  }
});
