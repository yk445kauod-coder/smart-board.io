import { expect, test } from '@playwright/test';

test('enters and exits full-screen presentation mode', async ({ page }) => {
  await page.goto('/modern.html#/board');
  await expect(page.locator('.konvajs-content canvas').first()).toBeVisible();

  await page.getByRole('button', { name: 'وضع العرض' }).click();
  const shell = page.locator('.board-shell');
  await expect(shell).toHaveAttribute('data-presenting', 'true');
  await expect(page.getByTestId('present-counter')).toHaveText('1 / 1');
  await expect(page.getByRole('button', { name: 'خروج من العرض' })).toBeVisible();

  await page.getByRole('button', { name: 'خروج من العرض' }).click();
  await expect(shell).not.toHaveAttribute('data-presenting', 'true');
  await expect(page.getByRole('button', { name: 'وضع العرض' })).toBeVisible();
});
