import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('phone toolbar keeps every board tool reachable through bottom sheets', async ({ page }) => {
  await page.goto('/board');

  await expect(page.getByRole('button', { name: 'قلم', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ملاحظة', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'المزيد', exact: true })).toBeVisible();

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
