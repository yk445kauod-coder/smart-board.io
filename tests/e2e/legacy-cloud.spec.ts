import { expect, test } from '@playwright/test';

test('the original board exposes the Neon cloud panel', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Enter Workspace/ }).click();
  for (let step = 0; step < 5; step += 1) {
    await page.getByRole('button', { name: /^Next/ }).click();
  }
  await page.getByRole('button', { name: /Start Teaching/ }).click();
  await expect(page.getByRole('button', { name: 'Cloud boards' })).toBeVisible();
  await page.getByRole('button', { name: 'Cloud boards' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cloud boards' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Sign in to link this board to Neon|سجّل الدخول/)).toBeVisible();
});
