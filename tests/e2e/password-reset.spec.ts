import { expect, test } from '@playwright/test';

test('forgot password sends a generic reset request', async ({ page }) => {
  let body: Record<string, unknown> | null = null;
  await page.route('**/request-password-reset', async (route) => {
    body = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: true, message: 'If this email exists, check your email' }),
    });
  });

  await page.goto('/forgot-password');
  await page.getByLabel('الإيميل').fill('teacher@school.edu');
  await page.getByRole('button', { name: 'أرسل رابط الاستعادة' }).click();

  await expect(page.getByRole('status')).toContainText('إن كان هذا البريد مسجلاً');
  expect(body).toMatchObject({ email: 'teacher@school.edu' });
  expect(String(body?.redirectTo)).toContain('/reset-password');
});

test('reset password validates confirmation and posts the new password', async ({ page }) => {
  let body: Record<string, unknown> | null = null;
  await page.route('**/reset-password', async (route) => {
    body = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.goto('/reset-password?token=test-token');
  await page.getByLabel('كلمة المرور الجديدة').fill('correct horse battery staple');
  await page.getByLabel('تأكيد كلمة المرور').fill('different password');
  await page.getByRole('button', { name: 'احفظ كلمة المرور' }).click();
  await expect(page.getByText('كلمتا المرور غير متطابقتين.')).toBeVisible();
  expect(body).toBeNull();

  await page.getByLabel('تأكيد كلمة المرور').fill('correct horse battery staple');
  await page.getByRole('button', { name: 'احفظ كلمة المرور' }).click();
  await expect(page.getByRole('status')).toContainText('تم تعيين كلمة المرور');
  expect(body).toMatchObject({ token: 'test-token', newPassword: 'correct horse battery staple' });
});

test('reset password without a token points back to the request page', async ({ page }) => {
  await page.goto('/reset-password');
  await expect(page.getByText('رابط إعادة التعيين غير مكتمل.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'طلب رابط جديد' })).toHaveAttribute('href', '/forgot-password');
});
