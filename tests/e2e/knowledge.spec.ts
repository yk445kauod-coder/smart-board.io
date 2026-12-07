import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');

test('an organisation uploads a text source and sees it in its knowledge base', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/modern.html#/login');
  await page.locator('input[type=email]').fill(email!);
  await page.locator('input[type=password]').fill(password!);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/app/projects');

  await page.getByRole('link', { name: 'قاعدة المعرفة' }).click();
  await page.waitForURL('**/app/knowledge');
  await expect(page.getByRole('heading', { name: 'قاعدة معرفة المؤسسة' })).toBeVisible();

  page.on('dialog', (dialog) => void dialog.accept());
  const title = `مصدر E2E ${Date.now()}`;
  const upload = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().endsWith('/knowledge'),
  );
  await page.getByTestId('knowledge-input').setInputFiles({
    name: `${title}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(`${title}\n\nالماء يتبخر ثم يتكاثف ثم يهطل. هذه فقرة اختبارية كافية لبناء مقطع معرفي.`),
  });
  const response = await upload;
  expect(response.status()).toBe(201);
  await expect(page.getByText(title)).toBeVisible();

  const row = page.locator('tr', { hasText: title });
  await row.getByRole('button', { name: 'حذف' }).click();
});
