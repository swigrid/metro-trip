/*
 * The App Store edition (STORE=1): the whole game from its own files, with
 * no service worker, no web update and not a single request anywhere else.
 */
import { expect, test } from '@playwright/test';

test('the app edition needs nothing from the web and installs no service worker', async ({
  page,
  baseURL,
}) => {
  const foreign: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) && !r.url().startsWith('data:') && !r.url().startsWith('blob:'))
      foreign.push(r.url());
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?e2e&mode=trip&seed=5');
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('.hud')).toHaveText('');
  await page.waitForTimeout(8000);
  const workers = await page.evaluate(async () =>
    'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0,
  );
  expect(workers).toBe(0);
  expect(await page.evaluate(() => !!document.querySelector('link[rel="manifest"]'))).toBe(false);
  expect(foreign).toEqual([]);
  expect(errors).toEqual([]);
});
