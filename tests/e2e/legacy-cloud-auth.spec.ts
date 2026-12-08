import { expect, test, type Page } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');

async function signIn(page: Page): Promise<void> {
  await page.goto('/#/login');
  await page.locator('input[type=email]').fill(email!);
  await page.locator('input[type=password]').fill(password!);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL((url) => url.hash.startsWith('#/app'), { timeout: 30_000 });
}

test('the original board saves to Neon and opens again after reload', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await page.goto('/legacy.html?studio=1');
  await page.getByRole('button', { name: /السحابة|Cloud/ }).click();
  const dialog = page.getByRole('dialog', { name: /سبورات السحابة|Cloud boards/ });
  await expect(dialog.getByRole('button', { name: /حفظ في السحابة|Save to cloud/ })).toBeVisible({ timeout: 20_000 });

  const created = page.waitForResponse(
    (response) => response.request().method() === 'POST'
      && /\/api\/orgs\/[^/]+\/boards$/.test(new URL(response.url()).pathname)
      && response.status() === 201,
  );
  await dialog.getByRole('button', { name: /حفظ في السحابة|Save to cloud/ }).click();
  await expect(dialog.getByText(/تم حفظ السبورة في Neon|Board saved to Neon/)).toBeVisible({ timeout: 20_000 });
  await created;
  await dialog.getByRole('button', { name: /إغلاق|Close/ }).click();

  await page.reload();
  await page.getByRole('button', { name: /السحابة|Cloud/ }).click();
  const reopened = page.getByRole('dialog', { name: /سبورات السحابة|Cloud boards/ });
  const newestBoard = reopened.locator('div.space-y-2 > button').last();
  await expect(newestBoard).toBeVisible({ timeout: 20_000 });
  await newestBoard.click();
  await expect(reopened).toBeHidden({ timeout: 20_000 });
});
