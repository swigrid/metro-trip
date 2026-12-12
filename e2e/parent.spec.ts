/*
 * The parent menu in the device's language, the parental gate before the
 * microphone, the keyboard as a controller, and a save from the live game
 * (0.17.1) read as it was. Runs against the web build and the App Store
 * build (playwright.store.config.ts).
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { numberWords, type Lang } from '../src/ui/i18n';

interface MetroState {
  albumOpen: boolean;
  s: number;
}
const state = (page: Page) =>
  page.evaluate(() => (window as unknown as { __metro: { state: MetroState } }).__metro.state);

const LIVE_SAVE = readFileSync(new URL('./fixtures/live-save-0.17.1.json', import.meta.url), 'utf8');

// The same microphone everywhere (WebKit on Linux has no MediaRecorder): the recording buttons are on,
// and the microphone itself says no, so the gate is what is tested.
const fakeMic = (target: { addInitScript: Page['addInitScript'] }) =>
  target.addInitScript(() => {
    const w = window as unknown as { MediaRecorder?: unknown };
    if (typeof w.MediaRecorder === 'undefined')
      w.MediaRecorder = class {
        static isTypeSupported() {
          return false;
        }
      };
    if (!navigator.mediaDevices)
      Object.defineProperty(navigator, 'mediaDevices', { value: {}, configurable: true });
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: () => Promise.reject(new Error('no microphone in the tests')),
      configurable: true,
    });
  });

test.beforeEach(async ({ page }) => {
  await fakeMic(page);
});

async function openParent(page: Page): Promise<void> {
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 6000 });
}

/** Solve the grown-up's task as a parent would: read the number in words and tap its digits. */
async function solveGate(page: Page, lang: Lang): Promise<void> {
  const ask = (await page.locator('.gate-ask').textContent()) ?? '';
  let n = 0;
  for (let i = 99; i >= 21; i--) if (ask.includes(numberWords(i, lang))) n = n || i;
  expect(n).toBeGreaterThan(20);
  for (const d of String(n)) await page.locator(`[data-act="gateKey"][data-v="${d}"]`).click();
}

test.describe('in English (any other language)', () => {
  test.use({ locale: 'en-GB' });

  test('the parent menu speaks English and asks a grown-up before the microphone', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?e2e&mode=trip&nosw&seed=3');
    await openParent(page);
    await expect(page.locator('.parent-card h2')).toHaveText('For parents');
    await expect(page.locator('.parent-card')).toContainText('Station announcements');
    await expect(page.locator('.parent-card')).toContainText('Privacy and licences');
    // The licences unfold.
    await page.locator('[data-act="licenses"]').click();
    await expect(page.locator('.licenses')).toContainText('three.js');

    // Recording first needs the grown-up's task; a wrong answer keeps the gate shut.
    await page.locator('[data-act="rec"]').first().click();
    await expect(page.locator('.parent-card.gate')).toBeVisible();
    await expect(page.locator('.gate-ask')).toContainText('Tap the number');
    await page.locator('[data-act="gateKey"][data-v="1"]').click();
    await page.locator('[data-act="gateKey"][data-v="1"]').click();
    await expect(page.locator('.gate-wrong')).toBeVisible();
    await expect(page.locator('.parent-card.gate')).toBeVisible();
    // Cancel leads back to the menu without recording.
    await page.locator('.gate [data-act="gateCancel"]').last().click();
    await expect(page.locator('.parent-card.gate')).toHaveCount(0);
    await expect(page.locator('.parent-card h2')).toHaveText('For parents');

    // The right number opens it, and it stays open until the menu closes.
    await page.locator('[data-act="rec"]').first().click();
    await solveGate(page, 'en');
    await expect(page.locator('.parent-card.gate')).toHaveCount(0);
    await expect(page.locator('.parent-card h2')).toHaveText('For parents');
    await page.locator('[data-act="rec"]').first().click();
    await expect(page.locator('.parent-card.gate')).toHaveCount(0);
    await page.locator('[data-act="close"]').click();
    await expect(page.locator('.parent')).toBeHidden();
    // Closed and opened again: the task comes back.
    await openParent(page);
    await page.locator('[data-act="rec"]').first().click();
    await expect(page.locator('.parent-card.gate')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('a keyboard plays like a controller, without drawn buttons', async ({ page }) => {
    await page.goto('./?e2e&mode=trip&nosw&seed=3');
    await expect(page.locator('canvas')).toBeVisible();
    await expect.poll(async () => (await state(page)).s, { timeout: 30_000 }).toBeGreaterThan(5);
    await page.keyboard.press('a');
    await expect.poll(async () => (await state(page)).albumOpen).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).albumOpen).toBe(false);
    // No controller glyphs for a keyboard.
    await expect(page.locator('.has-pad')).toHaveCount(0);
  });
});

test.describe('in Slovak and Czech', () => {
  test('a Slovak device gets the Slovak menu', async ({ browser }) => {
    const ctx = await browser.newContext({ locale: 'sk-SK' });
    await fakeMic(ctx);
    const page = await ctx.newPage();
    await page.goto('./?e2e&mode=trip&nosw&seed=3');
    await openParent(page);
    await expect(page.locator('.parent-card h2')).toHaveText('Pre rodiča');
    await page.locator('[data-act="rec"]').first().click();
    await expect(page.locator('.gate-ask')).toContainText('Ťukni na číslo');
    await solveGate(page, 'sk');
    await expect(page.locator('.parent-card.gate')).toHaveCount(0);
    await ctx.close();
  });

  test('a Czech device gets the Czech menu', async ({ browser }) => {
    const ctx = await browser.newContext({ locale: 'cs-CZ' });
    const page = await ctx.newPage();
    await page.goto('./?e2e&mode=trip&nosw&seed=3');
    await openParent(page);
    await expect(page.locator('.parent-card h2')).toHaveText('Pro rodiče');
    await ctx.close();
  });
});

test('a save from the live game (0.17.1) comes back as it was', async ({ page }) => {
  await page.addInitScript((save) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('metro-na-vylete:v1', save);
      sessionStorage.setItem('seeded', '1');
    }
  }, LIVE_SAVE);
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect(page.locator('canvas')).toBeVisible();
  const live = JSON.parse(LIVE_SAVE);
  const saved = async () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('metro-na-vylete:v1') ?? '{}'));
  await expect.poll(async () => (await saved()).stickers?.length).toBe(live.stickers.length);
  const now = await saved();
  expect(now.stickers).toEqual(live.stickers);
  expect(now.trains).toEqual(live.trains);
  expect(now.worldStations).toEqual(live.worldStations);
  // The parent's settings stay; a switch newer than 0.17.1 is added at its default.
  expect(now.settings).toMatchObject({
    ...live.settings,
    features: expect.objectContaining(live.settings.features),
  });
  // The parent menu counts it too.
  await openParent(page);
  await expect(page.locator('.parent-card')).toContainText(`${live.stickers.length} of`);
});
