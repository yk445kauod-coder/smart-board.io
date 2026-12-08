import { expect, test } from '@playwright/test';

test('slides export as a multi-page PDF', async ({ page }) => {
  await page.goto('/modern.html#/board');
  await expect(page.locator('.konvajs-content canvas').first()).toBeVisible();
  await page.getByLabel('وضع السبورة').last().selectOption('slides');
  await page.getByRole('button', { name: 'صفحة جديدة' }).click();
  await expect(page.getByTestId('slide-counter')).toHaveText('2 / 2');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'تصدير PDF' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.pdf$/);
});
