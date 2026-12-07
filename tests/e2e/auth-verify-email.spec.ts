import { expect, test } from '@playwright/test';

test('verification email follows the email in the URL', async ({ page }) => {
  await page.goto('/verify?email=old%40school.edu');
  const email = page.getByLabel('البريد الإلكتروني');
  await expect(email).toHaveValue('old@school.edu');

  await page.evaluate(() => {
    history.pushState({}, '', '/verify?email=new%40school.edu');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(email).toHaveValue('new@school.edu');
});
