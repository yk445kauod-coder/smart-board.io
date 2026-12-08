import { expect, test } from '@playwright/test';

test('the original engine is the primary entry point', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Enter Workspace/ })).toBeVisible();
  await page.getByRole('button', { name: /Enter Workspace/ }).click();
  await expect(page.getByText('Quick setup')).toBeVisible();
});

test('the archived modern app remains reachable for accounts and admin', async ({ page }) => {
  await page.goto('/modern.html#/login');
  await expect(page.getByRole('heading', { name: /تسجيل الدخول|دخول/ }).first()).toBeVisible();
});
