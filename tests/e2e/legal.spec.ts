import { expect, test } from '@playwright/test';

test('privacy, terms and guardian pages expose the operational notice and cross-links', async ({ page }) => {
  await page.goto('/modern.html#/privacy');
  await expect(page.getByRole('heading', { name: /سياسة الخصوصية/ })).toBeVisible();
  await expect(page.getByRole('note')).toContainText('ملاحظة تشغيلية');
  await expect(page.getByRole('note')).toContainText('قبل الإطلاق التجاري');
  await page.getByRole('link', { name: 'الشروط' }).click();
  await expect(page.getByRole('heading', { name: /شروط الاستخدام/ })).toBeVisible();
  await page.getByRole('link', { name: 'موافقة ولي الأمر' }).click();
  await expect(page.getByRole('heading', { name: /موافقة ولي الأمر/ })).toBeVisible();
  await expect(page.getByText(/يجب اعتماد صيغة الموافقة/)).toBeVisible();
});

test('signup requires an age answer and legal consent', async ({ page }) => {
  await page.goto('/modern.html#/signup');
  await page.getByRole('textbox', { name: 'الاسم' }).fill('فحص موافقة');
  await page.getByRole('textbox', { name: 'الإيميل' }).fill(`legal-${Date.now()}@example.test`);
  await page.getByLabel('كلمة المرور').fill('Legal-Pass-12345');
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click();
  await expect(page.getByText('حدّد عمرك قبل إنشاء الحساب.')).toBeVisible();
});

test('minor signup requires a guardian email before account creation', async ({ page }) => {
  await page.goto('/modern.html#/signup');
  await page.getByRole('textbox', { name: 'الاسم' }).fill('فحص ولي الأمر');
  await page.getByRole('textbox', { name: 'الإيميل' }).fill(`minor-${Date.now()}@example.test`);
  await page.getByLabel('كلمة المرور').fill('Legal-Pass-12345');
  await page.getByLabel('أقل من 18').check();
  await page.getByRole('checkbox').first().check();
  await page.getByRole('checkbox').last().check();
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click();
  await expect(page.getByText('أدخل بريد ولي الأمر لحسابات أقل من 18.')).toBeVisible();
});
