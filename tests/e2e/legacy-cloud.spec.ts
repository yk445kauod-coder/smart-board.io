import { expect, test } from '@playwright/test';

test('the original board exposes the Neon cloud panel', async ({ page }) => {
  await page.goto('/legacy.html?studio=1');
  await expect(page.getByRole('button', { name: /السحابة|Cloud/ })).toBeVisible();
  await page.getByRole('button', { name: /السحابة|Cloud/ }).click();
  const dialog = page.getByRole('dialog', { name: /سبورات السحابة|Cloud boards/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Sign in to link this board to Neon|سجّل الدخول/)).toBeVisible();
});
