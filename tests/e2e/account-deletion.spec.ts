import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');

test('a new account can delete its account and data', async ({ page }) => {
  test.setTimeout(150_000);
  const unique = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const disposableEmail = `e2e-delete-${unique}@example.test`;
  const disposablePassword = `Delete-Pass-${unique}`;

  await page.goto('/modern.html#/signup');
  await page.getByRole('textbox', { name: 'الاسم' }).fill('حساب حذف تجريبي');
  await page.getByRole('textbox', { name: 'الإيميل' }).fill(disposableEmail);
  await page.getByLabel('كلمة المرور').fill(disposablePassword);
  await page.getByRole('radio', { name: '18 سنة أو أكثر' }).check();
  await page.getByRole('checkbox', { name: /أوافق على/ }).check();
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click();
  await page.waitForURL(/\/app\/(onboarding|projects)/, { timeout: 30_000 });
  if (page.url().includes('/app/onboarding')) {
    await page.getByRole('button', { name: 'تخطي المرشد' }).click();
    await page.waitForURL('**/app/projects', { timeout: 30_000 });
  }

  await page.goto('/modern.html#/app/files');
  const uploadResponse = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().endsWith('/uploads'),
  );
  await page.getByTestId('file-input').setInputFiles({
    name: 'delete-me.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=', 'base64'),
  });
  expect((await uploadResponse).status()).toBe(201);

  await page.goto('/modern.html#/app/settings');
  await expect(page.getByTestId('danger-zone')).toBeVisible();
  await page.getByRole('button', { name: 'حذف حسابي' }).click();
  const deleted = page.waitForResponse(
    (response) => response.request().method() === 'DELETE' && response.url().endsWith('/api/me') && response.status() === 200,
  );
  await page.getByLabel('تأكيد حذف الحساب').fill('حذف');
  await page.getByRole('button', { name: 'تأكيد الحذف' }).click();
  const deletion = await deleted;
  expect(deletion.status()).toBe(200);
  expect((await deletion.json()).filesDeleted).toBe(1);
  await page.waitForURL('**/login', { timeout: 30_000 });

  await page.getByRole('textbox', { name: 'الإيميل' }).fill(disposableEmail);
  await page.getByLabel('كلمة المرور').fill(disposablePassword);
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 15_000 });
  expect(page.url()).toContain('/login');
});
