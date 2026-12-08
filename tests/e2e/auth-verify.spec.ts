import { expect, test } from '@playwright/test';

test('verification page renders the email and six code slots', async ({ page }) => {
  await page.goto('/modern.html#/verify?email=teacher%40example.com');
  await expect(page.getByRole('heading', { name: 'تحقق من بريدك' })).toBeVisible();
  await expect(page.getByText('teacher@example.com')).toBeVisible();
  await expect(page.getByRole('group', { name: 'رمز التحقق' })).toBeVisible();
  await expect(page.locator('#otp-code')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'تفعيل الحساب' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'إعادة إرسال الرمز' })).toBeDisabled();
  await expect(page.getByText(/0:\d{2}/)).toBeVisible();
});

test('code slots auto-advance and accept a pasted multi-digit value', async ({ page }) => {
  await page.goto('/modern.html#/verify?email=teacher%40example.com');
  const slots = page.getByRole('group', { name: 'رمز التحقق' }).getByRole('textbox');
  await expect(slots).toHaveCount(6);

  await slots.first().focus();
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.setData('text/plain', '12345');
    document.querySelector('#otp-code')?.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
    );
  });
  await expect(slots.nth(0)).toHaveValue('1');
  await expect(slots.nth(4)).toHaveValue('5');
  await expect(slots.nth(5)).toHaveValue('');
  await expect(page.getByText('5/6')).toBeVisible();
  await expect(page.getByRole('button', { name: 'تفعيل الحساب' })).toBeDisabled();
});

test('six digits submit automatically and surface a verification error', async ({ page }) => {
  let posted = false;
  await page.route('**/*', async (route) => {
    if (route.request().method() === 'POST') {
      posted = true;
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'invalid otp' }),
      });
      return;
    }
    await route.continue();
  });
  await page.goto('/modern.html#/verify?email=teacher%40example.com');
  const first = page.locator('#otp-code');
  await first.focus();
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.setData('text/plain', '123456');
    document.querySelector('#otp-code')?.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
    );
  });
  await expect.poll(() => posted).toBe(true);
  await expect(page.getByRole('alert')).toBeVisible();
});

test('unverified login lands on the verification page', async ({ page }) => {
  const user = { id: 'user-unverified', email: 'teacher@example.com', name: 'Teacher', emailVerified: false };
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = request.url();
    if (url.endsWith('/api/config')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ verificationRequired: true }) });
      return;
    }
    if (request.method() === 'POST' && url.includes('/sign-in/email')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) });
      return;
    }
    if (url.includes('/get-session')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user, session: { id: 'session-1' } }) });
      return;
    }
    if (url.endsWith('/token')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: '' }) });
      return;
    }
    if (url.includes('/sign-out')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      return;
    }
    await route.continue();
  });

  await page.goto('/modern.html#/login');
  await page.getByLabel('الإيميل').fill(user.email);
  await page.getByLabel('كلمة المرور').fill('correct horse battery staple');
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(page).toHaveURL(/\/verify\?email=teacher%40example.com$/);
  await expect(page.getByRole('heading', { name: 'تحقق من بريدك' })).toBeVisible();
});

test('clipboard button extracts a six-digit code', async ({ page, context }) => {
  await page.goto('/modern.html#/verify?email=teacher%40example.com');
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4173' });
  await page.evaluate(() => navigator.clipboard.writeText('رمزك 123 456'));
  await page.getByRole('button', { name: 'لصق من الحافظة' }).click();
  const slots = page.getByRole('group', { name: 'رمز التحقق' }).getByRole('textbox');
  await expect(slots.nth(0)).toHaveValue('1');
  await expect(slots.nth(5)).toHaveValue('6');
  await expect(page.getByText(/لصقنا الرمز من الحافظة/)).toBeVisible();
});

test('email can be corrected before verifying', async ({ page }) => {
  await page.goto('/modern.html#/verify?email=teacher%40example.com');
  await page.getByRole('button', { name: 'تغيير' }).click();
  await expect(page.getByLabel('البريد الإلكتروني')).toHaveValue('teacher@example.com');
});

test('direct verification without an email focuses the email field', async ({ page }) => {
  await page.goto('/modern.html#/verify');
  await expect(page.getByLabel('البريد الإلكتروني')).toBeVisible();
  await expect(page.getByLabel('البريد الإلكتروني')).toBeFocused();
  await expect(page.getByRole('button', { name: 'إعادة إرسال الرمز' })).toBeEnabled();
});
