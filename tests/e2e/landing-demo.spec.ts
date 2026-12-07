import { expect, test } from '@playwright/test';

test('landing demo shows real product scenes with playback controls and no narration', async ({ page }) => {
  await page.goto('/modern.html#/');
  await expect(page.getByRole('heading', { name: 'مشاهد حقيقية من السبورة.' })).toBeVisible();
  await expect(page.locator('#demo img')).toHaveAttribute('src', /demo\/lesson\.png/);
  await page.getByRole('button', { name: 'شغّل العرض' }).click();
  await expect(page.getByRole('button', { name: 'إيقاف العرض' })).toBeVisible();
  await page.getByRole('button', { name: 'التالي ←' }).click();
  await expect(page.locator('#demo img')).toHaveAttribute('src', /demo\/agent\.png/);
  await page.getByRole('button', { name: 'إيقاف العرض' }).click();
  await expect(page.getByRole('button', { name: 'شغّل العرض' })).toBeVisible();
});
