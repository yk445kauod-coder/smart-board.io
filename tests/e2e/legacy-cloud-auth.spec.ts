import { expect, test, type Page } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');

async function enterBoard(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: /Enter Workspace/ }).click();
  if (await page.getByText('Quick setup').isVisible().catch(() => false)) {
    for (let step = 0; step < 5; step += 1) {
      await page.getByRole('button', { name: /^Next/ }).click();
    }
    await page.getByRole('button', { name: /Start Teaching/ }).click();
  }
}

test('the original board saves to Neon and opens again after reload', async ({ page }) => {
  test.setTimeout(120_000);
  await enterBoard(page);
  await page.getByRole('button', { name: 'Cloud boards' }).click();
  const signedOut = page.getByRole('dialog', { name: 'Cloud boards' });
  await signedOut.getByRole('button', { name: 'Sign in' }).click();

  await page.locator('input[type=email]').fill(email!);
  await page.locator('input[type=password]').fill(password!);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL((url) => url.pathname === '/');
  await expect(page.getByRole('button', { name: 'Cloud boards' })).toBeVisible();

  await page.getByRole('button', { name: 'Cloud boards' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cloud boards' });
  await expect(dialog.getByRole('button', { name: 'Save to cloud' })).toBeVisible({ timeout: 20_000 });

  const created = page.waitForResponse(
    (response) => response.request().method() === 'POST'
      && /\/api\/orgs\/[^/]+\/boards$/.test(new URL(response.url()).pathname)
      && response.status() === 201,
  );
  await dialog.getByRole('button', { name: 'Save to cloud' }).click();
  await expect(dialog.getByText('Board saved to Neon.')).toBeVisible({ timeout: 20_000 });
  await created;
  await dialog.getByRole('button', { name: 'Close' }).click();

  await page.reload();
  await enterBoard(page);
  await page.getByRole('button', { name: 'Cloud boards' }).click();
  const reopened = page.getByRole('dialog', { name: 'Cloud boards' });
  const newestBoard = reopened.locator('div.space-y-2 > button').last();
  await expect(newestBoard).toBeVisible({ timeout: 20_000 });
  await newestBoard.click();
  await expect(reopened).toBeHidden({ timeout: 20_000 });
});
