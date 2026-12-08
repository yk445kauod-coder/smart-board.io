import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function expectInsideViewport(page: Page, locator: Locator, label: string) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`${label} has no box`);
  const width = page.viewportSize()?.width ?? 0;
  expect(box.x, `${label} left edge`).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `${label} right edge`).toBeLessThanOrEqual(width + 1);
}

async function zoomLabel(page: Page): Promise<string> {
  return (await page.getByRole('status', { name: 'نسبة التكبير (هاتف)' }).textContent()) ?? '';
}

test('phone toolbar keeps every board tool reachable through bottom sheets', async ({ page }) => {
  await page.goto('/modern.html#/board');

  await expect(page.getByRole('button', { name: 'قلم', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ملاحظة', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'المزيد', exact: true })).toBeVisible();
  const mobileTools = page.locator('.mobile-toolbar button');
  for (let index = 0; index < await mobileTools.count(); index += 1) {
    await expectInsideViewport(page, mobileTools.nth(index), `mobile tool ${index}`);
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.getByRole('button', { name: 'المزيد', exact: true }).tap();
  const actions = page.getByRole('dialog', { name: 'المزيد من الأدوات' });
  await expect(actions.getByRole('button', { name: 'أشكال', exact: true })).toBeVisible();
  await actions.getByRole('button', { name: 'أشكال', exact: true }).tap();
  const shapes = page.getByRole('dialog', { name: 'الأشكال' });
  await expect(shapes).toBeVisible();
  await shapes.getByRole('button', { name: 'دائرة', exact: true }).tap();
  await expect(shapes).toBeHidden();

  await page.getByRole('button', { name: 'اللون', exact: true }).tap();
  const style = page.getByRole('dialog', { name: 'اللون والسمك' });
  await expect(style.getByRole('button', { name: 'سمك 8', exact: true })).toBeVisible();
  await style.getByRole('button', { name: 'إغلاق', exact: true }).tap();
  await expect(style).toBeHidden();

  await page.getByRole('button', { name: 'المزيد', exact: true }).tap();
  const moreActions = page.getByRole('dialog', { name: 'المزيد من الأدوات' });
  await expect(moreActions.getByRole('button', { name: 'تنزيل صورة', exact: true })).toBeVisible();
  await moreActions.getByRole('button', { name: 'إغلاق', exact: true }).tap();
  await expect(moreActions).toBeHidden();

  await page.getByRole('button', { name: 'قلم', exact: true }).tap();
  const canvas = page.locator('.konvajs-content canvas').first();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas has no box');
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.45, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => page.evaluate(() => {
    const raw = localStorage.getItem('smartboard:guest-doc');
    return raw ? (JSON.parse(raw) as { elements?: unknown[] }).elements?.length ?? 0 : 0;
  })).toBeGreaterThan(0);
});


test('first pinch zooms instead of painting ink', async ({ page }) => {
  await page.goto('/modern.html#/board');
  const before = await zoomLabel(page);
  const client = await page.context().newCDPSession(page);
  await client.send('Input.synthesizePinchGesture', { x: 195, y: 420, scaleFactor: 1.8, relativeSpeed: 800 });
  await expect.poll(() => zoomLabel(page)).not.toBe(before);
  const elements = await page.evaluate(() => {
    const raw = localStorage.getItem('smartboard:guest-doc');
    return raw ? (JSON.parse(raw) as { elements?: unknown[] }).elements?.length ?? 0 : 0;
  });
  expect(elements).toBe(0);
});

test('sticky editor stays readable on a phone', async ({ page }) => {
  await page.goto('/modern.html#/board');
  await page.getByRole('button', { name: 'ملاحظة', exact: true }).tap();
  const canvas = page.locator('.konvajs-content canvas').first();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas has no box');
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 3);
  const editor = page.locator('textarea.sticky-editor');
  await expect(editor).toBeVisible();
  const fontSize = await editor.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(14);
});

test.describe('landscape phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('desktop toolbar wraps instead of hiding zoom and fit', async ({ page }) => {
    await page.goto('/modern.html#/board');
    const buttons = page.locator('.board-toolbar button');
    for (let index = 0; index < await buttons.count(); index += 1) {
      await expectInsideViewport(page, buttons.nth(index), `landscape toolbar ${index}`);
    }
    await expect(page.getByRole('button', { name: 'ملاءمة', exact: true })).toBeVisible();
  });
});
