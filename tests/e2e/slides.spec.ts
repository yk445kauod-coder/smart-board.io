import { expect, test } from '@playwright/test';

test('guest board creates and navigates slides', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/modern.html#/board');
  await expect(page.locator('.konvajs-content canvas').first()).toBeVisible();

  const mode = page.getByLabel('وضع السبورة').last();
  await mode.selectOption('slides');
  await expect(page.getByTestId('slide-counter')).toHaveText('1 / 1');

  await page.getByRole('button', { name: 'صفحة جديدة' }).click();
  await expect(page.getByTestId('slide-counter')).toHaveText('2 / 2');

  await page.getByRole('button', { name: 'السابق' }).click();
  await expect(page.getByTestId('slide-counter')).toHaveText('1 / 2');
  await expect(page.getByText('محفوظ')).toBeVisible();

  await page.reload();
  await expect(page.locator('.konvajs-content canvas').first()).toBeVisible();
  await expect(page.getByTestId('slide-counter')).toHaveText('1 / 2');
  expect(errors).toEqual([]);
});
