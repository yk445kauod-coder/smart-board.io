import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');

test('teacher changes reach a read-only live viewer', async ({ page }) => {
  test.setTimeout(150_000);
  const projectTitle = `Live E2E ${Date.now()}`;

  await page.goto('/modern.html#/login');
  await page.locator('input[type=email]').fill(email!);
  await page.locator('input[type=password]').fill(password!);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/app/projects');

  await page.getByRole('button', { name: 'مشروع جديد' }).click();
  await page.locator('input[placeholder="عنوان المشروع"]').fill(projectTitle);
  await page.getByRole('button', { name: 'إنشاء', exact: true }).click();
  await page.getByLabel('بحث في المشاريع').fill(projectTitle);
  await page.getByRole('link', { name: new RegExp(projectTitle) }).click();
  await page.waitForURL('**/app/projects/**');
  await page.getByRole('button', { name: 'سبورة جديدة' }).first().click();
  await page.waitForURL('**/app/boards/**');
  const boardUrl = page.url();

  const canvas = page.locator('.konvajs-content canvas').first();
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas has no box');

  await page.getByRole('button', { name: 'ملاحظة', exact: true }).click();
  const firstSave = page.waitForResponse((response) => response.request().method() === 'PATCH' && response.url().includes('/boards/') && response.status() === 200);
  await page.mouse.click(box.x + 500, box.y + 300);
  const note = page.locator('textarea');
  await note.fill('Live seed');
  await note.press('Enter');
  await firstSave;

  await page.getByRole('button', { name: 'إجراءات أخرى' }).click();
  await page.getByRole('menuitem', { name: 'Live' }).click();
  await expect(page.getByRole('dialog', { name: 'وضع Live' })).toBeVisible();
  const liveUrl = await page.getByLabel('رابط المشاهدة المباشرة').inputValue();
  expect(liveUrl).toContain(`${boardUrl}?live=1`);
  await page.getByRole('dialog', { name: 'وضع Live' }).getByLabel('إغلاق').click();

  const viewer = await page.context().newPage();
  await viewer.goto(liveUrl);
  await expect(viewer.getByText('عرض مباشر').first()).toBeVisible();
  await expect(viewer.locator('.board-shell')).toBeVisible();
  const before = Number(await viewer.locator('.board-shell').getAttribute('data-element-count'));
  expect(before).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'قلم', exact: true }).click();
  const secondSave = page.waitForResponse((response) => response.request().method() === 'PATCH' && response.url().includes('/boards/') && response.status() === 200);
  await page.mouse.move(box.x + 650, box.y + 380);
  await page.mouse.down();
  await page.mouse.move(box.x + 780, box.y + 440, { steps: 10 });
  await page.mouse.up();
  await secondSave;

  await expect.poll(async () => Number(await viewer.locator('.board-shell').getAttribute('data-element-count')), { timeout: 20_000 }).toBeGreaterThan(before);
  await expect(viewer.getByRole('button', { name: 'قلم', exact: true })).toHaveCount(0);

  await viewer.getByRole('button', { name: /اسأل المدرس/ }).click();
  await viewer.locator('textarea[placeholder="اكتب سؤالك للمدرس…"]').fill('سؤال Live E2E');
  await viewer.getByRole('button', { name: 'إرسال', exact: true }).click();
  await expect(viewer.getByText('تم إرسال سؤالك للمدرس.')).toBeVisible();
  await page.getByRole('button', { name: /إشارات الطلاب/ }).click();
  await expect(page.getByText('سؤال Live E2E')).toBeVisible();
  await viewer.close();
});
