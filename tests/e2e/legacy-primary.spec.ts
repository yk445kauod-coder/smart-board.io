import { expect, test } from '@playwright/test';

test('the account shell is the primary entry point', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('بسبورة');
  await expect(page.getByRole('link', { name: /جرّب الاستوديو/ })).toBeVisible();
});

test('the original studio opens inside the account shell', async ({ page }) => {
  await page.goto('/#/studio');
  const frame = page.frameLocator('iframe[title="TAB Studio — سبورة الوكيل"]');
  await expect(frame.getByRole('button', { name: /السحابة|Cloud/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /الرئيسية/ })).toBeVisible();
});

test('the standalone original engine remains reachable', async ({ page }) => {
  await page.goto('/legacy.html');
  await expect(page.getByRole('button', { name: /ابدأ|Enter Workspace/ })).toBeVisible();
});

test('the studio fits a phone without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/studio');
  const frame = page.frameLocator('iframe[title="TAB Studio — سبورة الوكيل"]');
  await expect(frame.getByRole('button', { name: /السحابة|Cloud/ })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
