import { expect, test, type Page } from '@playwright/test';
import { autoDoors } from './autoDoors';

/* iPhone in Safari and as an app on the home screen, upright and sideways. */

interface Debug {
  __metro: {
    state: { speed: number; junctionVisible: boolean; horns: number; train: string; shotFits: boolean };
    camera(m: string): void;
    warp(m: number): void;
    trainOnScreen(): { x: number; y: number }[];
  };
}
const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);

// These tests ride along; at a station someone has to tap the doors (see station.spec.ts).
test.beforeEach(async ({ page }) => {
  await page.addInitScript(autoDoors);
});
const BUTTONS = ['.stopgo', '.horn', '.cam', '.train-btn', '.junction:not([hidden])'];

/** Rectangles of every visible control, in CSS pixels. */
const rects = (page: Page) =>
  page.evaluate((sel) => {
    const out: { name: string; l: number; t: number; r: number; b: number }[] = [];
    for (const s of sel)
      for (const e of document.querySelectorAll(s)) {
        const r = e.getBoundingClientRect();
        if (r.width > 0) out.push({ name: s, l: r.left, t: r.top, r: r.right, b: r.bottom });
      }
    const w = document.querySelector('.worlds')!.getBoundingClientRect();
    out.push({ name: '.worlds', l: w.left, t: w.top, r: w.right, b: w.bottom });
    return out;
  }, BUTTONS);

/** Every button is big enough for a small finger, inside the safe area and clear of the others. */
async function checkLayout(page: Page, safe: { l: number; r: number; t: number; b: number }) {
  const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  const all = await rects(page);
  for (const a of all) {
    if (a.name !== '.worlds') expect(Math.min(a.r - a.l, a.b - a.t), a.name).toBeGreaterThanOrEqual(44);
    expect(a.l, a.name).toBeGreaterThanOrEqual(safe.l);
    expect(a.r, a.name).toBeLessThanOrEqual(w - safe.r);
    expect(a.t, a.name).toBeGreaterThanOrEqual(safe.t);
    expect(a.b, a.name).toBeLessThanOrEqual(h - safe.b);
  }
  // The pulsing junction buttons grow by 9 %, so they get a little extra room.
  for (const [i, a] of all.entries())
    for (const b of all.slice(i + 1)) {
      const overlap =
        Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0;
      expect(overlap, `${a.name} overlaps ${b.name}`).toBe(false);
    }
}

/** Nose, middle and tail of the train are on screen and not hidden under a button. */
async function checkTrainInView(page: Page) {
  const pts = await page.evaluate(() => (window as unknown as Debug).__metro.trainOnScreen());
  const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  const all = (await rects(page)).filter((r) => r.name !== '.junction:not([hidden])');
  for (const p of pts) {
    expect(Math.abs(p.x)).toBeLessThan(1);
    expect(Math.abs(p.y)).toBeLessThan(1);
    const x = ((p.x + 1) / 2) * w;
    const y = ((1 - p.y) / 2) * h;
    const under = all.find((r) => x > r.l && x < r.r && y > r.t && y < r.b);
    expect(under?.name ?? null).toBeNull();
  }
}

test('rides on an iPhone: every camera shows the whole train and buttons fit', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  await expect(page.locator('.hud')).toHaveText('');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  await checkLayout(page, { l: 0, r: 0, t: 0, b: 0 });
  for (const cam of ['side', 'cab', 'bird', 'chase']) {
    await page.locator(`[data-cam="${cam}"]`).tap();
    await page.waitForTimeout(1500);
    expect((await state(page)).shotFits, cam).toBe(true);
    if (cam !== 'cab') await checkTrainInView(page);
  }
  // The junction buttons show early, fit on screen and switch the track.
  for (let i = 0; i < 80 && !(await state(page)).junctionVisible; i++) {
    await page.evaluate(() => (window as unknown as Debug).__metro.warp(5));
    await page.waitForTimeout(40);
  }
  await expect(page.locator('.junction.left')).toBeVisible();
  await checkLayout(page, { l: 0, r: 0, t: 0, b: 0 });
  await page.locator('.junction:not(.sel)').first().tap({ force: true });
  await expect(page.locator('.junction.sel')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('as a home-screen app the buttons stay clear of the notch and the home bar', async ({ page }) => {
  const portrait = (page.viewportSize()?.width ?? 0) < (page.viewportSize()?.height ?? 0);
  // Full screen without Safari's bars, with the insets of an iPhone with a Dynamic Island.
  await page.setViewportSize(portrait ? { width: 393, height: 852 } : { width: 852, height: 393 });
  const safe = portrait ? { l: 0, r: 0, t: 59, b: 34 } : { l: 59, r: 59, t: 0, b: 21 };
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  // Desktop WebKit has no notch, so set the insets iOS would report (and let the game re-measure).
  await page.evaluate((s) => {
    const root = document.documentElement.style;
    for (const [k, v] of Object.entries(s)) root.setProperty(`--safe-${k}`, `${v}px`);
    window.dispatchEvent(new Event('resize'));
  }, safe);
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  await checkLayout(page, safe);
  for (const cam of ['side', 'bird', 'chase']) {
    await page.locator(`[data-cam="${cam}"]`).tap();
    await page.waitForTimeout(1500);
    await checkTrainInView(page);
  }
});

test('horn button sounds the train horn without piling up', async ({ page }) => {
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(1);
  const before = (await state(page)).horns;
  await page.locator('.horn').tap();
  await page.locator('.horn').tap();
  // The second tap came right after the first: still only one horn, not cut short.
  expect((await state(page)).horns).toBe(before + 1);
  // Once it has died away, the next tap sounds it again.
  await page.waitForTimeout(1500);
  await page.locator('.horn').tap();
  expect((await state(page)).horns).toBe(before + 2);
});
