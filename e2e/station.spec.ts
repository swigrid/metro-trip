import { expect, test, type Page } from '@playwright/test';

/*
 * A whole station stop, tap by tap, on an iPad and an iPhone (upright and sideways):
 * the train waits for the child to open the doors, lets everyone on, waits for
 * the child to close them and only then leaves.
 */

interface State {
  s: number;
  session: string;
  reminders: number;
  speed: number;
  phase: string;
  held: boolean;
  cam: string;
  view: string;
  doorPrompt: string | null;
  doors: number;
  boarded: boolean;
  shotFits: boolean;
}
interface Debug {
  __metro: {
    state: State;
    warp(m: number): void;
    endDay(): void;
    shotOnScreen(): { x: number; y: number; z: number }[];
    /** English clips played so far. */
    voicePlayed(): { text: string; at: number }[];
  };
}

const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const texts = (page: Page) =>
  page.evaluate(() => (window as unknown as Debug).__metro.voicePlayed().map((p) => p.text));
const STATION_WORDS = ['Open the doors!', 'Doors opening', 'Close the doors!', 'Doors closing', "Let's go!"];
const stationWords = async (page: Page) => (await texts(page)).filter((t) => STATION_WORDS.includes(t));

const CONTROLS = ['.stopgo', '.horn', '.cam', '.train-btn', '.doorbtn:not([hidden])', '.worlds'];

/** Rectangles of the visible controls, in CSS pixels. */
const rects = (page: Page) =>
  page.evaluate((sel) => {
    const out: { name: string; l: number; t: number; r: number; b: number }[] = [];
    for (const s of sel)
      for (const e of document.querySelectorAll(s)) {
        const r = e.getBoundingClientRect();
        if (r.width > 0) out.push({ name: s, l: r.left, t: r.top, r: r.right, b: r.bottom });
      }
    return out;
  }, CONTROLS);

/** The big door button fits the screen, clear of every other button, and the doors are in the picture. */
async function checkDoorShot(page: Page) {
  const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  const all = await rects(page);
  const door = all.find((r) => r.name.startsWith('.doorbtn'))!;
  expect(door, 'door button').toBeTruthy();
  expect(Math.min(door.r - door.l, door.b - door.t)).toBeGreaterThanOrEqual(88);
  expect(door.l).toBeGreaterThanOrEqual(0);
  expect(door.r).toBeLessThanOrEqual(w);
  expect(door.t).toBeGreaterThanOrEqual(0);
  expect(door.b).toBeLessThanOrEqual(h);
  for (const r of all) {
    if (r === door) continue;
    const overlap =
      Math.min(r.r, door.r) - Math.max(r.l, door.l) > 0 && Math.min(r.b, door.b) - Math.max(r.t, door.t) > 0;
    expect(overlap, `door button overlaps ${r.name}`).toBe(false);
  }
  // Every point the door close-up had to show is on screen and not under a button.
  const st = await state(page);
  expect(st.view).toBe('doors');
  expect(st.shotFits).toBe(true);
  const pts = await page.evaluate(() => (window as unknown as Debug).__metro.shotOnScreen());
  expect(pts.length).toBeGreaterThanOrEqual(5);
  for (const p of pts) {
    expect(Math.abs(p.x)).toBeLessThan(1);
    expect(Math.abs(p.y)).toBeLessThan(1);
    const x = ((p.x + 1) / 2) * w;
    const y = ((1 - p.y) / 2) * h;
    const under = all.find((r) => x > r.l && x < r.r && y > r.t && y < r.b);
    expect(under?.name ?? null).toBeNull();
  }
}

test('a whole station by taps: open the doors, everyone gets on, close them, off it goes', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  await expect(page.locator('.hud')).toHaveText('');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  // Pick the side view (a tap also lets the game speak, as on iOS).
  await page.locator('[data-cam="side"]').tap();
  await expect.poll(async () => (await state(page)).cam).toBe('side');
  // The second piece is always a station: jump close to it.
  await page.evaluate(() => (window as unknown as Debug).__metro.warp(150));

  // It stops by itself, turns the camera to the doors, and the open button wiggles with its prompt.
  await expect.poll(async () => (await state(page)).phase, { timeout: 60_000 }).toBe('awaitOpen');
  const open = page.locator('.doorbtn[data-door="open"]');
  await expect(open).toBeVisible();
  await expect(page.locator('.junction:not([hidden])')).toHaveCount(0);
  await expect.poll(() => stationWords(page), { timeout: 8000 }).toEqual(['Open the doors!']);
  // Once the camera has turned to the doors (a slow test machine may need a moment longer).
  await expect(() => checkDoorShot(page)).toPass({ timeout: 15_000 });

  // Nothing happens without a tap: the train stands, the doors stay shut.
  const at = (await state(page)).s;
  await page.waitForTimeout(3000);
  let st = await state(page);
  expect(st).toMatchObject({ phase: 'awaitOpen', speed: 0, doors: 0, cam: 'side', view: 'doors' });
  expect(st.s).toBe(at);

  // The stop button still works and breaks nothing: it turns green, then back by itself.
  await page.locator('.stopgo').tap();
  await expect(page.locator('.stopgo.go')).toBeVisible();
  await expect(page.locator('.stopgo.stop')).toBeVisible({ timeout: 10_000 });
  st = await state(page);
  expect(st).toMatchObject({ phase: 'awaitOpen', held: false, speed: 0 });
  expect(await stationWords(page)).toEqual(['Open the doors!']);

  // Tap: "Doors opening", the doors slide open and the button goes away.
  await open.tap({ force: true });
  await expect(page.locator('.doorbtn')).toBeHidden();
  await expect.poll(() => stationWords(page)).toEqual(['Open the doors!', 'Doors opening']);
  await expect.poll(async () => (await state(page)).doors, { timeout: 5000 }).toBeGreaterThan(0.95);

  // Passengers get off and on; no close button until everyone is in.
  await expect.poll(async () => (await state(page)).phase, { timeout: 5000 }).toBe('boarding');
  st = await state(page);
  expect(st.boarded).toBe(false);
  for (let i = 0; i < 60 && (await state(page)).phase === 'boarding'; i++) {
    await expect(page.locator('.doorbtn')).toBeHidden();
    await page.waitForTimeout(250);
  }

  // Everyone is in: the close button wiggles with its prompt, and the train still waits.
  await expect.poll(async () => (await state(page)).phase, { timeout: 30_000 }).toBe('awaitClose');
  expect((await state(page)).boarded).toBe(true);
  const close = page.locator('.doorbtn[data-door="close"]');
  await expect(close).toBeVisible();
  await expect
    .poll(() => stationWords(page), { timeout: 8000 })
    .toEqual(['Open the doors!', 'Doors opening', 'Close the doors!']);
  await expect(() => checkDoorShot(page)).toPass({ timeout: 15_000 });
  await page.waitForTimeout(2500);
  st = await state(page);
  expect(st).toMatchObject({ phase: 'awaitClose', speed: 0, view: 'doors' });
  expect(st.s).toBe(at);
  expect(st.doors).toBeGreaterThan(0.95);

  // Tap: "Doors closing", the doors shut, and only then the train leaves with "Let's go!".
  await close.tap({ force: true });
  await expect(page.locator('.doorbtn')).toBeHidden();
  await expect.poll(async () => (await state(page)).doors, { timeout: 5000 }).toBeLessThan(0.05);
  await expect.poll(async () => (await state(page)).phase, { timeout: 10_000 }).toBe('none');
  await expect.poll(async () => (await state(page)).speed, { timeout: 10_000 }).toBeGreaterThan(1);
  await expect
    .poll(() => stationWords(page), { timeout: 8000 })
    .toEqual(['Open the doors!', 'Doors opening', 'Close the doors!', 'Doors closing', "Let's go!"]);
  // The camera goes back to the view picked before the station.
  st = await state(page);
  expect(st).toMatchObject({ cam: 'side', view: 'side' });
  await page.waitForTimeout(2500);
  expect((await state(page)).shotFits).toBe(true);
  expect(errors).toEqual([]);
});

test('the train never leaves by itself; at the end of the day it sleeps at the platform', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'ipad-webkit', 'one screen is enough for the timing');
  test.setTimeout(150_000);
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  await page.locator('[data-cam="bird"]').tap();
  await page.evaluate(() => (window as unknown as Debug).__metro.warp(150));
  await expect.poll(async () => (await state(page)).phase, { timeout: 60_000 }).toBe('awaitOpen');
  const at = (await state(page)).s;
  // Nobody taps: the prompt comes again now and then, the button shakes harder, the train stays.
  // (18 s of game time; on a slow software-rendered runner the game clock runs behind the wall clock.)
  await expect.poll(async () => (await state(page)).reminders, { timeout: 60_000 }).toBe(1);
  await expect(page.locator('.doorbtn.urgent')).toBeVisible();
  await expect.poll(() => stationWords(page)).toEqual(['Open the doors!', 'Open the doors!']);
  expect((await state(page)).s).toBe(at);
  // The play time runs out: still no tap, so the metro goes to sleep right here.
  await page.evaluate(() => (window as unknown as Debug).__metro.endDay());
  await expect.poll(async () => (await state(page)).session, { timeout: 40_000 }).toBe('asleep');
  const st = await state(page);
  expect(st.s).toBe(at);
  expect(st.doorPrompt).toBeNull();
  await expect(page.locator('.doorbtn')).toBeHidden();
  await expect(page.locator('.sleep.on')).toBeVisible({ timeout: 10_000 });
});
