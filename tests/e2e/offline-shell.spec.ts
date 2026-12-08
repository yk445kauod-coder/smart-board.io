import { expect, test } from '@playwright/test';

const GUEST_DOC_KEY = 'smartboard:guest-doc';

async function guestElements(page: import('@playwright/test').Page): Promise<number> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) return 0;
    return (JSON.parse(raw) as { elements?: unknown[] }).elements?.length ?? 0;
  }, GUEST_DOC_KEY);
}

async function waitForServiceWorker(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) throw new Error('service workers unavailable');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
      });
    }
  });
}

test('the installed shell reloads offline with the guest drawing intact', async ({ page }) => {
  await page.goto('/modern.html#/board');
  const canvas = page.locator('.konvajs-content canvas').first();
  await expect(canvas).toBeVisible();
  await waitForServiceWorker(page);

  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas has no box');
  await page.getByRole('button', { name: 'قلم', exact: true }).click();
  await page.mouse.move(box.x + 180, box.y + 180);
  await page.mouse.down();
  await page.mouse.move(box.x + 300, box.y + 260, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => guestElements(page)).toBe(1);

  await page.context().setOffline(true);
  await page.reload();
  await expect(canvas).toBeVisible();
  expect(await guestElements(page)).toBe(1);
  await page.context().setOffline(false);
});
