import { expect, test, type Page } from '@playwright/test';

/** English words: recorded clips played through Web Audio, never the device's speech voice. */
interface Played {
  text: string;
  at: number;
}
interface Metro {
  state: { speed: number; said: string };
  voicePlayed(): Played[];
  voiceUrls(): string[];
}
type W = { __metro: Metro };
const played = (page: Page) =>
  page.evaluate(() => (window as unknown as W).__metro.voicePlayed().map((p) => ({ ...p })));
const texts = async (page: Page) => (await played(page)).map((p) => p.text);
const speed = (page: Page) => page.evaluate(() => (window as unknown as W).__metro.state.speed);
const now = (page: Page) => page.evaluate(() => performance.now());

test.beforeEach(async ({ page }) => {
  // Count any use of the device's speech voice: there must be none.
  await page.addInitScript(() => {
    const w = window as unknown as { __speechCalls: number; speechSynthesis?: { speak: unknown } };
    w.__speechCalls = 0;
    if (w.speechSynthesis)
      Object.defineProperty(w.speechSynthesis, 'speak', {
        value: () => w.__speechCalls++,
        configurable: true,
      });
  });
});

test('says in English what the child picked, after the sound and without piling up', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?e2e&nosw&seed=3');
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(4);

  // Horn first, then "Toot toot!".
  const t0 = await now(page);
  await page.locator('.horn').tap();
  await expect.poll(() => texts(page), { timeout: 10_000 }).toContain('Toot toot!');
  const toot = (await played(page)).find((p) => p.text === 'Toot toot!')!;
  expect(toot.at - t0).toBeGreaterThan(700);

  await page.locator('[data-cam="side"]').tap();
  await expect.poll(() => texts(page)).toContain('Side view');

  // Three quick taps: only the last camera is named.
  await page.waitForTimeout(1500);
  const before = (await played(page)).length;
  await page.evaluate(() => {
    for (const m of ['cab', 'bird', 'chase'])
      document
        .querySelector(`[data-cam="${m}"]`)!
        .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
  });
  await expect.poll(async () => (await texts(page)).slice(before)).toEqual(['Behind the train']);
  await page.waitForTimeout(800);
  expect((await texts(page)).slice(before)).toEqual(['Behind the train']);

  // A new train: its whistle, then its name.
  await page.locator('.train-btn').tap();
  const t1 = await now(page);
  await page.locator('.pick[data-train="steam-black"]').tap();
  await expect.poll(() => texts(page)).toContain('Black steam train');
  const name = (await played(page)).find((p) => p.text === 'Black steam train')!;
  expect(name.at - t1).toBeGreaterThan(900);

  await page.locator('.stopgo').tap();
  await expect.poll(() => texts(page)).toContain('Stop!');
  await expect.poll(() => texts(page), { timeout: 15_000 }).toContain("Let's go!");

  expect(await page.evaluate(() => (window as unknown as { __speechCalls: number }).__speechCalls)).toBe(0);
  expect(errors).toEqual([]);
});

test('the parent can switch the words off; the sample plays in the menu', async ({ page }) => {
  await page.goto('./?e2e&nosw&seed=3');
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(4);
  await page.locator('[data-cam="side"]').tap();
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('[data-act="voice"][data-v="on"]')).toHaveAttribute('aria-pressed', 'true');
  // No speed or device voice settings any more.
  await expect(page.locator('[data-act="voiceRate"]')).toHaveCount(0);

  await page.locator('[data-act="voiceTest"]').click();
  await expect.poll(() => texts(page)).toContain('Green train');

  await page.locator('[data-act="voice"][data-v="off"]').click();
  await expect(page.locator('[data-act="voiceTest"]')).toBeDisabled();
  await page.locator('[data-act="close"]').click();
  const count = (await played(page)).length;
  await page.locator('[data-cam="cab"]').tap();
  await page.locator('.horn').tap();
  await page.waitForTimeout(2000);
  expect((await played(page)).length).toBe(count);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('metro-na-vylete:v1') ?? '{}'));
  expect(saved.settings.voice).toBe(false);
});

test('every clip decodes in WebKit and is precached for offline play', async ({ page, request }) => {
  await page.goto('./?e2e&nosw&seed=3');
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(1);
  const urls = await page.evaluate(() => (window as unknown as W).__metro.voiceUrls());
  expect(urls.length).toBeGreaterThanOrEqual(60);
  const decoded = await page.evaluate(async (list) => {
    const out: { url: string; seconds: number }[] = [];
    const ctx = new OfflineAudioContext(1, 1, 24000);
    for (const url of list) {
      const data = await (await fetch(url)).arrayBuffer();
      const buf = await ctx.decodeAudioData(data);
      out.push({ url, seconds: buf.duration });
    }
    return out;
  }, urls);
  for (const d of decoded) {
    expect(d.seconds, d.url).toBeGreaterThan(0.3);
    expect(d.seconds, d.url).toBeLessThan(2.5);
  }
  const sw = await (await request.get('./sw.js')).text();
  for (const url of urls) expect(sw, url).toContain(url.replace(/^.*\/assets\//, 'assets/'));
});
