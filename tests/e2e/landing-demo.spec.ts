import { expect, test } from '@playwright/test';

test('landing demo shows real product scenes and can play with narration controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'مشاهد حقيقية من السبورة، بصوت.' })).toBeVisible();
  await expect(page.locator('#demo img')).toHaveAttribute('src', /demo\/lesson\.png/);
  await page.getByRole('button', { name: 'شغّل العرض بالصوت' }).click();
  await expect(page.getByRole('button', { name: 'إيقاف العرض' })).toBeVisible();
  await page.getByRole('button', { name: 'التالي ←' }).click();
  await expect(page.locator('#demo img')).toHaveAttribute('src', /demo\/agent\.png/);
  await page.getByRole('button', { name: 'إيقاف العرض' }).click();
  await expect(page.getByRole('button', { name: 'شغّل العرض بالصوت' })).toBeVisible();
});
