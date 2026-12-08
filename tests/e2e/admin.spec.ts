import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');

test('a platform owner can review users, codes and flags', async ({ page }) => {
  await page.goto('/modern.html#/login');
  await page.locator('input[type=email]').fill(email!);
  await page.locator('input[type=password]').fill(password!);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/app/projects');

  await page.goto('/modern.html#/app/admin');
  await expect(page.getByTestId('admin-console')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'إدارة المنصة' })).toBeVisible();

  await page.getByRole('tab', { name: 'المستخدمون والأدوار' }).click();
  await expect(page.getByRole('columnheader', { name: 'البريد' })).toBeVisible();

  await page.getByRole('tab', { name: 'أكواد التفعيل' }).click();
  await expect(page.getByRole('button', { name: 'إنشاء الكود' })).toBeVisible();

  await page.getByRole('tab', { name: 'المفاتيح' }).click();
  await expect(page.getByText('atlas', { exact: true })).toBeVisible();
});
