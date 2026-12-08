import { expect, test } from '@playwright/test';

test('pricing page publishes EGP plans without card or riyal wording', async ({ page }) => {
  await page.goto('/modern.html#/pricing');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('أسعار واضحة');
  await expect(page.getByTestId('plan-price-free')).toContainText('0 ج.م');
  await expect(page.getByTestId('plan-price-pro')).toContainText('299 ج.م');
  await expect(page.getByTestId('plan-price-school')).toContainText('1,499 ج.م');
  await expect(page.getByText('ريال')).toHaveCount(0);
  await expect(page.getByTestId('plan-free')).toContainText('50 طلب ذكاء اصطناعي يومياً');
  await expect(page.getByTestId('plan-free')).toContainText('ملفا PDF يومياً');
  await expect(page.getByTestId('plan-free')).not.toContainText('مفتاح API');

  await page.getByRole('button', { name: /سنوي/ }).click();
  await expect(page.getByTestId('plan-price-pro')).toContainText('2,990 ج.م');
  await expect(page.getByTestId('plan-price-school')).toContainText('14,990 ج.م');
});

test('landing page shows the free EGP plan and links to pricing', async ({ page }) => {
  await page.goto('/modern.html#/');
  await expect(page.getByRole('link', { name: 'الأسعار' }).first()).toBeVisible();
  await expect(page.getByText('0 ج.م').first()).toBeVisible();
  await expect(page.getByText('ريال')).toHaveCount(0);
});
