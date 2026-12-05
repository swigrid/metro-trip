import { expect, test, type Page } from '@playwright/test';
import { allPhrases } from '../src/audio/phrases';
import { GROUP_GAP_S } from '../src/audio/speech';

/** English words: recorded clips played through Web Audio, never the device's speech voice. */
interface Played {
  text: string;
  at: number;
}
interface Metro {
  state: { speed: number; said: string; held: boolean; horns: number; voiceClock: number };
  voicePlayed(): Played[];
  voiceUrls(): string[];
}
type W = { __metro: Metro };
const played = (page: Page) =>
  page.evaluate(() => (window as unknown as W).__metro.voicePlayed().map((p) => ({ ...p })));
const texts = async (page: Page) => (await played(page)).map((p) => p.text);
const speed = (page: Page) => page.evaluate(() => (window as unknown as W).__metro.state.speed);
const held = (page: Page) => page.evaluate(() => (window as unknown as W).__metro.state.held);
const horns = (page: Page) => page.evaluate(() => (window as unknown as W).__metro.state.horns);
/**
 * Wait until buttons whose word has already been played may speak again. The
 * pause runs on the game's clock, which a slow test machine drives slower than real time.
 */
const afterGroupGap = async (page: Page) => {
  const clock = () => page.evaluate(() => (window as unknown as W).__metro.state.voiceClock);
  const since = await clock();
  await expect.poll(clock, { timeout: 30_000 }).toBeGreaterThan(since + GROUP_GAP_S + 0.1);
};
/** Quick taps on a button, `gap` milliseconds apart (faster than a test can tap). */
const mash = (page: Page, selector: string, times: number, gap: number) =>
  page.evaluate(
    async ([sel, n, ms]) => {
      const b = document.querySelector(sel)!;
      for (let i = 0; i < n; i++) {
        b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, ms));
      }
    },
    [selector, times, gap] as const,
  );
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
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(4);

  // The horn speaks for itself: no word after it.
  await page.locator('.horn').tap();
  await page.waitForTimeout(2500);
  expect(await texts(page)).toEqual([]);

  await page.locator('[data-cam="side"]').tap();
  await expect.poll(() => texts(page), { timeout: 10_000 }).toEqual(['Side view']);

  // Three quick taps once the camera buttons may speak again: only the last camera is named.
  await afterGroupGap(page);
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

test('tapping stop and go like mad: one word, never cut off, the train does what the last tap said', async ({
  page,
}) => {
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(4);
  // A real tap unlocks the sound (the horn has no word).
  await page.locator('.horn').tap();
  const before = (await played(page)).length;

  // Ten quick taps on stop/go, and the horn mashed as well.
  const t0 = await now(page);
  const hornsBefore = await horns(page);
  await mash(page, '.stopgo', 10, 140);
  await mash(page, '.horn', 6, 60);
  // The horn is never cut short: the presses while it sounds are ignored.
  expect(await horns(page)).toBeLessThanOrEqual(hornsBefore + 1);
  await page.waitForTimeout(GROUP_GAP_S * 1000);
  const words = (await played(page)).slice(before);
  expect(words.length, JSON.stringify(words)).toBeGreaterThanOrEqual(1);
  expect(words.length, JSON.stringify(words)).toBeLessThanOrEqual(2);
  expect(words[0]!.at - t0).toBeLessThan(2000);
  // A second word only once the first one has had its time: never one cutting off the other.
  if (words[1]) expect(words[1].at - words[0]!.at).toBeGreaterThanOrEqual(GROUP_GAP_S * 1000 - 50);

  // Ten taps: the train rides on as the last tap said, and no more words follow.
  expect(await held(page)).toBe(false);
  await expect(page.locator('.stopgo')).toHaveClass(/\bstop\b/);
  await expect.poll(() => speed(page), { timeout: 10_000 }).toBeGreaterThan(4);
  expect((await played(page)).slice(before)).toHaveLength(words.length);

  // After the pause the stop button speaks again.
  await afterGroupGap(page);
  await page.locator('.stopgo').tap();
  await expect.poll(async () => (await texts(page)).slice(before + words.length)).toEqual(['Stop!']);
});

test('a save from the device-voice days does not keep the recorded voice quiet', async ({ page }) => {
  // 0.3.0/0.4.0: the parent switched off the device's speech voice (and set its speed and name).
  const old = {
    visited: ['meadow', 'sea'],
    trainId: 'red',
    settings: {
      playMinutes: 20,
      volume: 0.8,
      quality: 'auto',
      voice: false,
      voiceRate: 'slow',
      voiceName: 'Daniel',
    },
  };
  await page.addInitScript((save) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('metro-na-vylete:v1', JSON.stringify(save));
  }, old);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('metro-na-vylete:v1') ?? '{}'));
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(4);

  // The very first tap (sound still locked, as on iOS) already gets its word.
  await page.locator('[data-cam="side"]').tap();
  await expect.poll(() => texts(page), { timeout: 10_000 }).toEqual(['Side view']);
  expect(await saved()).toMatchObject({
    version: 2,
    trainId: 'red',
    visited: ['meadow', 'sea'],
    settings: { voice: true, playMinutes: 20 },
  });

  // The parent's new choice holds after a reload.
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('[data-act="voice"][data-v="on"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-act="voice"][data-v="off"]').click();
  await page.reload();
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(4);
  expect((await saved()).settings.voice).toBe(false);
  await page.locator('[data-cam="cab"]').tap();
  await page.waitForTimeout(1500);
  expect(await texts(page)).toEqual([]);
});

test('the parent can switch the words off; the sample plays in the menu', async ({ page }) => {
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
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
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(1);
  const urls = await page.evaluate(() => (window as unknown as W).__metro.voiceUrls());
  // One clip for every phrase the game can say.
  expect(urls.length).toBe(allPhrases().length);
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
