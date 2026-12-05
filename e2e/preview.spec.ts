import { expect, test, type Page } from '@playwright/test';

/*
 * The preview next to the real game in one browser, as on the child's tablet
 * (run with `npm run test:preview`, see playwright.preview.config.ts): the
 * preview starts its own game, its progress and its "start over" never touch
 * the real game's, and each has its own service worker and cache.
 */

interface State {
  stickers: string[];
}
interface Debug {
  __metro: { state: State; addStickers(ids: string[]): void };
}

const MAIN_KEY = 'metro-na-vylete:v1';
const PREVIEW_KEY = 'metro-na-vylete-preview:v1';

const ready = (page: Page) =>
  page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const addStickers = (page: Page, ids: string[]) =>
  page.evaluate((i) => (window as unknown as Debug).__metro.addStickers(i), ids);
const saved = (page: Page, key: string) =>
  page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as { stickers: string[]; trains: string[] }) : null;
  }, key);
/**
 * Wait until the page has loaded what it was loading (the word clips come after the first
 * touch): leaving a page in the middle aborts them, and WebKit reports those as errors.
 */
const settle = (page: Page) =>
  page.evaluate(async () => {
    let seen = -1;
    for (let i = 0; i < 60; i++) {
      const n = performance.getEntriesByType('resource').length;
      if (n === seen) return;
      seen = n;
      await new Promise((r) => setTimeout(r, 700));
    }
  });
/** The page's own service worker once it runs and has taken the page over. */
const worker = (page: Page) =>
  page.evaluate(async () => {
    const sw = navigator.serviceWorker;
    const reg = await sw.ready;
    const own = () => !!reg.active && sw.controller?.scriptURL === reg.active.scriptURL;
    if (!own())
      await new Promise<void>((resolve) => {
        const on = () => {
          if (!own()) return;
          sw.removeEventListener('controllerchange', on);
          resolve();
        };
        sw.addEventListener('controllerchange', on);
      });
    return { scope: reg.scope, script: sw.controller!.scriptURL };
  });

test('the preview keeps its own progress, service worker and cache apart from the real game', async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const main = new URL('./', baseURL).href;
  const preview = new URL('./preview/', baseURL).href;

  // The real game: some progress, its service worker over the whole folder.
  await page.goto('./?e2e&mode=trip&seed=7');
  await ready(page);
  await expect(page.locator('.preview-badge')).toHaveCount(0);
  expect(await page.title()).toBe('Metro na výlete');
  await addStickers(page, ['cow', 'sheep', 'snowman']);
  expect((await worker(page)).scope).toBe(main);
  const before = (await saved(page, MAIN_KEY))!;
  expect(before.stickers).toEqual(['cow', 'sheep', 'snowman']);

  await settle(page);

  // The preview in the same browser (the real game's worker lets its page through). The first
  // time, the preview's own worker takes the page over from the real game's and loads it anew.
  let loads = 0;
  page.on('load', () => loads++);
  await page.goto('./preview/?e2e&mode=trip&seed=7');
  await expect.poll(() => loads, { timeout: 30_000 }).toBe(2);
  await ready(page);
  expect(await worker(page)).toEqual({ scope: preview, script: `${preview}sw.js` });
  // A game of its own, with the mark in the corner.
  await expect(page.locator('.preview-badge')).toBeVisible();
  expect(await page.title()).toBe('Metro na výlete – náhľad');
  expect((await state(page)).stickers).toEqual([]);
  await addStickers(page, ['crab']);
  expect((await saved(page, PREVIEW_KEY))!.stickers).toEqual(['crab']);
  await settle(page);
  await page.reload();
  await ready(page);
  expect((await worker(page)).script).toBe(`${preview}sw.js`);
  expect((await state(page)).stickers).toEqual(['crab']);

  // Starting over in the preview's parent menu leaves the real game's progress alone.
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 6000 });
  const clear = page.locator('.parent [data-act="clear"]');
  await clear.click();
  await page.locator('.parent [data-act="clear"]').click();
  await expect.poll(async () => (await state(page)).stickers).toEqual([]);
  await page.locator('.parent [data-act="close"]').click();
  expect((await saved(page, PREVIEW_KEY))!.stickers).toEqual([]);
  expect(await saved(page, MAIN_KEY)).toEqual(before);

  // Two workers, two caches; neither has the other's files.
  const scopes = await page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistrations()).map((r) => r.scope).sort(),
  );
  expect(scopes).toEqual([main, preview]);
  const caches = await page.evaluate(async () => {
    const out: Record<string, string[]> = {};
    for (const name of await self.caches.keys())
      out[name] = (await (await self.caches.open(name)).keys()).map((r) => r.url);
    return out;
  });
  const mainCaches = Object.keys(caches).filter((n) => n.includes(main) && !n.includes(preview));
  const previewCaches = Object.keys(caches).filter((n) => n.includes(preview));
  expect(mainCaches.length).toBeGreaterThan(0);
  expect(previewCaches.length).toBeGreaterThan(0);
  for (const n of previewCaches) expect(n.startsWith('metro-na-vylete-preview')).toBe(true);
  for (const n of mainCaches) {
    expect(caches[n]!.length).toBeGreaterThan(50);
    expect(caches[n]!.some((u) => u.startsWith(preview))).toBe(false);
  }
  for (const n of previewCaches) expect(caches[n]!.every((u) => u.startsWith(preview))).toBe(true);

  // Back in the real game: everything as it was, served by its own worker.
  await settle(page);
  await page.goto('./?e2e&mode=trip&seed=7');
  await ready(page);
  await expect(page.locator('.preview-badge')).toHaveCount(0);
  expect((await worker(page)).script).toBe(`${main}sw.js`);
  expect([...(await state(page)).stickers].sort()).toEqual(['cow', 'sheep', 'snowman']);
  expect((await saved(page, MAIN_KEY))!.stickers).toEqual(before.stickers);
  expect(errors).toEqual([]);
});
