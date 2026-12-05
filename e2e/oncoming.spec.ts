import { expect, test, type Page } from '@playwright/test';
import { autoDoors } from './autoDoors';

/*
 * Double track: now and then another train comes the other way on the second
 * track. When the two meet it sounds its own horn or whistle and flashes its
 * lights, it answers the child's horn, and a tap on it says its name.
 */

interface Oncoming {
  id: number;
  set: string;
  s: number;
  dist: number;
  speed: number;
  greeted: boolean;
  flashing: boolean;
  /** Times it flashed its lights, and the brightest its lamp halos glowed (0..1). */
  flashes: number;
  peakGlow: number;
}
interface State {
  s: number;
  speed: number;
  train: string;
  oncoming: Oncoming[];
  otherHorns: number;
  otherHornsPlayed: number;
  greetings: number;
  answers: number;
  drawCalls: number;
}
interface Metro {
  state: State;
  oncomingSoon(seconds?: number): void;
  tapOncoming(): boolean;
  voicePlayed(): { text: string; at: number }[];
}
type W = { __metro: Metro };

const state = (page: Page) => page.evaluate(() => (window as unknown as W).__metro.state);
const soon = (page: Page) => page.evaluate(() => (window as unknown as W).__metro.oncomingSoon(0.5));
const said = (page: Page) =>
  page.evaluate(() => (window as unknown as W).__metro.voicePlayed().map((p) => p.text));

/** Wait for a train coming the other way and return it. */
async function nextTrain(page: Page): Promise<Oncoming> {
  await soon(page);
  await expect.poll(async () => (await state(page)).oncoming.length, { timeout: 60_000 }).toBeGreaterThan(0);
  return (await state(page)).oncoming[0]!;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(autoDoors);
});

test('a train comes the other way, greets ours once with its horn and lights, and goes', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  // The first tap switches the sound on (a browser rule); the horn says no word.
  await page.locator('.horn').tap();

  const train = await nextTrain(page);
  const own = (await state(page)).train;
  // Another train than the child's, appearing far ahead of ours.
  expect(train.set).not.toBe(own);
  expect(train.s - (await state(page)).s).toBeGreaterThan(130);
  expect(train.greeted).toBe(false);

  // Wait for the meeting: its horn and its flashing lights.
  let nearest = Infinity;
  await expect.poll(async () => (await state(page)).greetings, { timeout: 60_000, intervals: [50] }).toBe(1);
  let st = await state(page);
  expect(st.otherHorns).toBe(1);
  // The horn really sounded (Web Audio running), not just counted.
  expect(st.otherHornsPlayed).toBe(1);
  let o = st.oncoming.find((t) => t.id === train.id)!;
  expect(o.greeted).toBe(true);
  expect(o.flashes).toBe(1);
  expect(o.dist).toBeLessThan(50);
  // The lamp halos flare up (a material, no extra light in the scene).
  await expect
    .poll(async () => (await state(page)).oncoming.find((t) => t.id === train.id)?.peakGlow, {
      timeout: 2_000,
    })
    .toBe(1);

  // They pass each other on their own tracks; only one horn for the meeting.
  await expect
    .poll(
      async () => {
        const s2 = await state(page);
        const o = s2.oncoming.find((t) => t.id === train.id);
        if (o) nearest = Math.min(nearest, o.dist);
        return o ? o.s - s2.s : -Infinity;
      },
      { timeout: 30_000, intervals: [50] },
    )
    .toBeLessThan(-40);
  expect(nearest).toBeLessThan(15);
  st = await state(page);
  expect(st.greetings).toBe(1);
  expect(st.otherHorns).toBe(1);
  o = st.oncoming.find((t) => t.id === train.id) ?? o;
  expect(o.flashes).toBe(1);
  // Behind ours and out of sight, it goes.
  await expect
    .poll(async () => (await state(page)).oncoming.some((t) => t.id === train.id), { timeout: 60_000 })
    .toBe(false);
  expect(errors).toEqual([]);
});

test("it answers the child's horn, and a tap on it says its name", async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  await page.locator('.horn').tap();

  const train = await nextTrain(page);
  await expect
    .poll(async () => (await state(page)).oncoming[0]?.dist ?? 0, { timeout: 60_000, intervals: [50] })
    .toBeLessThan(130);
  // The child honks: once ours has sounded, the other train answers with its horn and lights.
  await page.waitForTimeout(400);
  await page.locator('.horn').tap();
  await expect.poll(async () => (await state(page)).answers, { timeout: 5_000 }).toBe(1);
  let st = await state(page);
  expect(st.otherHornsPlayed).toBe(1);
  expect(st.oncoming[0]?.flashes).toBe(1);
  // The horn alone says no word.
  expect(await said(page)).toEqual([]);

  // A tap on the train: its horn and lights, then its name.
  await page.waitForTimeout(3200);
  expect(await page.evaluate(() => (window as unknown as W).__metro.tapOncoming())).toBe(true);
  const names: Record<string, string> = {
    green: 'Green train',
    yellow: 'Yellow train',
    red: 'Red train',
    blue: 'Blue train',
    'steam-green': 'Green steam train',
    'steam-red': 'Red steam train',
    'steam-blue': 'Blue steam train',
    'steam-black': 'Black steam train',
  };
  await expect.poll(() => said(page), { timeout: 8_000 }).toContain(names[train.set]);
  st = await state(page);
  expect(st.otherHorns).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});
