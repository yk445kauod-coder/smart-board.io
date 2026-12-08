import { expect, test } from '@playwright/test';

test('verification email follows the email in the URL', async ({ page }) => {
  await page.goto('/modern.html#/verify?email=old%40school.edu');
  await expect(page.getByText('old@school.edu')).toBeVisible();

  await page.evaluate(() => {
    history.pushState({}, '', '/modern.html#/verify?email=new%40school.edu');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByText('new@school.edu')).toBeVisible();
});

test('a code in the verification link is filled and removed from the URL', async ({ page }) => {
  await page.route('**/*', (route) => route.request().method() === 'POST'
    ? route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'invalid otp' }) })
    : route.continue());
  await page.goto('/modern.html#/verify?email=teacher%40example.com&otp=123456');
  await expect(page.locator('#otp-code')).toHaveValue('1');
  await expect(page.getByRole('group', { name: 'رمز التحقق' }).getByRole('textbox').nth(5)).toHaveValue('6');
  await expect(page).toHaveURL(/\/verify\?email=teacher%40example.com$/);
});
