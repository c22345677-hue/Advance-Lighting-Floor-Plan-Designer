import { expect, test, type Page } from '@playwright/test';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAFCAIAAADzBuo/AAAAEklEQVR4nGP4z8CAB+GTG8HSALfKY52fTcuYAAAAAElFTkSuQmCC', 'base64');
/** A one-page drawing: a 200 × 100 box. */
const PDF = Buffer.from(
  `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R 5 0 R]/Count 2>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 200]/Contents 4 0 R>>endobj
4 0 obj<</Length 33>>stream
4 w 100 50 200 100 re S
endstream endobj
5 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]/Contents 4 0 R>>endobj
trailer<</Root 1 0 R>>
`,
);
const menu = (phone: boolean) => (phone ? '#phone-more' : '#open-file-menu');
const pre = (phone: boolean) => (phone ? 'more' : 'file');
const scaleOf = (page: Page) => page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k)!).map((t) => /"trace":\{[^}]*\}[^}]*\}/.exec(t)?.[0]).find(Boolean) ?? '');

test('a shared link opens to look at only, and a copy can be made', async ({ page, context }, info) => {
  test.skip(!['desktop', 'phone'].includes(info.project.name), 'checked on desktop and phone');
  const phone = info.project.name === 'phone';
  await page.goto('./');
  await page.locator('#project-btn').click();
  await page.getByLabel('Project name').fill('Night kitchen');
  await page.locator('#project-btn').click();
  await page.locator(menu(phone)).click();
  await page.locator(`#${pre(phone)}-share`).click();
  await expect(page.locator('#share-link')).toHaveValue(/#p=[\w-]{200,}$/);
  const link = await page.locator('#share-link').inputValue();

  const guest = await context.browser()!.newContext(info.project.use);
  const theirs = await guest.newPage();
  await theirs.goto(link);
  await expect(theirs.locator('.shared-head')).toContainText('Night kitchen');
  await expect(theirs.locator('.shared-head')).toContainText('View only');
  await expect(theirs.locator('.panel')).toBeHidden();
  if (phone) {
    // The plan follows a finger here too, and is drawn there once it rests.
    const cdp = await guest.newCDPSession(theirs);
    const at = (touchPoints: { x: number; y: number }[], type: 'touchStart' | 'touchMove' | 'touchEnd') => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const moved = () => theirs.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.stage .konvajs-content canvas')!).transform).f);
    await at([{ x: 60, y: 250 }], 'touchStart');
    let most = 0;
    for (let k = 1; k <= 8; k++) {
      await at([{ x: 60, y: 250 + k * 20 }], 'touchMove');
      most = Math.max(most, await moved());
    }
    expect(most).toBeGreaterThan(30);
    await at([], 'touchEnd');
    await expect.poll(moved).toBe(0);
  }
  await theirs.keyboard.press('Control+a');
  await theirs.keyboard.press('Delete');
  expect(await theirs.evaluate(() => JSON.stringify(localStorage).includes('Night kitchen'))).toBe(false);
  await theirs.locator(menu(phone)).click();
  await theirs.locator(`#${pre(phone)}-copy`).click();
  await expect(theirs.locator('#project-btn .project-name')).toHaveText('Night kitchen');
  await theirs.reload();
  await expect(theirs.locator('#project-btn .project-name')).toHaveText('Night kitchen');
  await guest.close();
});

test('a damaged link says so', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'checked once');
  await page.goto('./#p=nonsense');
  await expect(page.getByText(/incomplete or damaged/)).toBeVisible();
});

for (const [kind, file] of [
  ['photo', { name: 'plan.png', mimeType: 'image/png', buffer: PNG }],
  ['PDF', { name: 'plan.pdf', mimeType: 'application/pdf', buffer: PDF }],
] as const)
  test(`a ${kind} is traced to scale, and is still there after reload`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'checked once');
    await page.goto('./');
    await page.locator('#trace-input').setInputFiles(file);
    const bar = page.getByRole('toolbar', { name: 'Trace a picture' });
    await expect(bar).toContainText('tap one end', { timeout: 20_000 }); // the 3D views start up at the same time
    const sheet = (await page.locator('.gesture-sheet').boundingBox())!;
    const y = sheet.y + sheet.height * 0.6;
    await page.mouse.click(sheet.x + 500, y);
    await page.mouse.click(sheet.x + 700, y);
    await bar.getByLabel('Real length').fill('8');
    await bar.getByRole('button', { name: 'Set scale' }).click();
    if (kind === 'PDF') {
      await expect(bar).toContainText('Page 1 of 2');
      await bar.getByRole('button', { name: 'Next page' }).click();
      await expect(bar).toContainText('Page 2 of 2');
      await expect(page.getByText("Couldn't read that page.")).toHaveCount(0);
      await expect.poll(() => scaleOf(page)).toContain('"ratio":1,'); // the second page's own shape
    }
    await bar.getByRole('button', { name: 'Done' }).click();
    await expect.poll(() => scaleOf(page)).toContain('"scaled":true');
    await page.reload();
    await page.getByRole('button', { name: /layers/i }).first().click();
    await expect(page.locator('#trace-show')).toBeChecked();
  });

test('looks switch the lights, and a shot goes in the shot list', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'checked once');
  await page.goto('./');
  await page.locator('#looks').click();
  await page.getByLabel('Look name').fill('Day');
  await page.getByRole('button', { name: 'Keep look' }).click();
  await expect(page.locator('.look-row .row')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Keep .* as a shot$/ }).first().click();
  await page.locator('#open-reports').click();
  await page.locator('#open-shots').click();
  await expect(page.locator('.shot')).toHaveCount(1);
  await expect(page.locator('.shot-code')).toHaveText('1A');
  await expect(page.locator('img.shot-still')).toBeVisible({ timeout: 30_000 }); // its picture waits for the 3D view
  await page.getByLabel('Name of shot 1A').fill('Opening');
  await page.getByRole('button', { name: 'Go to shot' }).click();
  await expect(page.locator('.shot')).toHaveCount(0);
});
