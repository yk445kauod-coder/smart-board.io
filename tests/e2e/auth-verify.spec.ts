import { expect, test } from '@playwright/test';

test('verification page renders the email and code controls', async ({ page }) => {
  await page.goto('/verify?email=teacher%40example.com');
  await expect(page.getByRole('heading', { name: 'تحقق من بريدك' })).toBeVisible();
  await expect(page.getByLabel('البريد الإلكتروني')).toHaveValue('teacher@example.com');
  await expect(page.getByLabel('رمز التحقق')).toBeVisible();
  await expect(page.getByRole('button', { name: 'تفعيل الحساب' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'إعادة إرسال الرمز' })).toBeVisible();
});
