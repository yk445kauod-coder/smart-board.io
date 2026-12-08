import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=',
  'base64',
);

test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');

test('uploads, lists, downloads with immutable cache and deletes an org file', async ({ page }) => {
  test.setTimeout(120_000);
  let token = '';
  page.on('response', async (response) => {
    if (response.url().endsWith('/auth/token') && response.ok()) {
      const body = (await response.json().catch(() => ({}))) as { token?: string };
      if (body.token) token = body.token;
    }
  });

  await page.goto('/modern.html#/login');
  await page.locator('input[type=email]').fill(email!);
  await page.locator('input[type=password]').fill(password!);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/app/projects');
  await expect.poll(() => token, { timeout: 15_000 }).not.toBe('');

  const me = await page.request.get('/api/me', { headers: { authorization: `Bearer ${token}` } });
  expect(me.status()).toBe(200);
  const orgId = (await me.json()).orgs[0]?.id as string;
  expect(orgId).toBeTruthy();

  await page.goto('/modern.html#/app/files');
  await expect(page.getByRole('heading', { name: 'الملفات' })).toBeVisible();

  const uploadResponse = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().endsWith('/uploads'),
  );
  await page.getByTestId('file-input').setInputFiles({ name: 'tiny.png', mimeType: 'image/png', buffer: tinyPng });
  const uploaded = await uploadResponse;
  expect(uploaded.status()).toBe(201);
  const key = (await uploaded.json()).key as string;
  expect(key.startsWith(`${orgId}/`)).toBe(true);

  const row = page.locator(`[data-testid="file-row"][data-key="${key}"]`);
  await expect(row).toBeVisible();
  await expect(row).toContainText('68 B');

  const url = `/api/orgs/${orgId}/files?key=${encodeURIComponent(key)}`;
  const headers = { authorization: `Bearer ${token}` };
  const download = await page.request.get(url, { headers });
  expect(download.status()).toBe(200);
  expect(download.headers()['cache-control']).toBe('private, max-age=31536000, immutable');
  expect(download.headers()['content-type']).toBe('image/png');
  const etag = download.headers()['etag'];
  expect(etag).toBeTruthy();

  const conditional = await page.request.get(url, { headers: { ...headers, 'if-none-match': etag } });
  expect(conditional.status()).toBe(304);
  expect(conditional.headers()['cache-control']).toContain('immutable');

  const browserDownload = page.waitForEvent('download');
  await row.getByRole('button', { name: 'تنزيل' }).click();
  const file = await browserDownload;
  expect(file.suggestedFilename()).toMatch(/\.png$/);

  page.once('dialog', (dialog) => void dialog.accept());
  await row.getByRole('button', { name: 'حذف' }).click();
  await expect(row).toHaveCount(0);

  const gone = await page.request.get(url, { headers });
  expect(gone.status()).toBe(404);
});
