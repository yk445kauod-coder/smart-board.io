import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');

test('sign in, create a project and board, autosave, and save to the library', async ({ page }) => {
  test.setTimeout(120_000);
  const projectTitle = `مشروع E2E ${Date.now()}`;
  const libraryTitle = `عنصر E2E ${Date.now()}`;
  page.on('dialog', (dialog) => void dialog.accept(libraryTitle));

  await page.goto('/login');
  await page.locator('input[type=email]').fill(email!);
  await page.locator('input[type=password]').fill(password!);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/app/projects');

  await page.getByRole('link', { name: 'المؤسسة' }).click();
  await page.waitForURL('**/app/settings');
  await expect(page.getByRole('heading', { name: 'المؤسسة' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'الأعضاء' })).toBeVisible();
  await page.goto('/app/projects');
  await page.waitForURL('**/app/projects');

  await page.getByRole('button', { name: 'مشروع جديد' }).click();
  await page.locator('input[placeholder="عنوان المشروع"]').fill(projectTitle);
  await page.getByRole('button', { name: 'إنشاء', exact: true }).click();

  const search = page.getByLabel('بحث في المشاريع');
  await search.fill(projectTitle);
  await expect(page.getByRole('link', { name: new RegExp(projectTitle) })).toBeVisible();
  await page.getByLabel('ترتيب المشاريع').selectOption('title');
  await expect(page.getByRole('link', { name: new RegExp(projectTitle) })).toBeVisible();
  await search.fill('');
  await page.getByRole('link', { name: new RegExp(projectTitle) }).click();
  await page.waitForURL('**/app/projects/**');

  await page.getByRole('button', { name: 'سبورة جديدة' }).first().click();
  await page.waitForURL('**/app/boards/**');
  const canvas = page.locator('.konvajs-content canvas').first();
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas has no box');

  await page.getByRole('button', { name: 'قلم', exact: true }).click();
  await page.mouse.move(box.x + 280, box.y + 260);
  await page.mouse.down();
  await page.mouse.move(box.x + 430, box.y + 330, { steps: 10 });
  await page.mouse.up();

  const saved = page.waitForResponse(
    (response) => response.request().method() === 'PATCH' && response.url().includes('/boards/') && response.status() === 200,
  );
  await page.getByRole('button', { name: 'ملاحظة', exact: true }).click();
  await page.mouse.click(box.x + 600, box.y + 320);
  const note = page.locator('textarea');
  await expect(note).toBeVisible();
  await note.fill('Auth sticky');
  await note.press('Enter');
  await saved;

  await page.getByRole('button', { name: 'PDF Lab' }).click();
  const pdfDialog = page.getByRole('dialog', { name: 'PDF Lab' });
  await expect(pdfDialog).toBeVisible();
  await pdfDialog.locator('input[type=file]').setInputFiles('tests/fixtures/simple.pdf');
  await expect(pdfDialog.getByLabel('نص صفحة PDF')).toHaveValue(/Water cycle/);
  await pdfDialog.locator('input[type=file]').setInputFiles('tests/fixtures/scanned.pdf');
  await expect(pdfDialog.getByLabel('نص صفحة PDF')).toHaveValue('');
  await pdfDialog.getByLabel('لغة OCR').selectOption('eng');
  await pdfDialog.getByRole('button', { name: 'OCR الصفحة' }).click();
  await expect(pdfDialog.getByLabel('نص صفحة PDF')).toHaveValue(/Water cycle OCR test/, { timeout: 120_000 });
  await pdfDialog.getByRole('button', { name: 'أرسل نص الصفحة' }).click();
  await expect(page.getByText(/PDF:.*scanned\.pdf/)).toBeVisible();

  const aiSaved = page.waitForResponse(
    (response) => response.request().method() === 'PATCH' && response.url().includes('/boards/') && response.status() === 200,
  );
  const aiResponse = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().includes('/ai/lesson'),
  );
  const beforeAgent = Number(await page.locator('.board-shell').getAttribute('data-element-count'));
  await page.getByRole('button', { name: 'المدرس الذكي' }).click();
  await page.getByRole('button', { name: 'ابدأ المؤقت' }).click();
  await expect(page.getByRole('timer')).toHaveText(/09:5\d/, { timeout: 5_000 });
  await page.getByRole('button', { name: 'إيقاف مؤقت' }).click();
  await expect(page.getByRole('button', { name: 'استئناف' })).toBeVisible();
  await page.getByLabel('طلب الدرس').fill('اشرح دورة الماء لطلاب الصف الخامس');
  await expect(page.getByRole('button', { name: /استمع/ })).toBeVisible();
  const aiRequest = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().includes('/ai/lesson/stream'),
  );
  const searchResponse = page.waitForResponse(
    (response) => response.request().method() === 'GET' && response.url().includes('/ai/search'),
  );
  await page.getByRole('button', { name: 'ابحث في ويكيبيديا' }).click();
  expect((await searchResponse).status()).toBe(200);
  await expect(page.getByText(/مصادر/)).toBeVisible();
  await page.getByRole('button', { name: 'حضّر السبورة' }).click();
  expect((await aiRequest).postData()).toContain('Water cycle OCR test');
  expect((await aiRequest).postData()).toContain('"audience":"class"');
  expect((await aiResponse).status()).toBe(200);
  await expect(page.getByText('مقدمة').first()).toBeVisible();
  await expect.poll(async () => Number(await page.locator('.board-shell').getAttribute('data-element-count'))).toBeGreaterThan(beforeAgent);
  await aiSaved;
  await expect(page.getByLabel('السماح للوكيل بتعديل السبورة')).toBeChecked();
  await expect(page.locator('[aria-label="سجل الوكيل"]')).toContainText('مقدمة');
  const beforeUndo = Number(await page.locator('.board-shell').getAttribute('data-element-count'));
  await page.getByRole('button', { name: 'تراجع عن آخر خطوة للوكيل' }).click();
  await expect.poll(async () => Number(await page.locator('.board-shell').getAttribute('data-element-count'))).toBeLessThan(beforeUndo);
  await page.getByLabel('السماح للوكيل بتعديل السبورة').uncheck();
  await expect(page.getByRole('button', { name: 'أعد الرسم' })).toBeDisabled();
  await page.getByLabel('السماح للوكيل بتعديل السبورة').check();
  await expect(page.getByRole('button', { name: 'أكمل' })).toBeVisible();
  const continued = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().includes('/ai/lesson/stream') && response.status() === 200,
  );
  await page.getByRole('button', { name: 'أكمل' }).click();
  expect((await continued).status()).toBe(200);
  await page.getByRole('button', { name: 'إغلاق' }).click();

  const library = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().includes('/library') && response.status() === 201,
  );
  await page.getByRole('button', { name: 'حفظ في المكتبة' }).click();
  await library;

  await page.goto('/app/library');
  await expect(page.getByRole('heading', { name: 'المكتبة' })).toBeVisible();
  await expect(page.getByText(libraryTitle)).toBeVisible();
});
