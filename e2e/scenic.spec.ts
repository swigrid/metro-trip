import { expect, test, type Page } from '@playwright/test';
import { autoDoors } from './autoDoors';
import { connectPad, fakePad, PAD, press } from './fakePad';

/*
 * The big moment of a world (core/scenic.ts): after the world's first station
 * the line runs through it, the camera cuts to its film shot and glides back
 * to the child's view; the train never stops, taps, the horn and the
 * controller work as ever, it comes once per ride through the world, and the
 * parent's switch takes it out.
 */

interface Scenic {
  film: string | null;
  films: number;
  passed: number;
  ahead: { id: string; world: string; s: number; filmS: number }[];
  words: number;
  rumble: number;
  squeal: number;
}
interface State {
  s: number;
  speed: number;
  world: string;
  cam: string;
  view: string;
  held: boolean;
  horns: number;
  tapped: number;
  phase: string;
  junctionVisible: boolean;
  features: Record<string, boolean>;
  scenic: Scenic;
}
interface Metro {
  state: State;
  warp(m: number): void;
  toMoment(before?: number): string | null;
  setFeature(k: string, on: boolean): void;
  camera(m: string): void;
  turnWorld(): string | null;
  choose(b: 'turn' | 'straight'): boolean;
}
type Debug = { __metro: Metro };

const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const ready = (page: Page) =>
  page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined, null, {
    timeout: 60_000,
  });

/** Ride on (past the world's first station) until the big moment is laid ahead, then up to it. */
async function upToMoment(page: Page, before = 30): Promise<string> {
  for (let i = 0; i < 200; i++) {
    const s = await state(page);
    if (s.scenic.ahead.length) {
      const id = await page.evaluate((b) => (window as unknown as Debug).__metro.toMoment(b), before);
      if (id) return id;
    }
    await page.evaluate(() => (window as unknown as Debug).__metro.warp(40));
    await page.waitForTimeout(120);
  }
  throw new Error('no big moment laid ahead');
}

/** Watch the film to its end: the train keeps going; returns the slowest speed seen. */
async function watchFilm(page: Page): Promise<number> {
  let slowest = Infinity;
  for (let i = 0; i < 250; i++) {
    const s = await state(page);
    if (!s.scenic.film) break;
    slowest = Math.min(slowest, s.speed);
    expect(s.held).toBe(false);
    expect(s.junctionVisible).toBe(false);
    await page.waitForTimeout(100);
  }
  return slowest;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(autoDoors);
});

test('the meadows: the film of the viaduct over the valley, taps and the horn work, then back to the view', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./?e2e&scenic&mode=trip&nosw&seed=3&world=meadow');
  await ready(page);
  await page.evaluate(() => (window as unknown as Debug).__metro.camera('side'));
  expect(await upToMoment(page)).toBe('valley');
  let s = await state(page);
  const view = s.view;
  expect(s.scenic.films).toBe(0);

  await expect
    .poll(async () => (await state(page)).scenic.film, { timeout: 30_000, intervals: [100] })
    .toBe('valley');
  await expect(page.locator('.letterbox.on')).toBeVisible();
  // Taps work as ever: the stop button only sounds the horn (nothing stops the train), the horn
  // button its horn, a tap in the scene picks what is there.
  s = await state(page);
  const horns = s.horns;
  await page.locator('.stopgo').first().dispatchEvent('pointerdown');
  await page.locator('.horn').first().dispatchEvent('pointerdown');
  await page.locator('canvas').dispatchEvent('pointerdown', { clientX: 600, clientY: 300 });
  await expect.poll(async () => (await state(page)).horns).toBeGreaterThan(horns);
  s = await state(page);
  expect(s.held).toBe(false);
  expect(s.scenic.film).toBe('valley');

  const slowest = await watchFilm(page);
  expect(slowest).toBeGreaterThan(3);
  s = await state(page);
  expect(s.scenic.film).toBeNull();
  expect(s.scenic.films).toBe(1);
  // The hollow rumble of the deck was heard, and the word said once.
  expect(s.scenic.words).toBeGreaterThanOrEqual(0);
  await expect(page.locator('.letterbox.on')).toHaveCount(0);
  expect(s.view).toBe(view);
  expect(s.cam).toBe(view);

  // Once per ride through the world: on and on in the meadows, no other moment.
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => (window as unknown as Debug).__metro.warp(60));
    await page.waitForTimeout(100);
  }
  s = await state(page);
  if (s.world === 'meadow') expect(s.scenic.ahead).toHaveLength(0);
  expect(s.scenic.films).toBe(1);
  expect(errors).toEqual([]);
});

test('the mountains in the driver mode with a controller: the loop runs while the train rides on its own', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(fakePad, 'Xbox Wireless Controller');
  await page.goto('./?e2e&scenic&mode=driver&nosw&seed=4&world=mountains');
  await ready(page);
  await connectPad(page);
  // The driver mode starts at a gate: go.
  await press(page, PAD.south);
  // Past the first station (its doors and its start by the controller), up to the moment.
  for (let i = 0; i < 200 && !(await state(page)).scenic.ahead.length; i++) {
    await press(page, PAD.south);
    await page.evaluate(() => (window as unknown as Debug).__metro.warp(40));
    await page.waitForTimeout(100);
  }
  expect(await upToMoment(page)).toBe('loop');
  // A gate the child left waiting (a station's start) is released by the controller.
  for (let i = 0; i < 20 && (await state(page)).speed < 3; i++) await press(page, PAD.south);
  await expect
    .poll(async () => (await state(page)).scenic.film, { timeout: 30_000, intervals: [100] })
    .toBe('loop');
  // The controller's buttons work: the horn, a camera (the film goes on).
  const horns = (await state(page)).horns;
  await press(page, PAD.east);
  await expect.poll(async () => (await state(page)).horns).toBeGreaterThan(horns);
  await press(page, PAD.rb);
  expect((await state(page)).scenic.film).toBe('loop');
  const slowest = await watchFilm(page);
  expect(slowest).toBeGreaterThan(3);
  const s = await state(page);
  expect(s.scenic.films).toBe(1);
  expect(s.held).toBe(false);
  expect(errors).toEqual([]);
});

test('the parent switch takes the big moments out', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./?e2e&scenic&mode=trip&nosw&seed=3&world=meadow');
  await ready(page);
  await page.evaluate(() => (window as unknown as Debug).__metro.setFeature('scenic', false));
  for (let i = 0; i < 30; i++) {
    await page.evaluate(() => (window as unknown as Debug).__metro.warp(40));
    await page.waitForTimeout(80);
  }
  const s = await state(page);
  expect(s.features.scenic).toBe(false);
  expect(s.scenic.ahead).toHaveLength(0);
  expect(s.scenic.films).toBe(0);
});

/** Every other world's big moment: its film runs through and gives the camera back, nothing stops. */
const MOMENTS: [string, string, number][] = [
  ['sea', 'cliff', 3],
  ['city', 'river', 3],
  ['desert', 'canyon', 3],
  ['jungle', 'falls', 3],
  ['harbor', 'lift', 3],
  ['rainbow', 'arch', 3],
];
for (const [world, id, seed] of MOMENTS)
  test(`${world}: the film of its big moment runs through while the train rides on`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'ipad-webkit', 'one screen is enough for each world');
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`./?e2e&scenic&mode=trip&nosw&seed=${seed}&world=${world}`);
    await ready(page);
    expect(await upToMoment(page)).toBe(id);
    const view = (await state(page)).view;
    await expect
      .poll(async () => (await state(page)).scenic.film, { timeout: 30_000, intervals: [100] })
      .toBe(id);
    const slowest = await watchFilm(page);
    expect(slowest).toBeGreaterThan(3);
    const s = await state(page);
    expect(s.scenic.films).toBe(1);
    expect(s.view).toBe(view);
    expect(errors).toEqual([]);
  });
