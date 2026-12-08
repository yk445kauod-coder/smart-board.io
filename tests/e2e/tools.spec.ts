import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

test.skip(!email || !password, 'set E2E_EMAIL and E2E_PASSWORD to run authenticated E2E');

async function login(page: import('@playwright/test').Page) {
  await page.goto('/modern.html#/login');
  await page.locator('input[type=email]').fill(email!);
  await page.locator('input[type=password]').fill(password!);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/app/projects');
}

test('Atlas and Science Lab open inside the authenticated shell', async ({ page }) => {
  await login(page);

  await page.goto('/modern.html#/app/atlas?region=egypt&pins=31.2,30.0,القاهرة');
  await expect(page.getByTestId('atlas')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Atlas' })).toBeVisible();
  await expect(page.getByText('القاهرة')).toBeVisible();

  await page.goto('/modern.html#/app/science?element=8');
  await expect(page.getByTestId('science-lab')).toBeVisible();
  await expect(page.getByTestId('element-card')).toContainText('أكسجين');
  await expect(page.getByRole('button', { name: /هيدروجين/ })).toBeVisible();
  const he = page.locator('[data-element="He"]');
  await expect(he).toBeVisible();
  expect(await he.evaluate((node) => getComputedStyle(node).gridColumnStart)).toBe('18');
  expect(await page.locator('[data-element="O"]').evaluate((node) => getComputedStyle(node).gridColumnStart)).toBe('16');
});

test('a regular member cannot open the platform console', async ({ page }) => {
  await login(page);
  await page.goto('/modern.html#/app/admin');
  await expect(page.getByText('هذه الصفحة لمالك المنصة فقط.')).toBeVisible();
});
