import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('a finger drag draws on the guest board', async ({ page }) => {
  await page.goto('/modern.html#/board');
  const canvas = page.locator('.konvajs-content canvas').first();
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'قلم', exact: true }).tap();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas has no box');

  const client = await page.context().newCDPSession(page);
  const point = (x: number, y: number) => [{ x: box.x + x, y: box.y + y, radiusX: 2, radiusY: 2, force: 0.7, id: 1 }];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(120, 180) });
  for (let step = 1; step <= 8; step += 1) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(120 + step * 18, 180 + step * 14) });
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  await expect.poll(async () => page.evaluate(() => {
    const raw = localStorage.getItem('smartboard:guest-doc');
    return raw ? (JSON.parse(raw) as { elements?: unknown[] }).elements?.length ?? 0 : 0;
  })).toBe(1);
});
