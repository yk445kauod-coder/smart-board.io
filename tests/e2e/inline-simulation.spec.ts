import { expect, test } from '@playwright/test';

test('simulation runs inline on the board, not in a modal', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/modern.html#/board');
  await expect(page.locator('.konvajs-content canvas').first()).toBeVisible();

  await page.getByRole('button', { name: 'إجراءات أخرى' }).click();
  await page.getByRole('menuitem', { name: 'مختبر المحاكاة' }).click();
  await expect(page.getByRole('dialog', { name: 'مختبر المحاكاة' })).toBeVisible();
  await page.getByRole('button', { name: 'إضافة إلى السبورة' }).first().click();

  await expect(page.locator('.board-canvas-wrap .simulation-frame')).toHaveCount(1);
  await expect(page.locator('.board-canvas-wrap .simulation-frame iframe')).toBeVisible();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
