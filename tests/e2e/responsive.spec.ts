import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test('phone app shell has five reachable tabs and a working more sheet', async ({ page }) => {
  test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/modern.html#/login');
  await page.locator('input[type=email]').fill(email!);
  await page.locator('input[type=password]').fill(password!);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/app/projects');

  const bottom = page.getByRole('navigation', { name: 'التنقل السفلي' });
  await expect(bottom).toBeVisible();
  await expect(bottom.getByRole('link')).toHaveCount(4);
  await expect(bottom.getByRole('button', { name: 'المزيد' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

  await bottom.getByRole('button', { name: 'المزيد' }).click();
  const sheet = page.getByRole('dialog', { name: 'المزيد من التنقل' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('link', { name: 'المؤسسة' })).toBeVisible();
  await sheet.getByRole('link', { name: 'المؤسسة' }).click();
  await page.waitForURL('**/app/settings');
  await expect(sheet).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

const VIEWPORTS = [
  { name: 'small-phone', width: 320, height: 568 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];

test('login card fits a 390px phone without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/modern.html#/login');
  await expect(page.getByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'login horizontal overflow').toBeLessThanOrEqual(1);
  const card = await page.locator('form').boundingBox();
  if (!card) throw new Error('login form has no box');
  expect(card.x).toBeGreaterThanOrEqual(0);
  expect(card.x + card.width).toBeLessThanOrEqual(390);
});

test('short desktop keeps every tool reachable in the toolbar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 993 });
  await page.goto('/modern.html#/board');
  const sticky = page.getByRole('button', { name: 'ملاحظة', exact: true });
  await expect(sticky).toBeVisible();
  const toolbar = await page.locator('.board-toolbar').boundingBox();
  if (!toolbar) throw new Error('toolbar has no box');
  expect(toolbar.y + toolbar.height).toBeLessThanOrEqual(993);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

for (const viewport of VIEWPORTS) {
  test(`${viewport.name} keeps the board usable without horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/modern.html#/board');
    const canvas = page.locator('.konvajs-content canvas').first();
    await expect(canvas).toBeVisible();
    await expect(page.getByRole('button', { name: 'قلم', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'ملاحظة', exact: true })).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${viewport.name} horizontal overflow`).toBeLessThanOrEqual(1);

    const box = await canvas.boundingBox();
    if (!box) throw new Error('canvas has no box');
    await page.getByRole('button', { name: 'قلم', exact: true }).click();
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.45, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => page.evaluate(() => {
      const raw = localStorage.getItem('smartboard:guest-doc');
      return raw ? (JSON.parse(raw) as { elements?: unknown[] }).elements?.length ?? 0 : 0;
    })).toBeGreaterThan(0);
  });
}
