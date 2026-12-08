import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');

test('an organisation sees its plan and balance, and cannot open platform billing', async ({ page }) => {
  await page.goto('/modern.html#/login');
  await page.locator('input[type=email]').fill(email!);
  await page.locator('input[type=password]').fill(password!);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/app/projects');

  await page.goto('/modern.html#/app/settings');
  const card = page.getByTestId('billing-plan');
  await expect(card).toBeVisible();
  await expect(card).toContainText('مجاني');
  await expect(card).toContainText('غير محدود');
  await expect(page.getByRole('link', { name: 'الخطط والأرصدة' })).toHaveCount(0);

  await page.goto('/modern.html#/app/admin/billing');
  await expect(page.getByTestId('admin-billing')).toHaveCount(0);
});
