import { expect, test, type Page } from '@playwright/test';
import { autoDoors } from './autoDoors';
import { connectPad, fakePad, PAD, press } from './fakePad';

/*
 * The Christmas world off the snowy mountains: a junction there leads in,
 * the train turns into the Christmas express where the overhead wire ends,
 * the film shot runs along it and gives the camera back, and the train never
 * stops meanwhile; presents open with a toy, Santa's sleigh loops on a tap;
 * the parent's switch takes the whole world out of the game; and all of it
 * works with a game controller.
 */

interface Xmas {
  express: boolean;
  change: string | null;
  changes: number;
  sleigh: boolean;
  sleighLoops: number;
  presents: { landed: boolean; opened: boolean; ahead: number }[];
  presentsOpened: number;
  toys: string[];
  pantographsUp: boolean;
  trainLength: number;
  film: 'full' | 'short' | null;
  films: number;
  filmTaps: number;
}
interface State {
  s: number;
  speed: number;
  world: string;
  cam: string;
  view: string;
  held: boolean;
  horns: number;
  junctionVisible: boolean;
  openWorlds: string[];
  features: Record<string, boolean>;
  albumOpen: boolean;
  thingFocus: string | null;
  stickers: string[];
  said: string;
  xmas: Xmas;
}
interface Metro {
  state: State;
  turnWorld(): string | null;
  choose(b: 'turn' | 'straight'): boolean;
  warp(m: number): void;
  setFeature(k: string, on: boolean): void;
  dropPresents(n?: number): number;
  tapPresent(): boolean;
  tapSleigh(): boolean;
  sleighSoon(): void;
  camera(m: string): void;
}
type Debug = { __metro: Metro };

const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const ready = (page: Page) =>
  page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined, null, {
    timeout: 60_000,
  });

/**
 * Ride on, taking the first junction that leads into the Christmas world
 * (from anywhere else, first the way into the mountains).
 */
async function intoChristmas(page: Page): Promise<void> {
  await rideTo(page, 'christmas');
}

/** Ride on into `world` by the first junction that leads there (or towards the mountains first). */
async function rideTo(page: Page, world: string): Promise<void> {
  for (let i = 0; i < 400; i++) {
    const s = await state(page);
    if (s.world === world) return;
    const taken = await page.evaluate(
      ({ world, here }) => {
        const m = (window as unknown as Debug).__metro;
        const w = m.turnWorld();
        const toward = w === world || (world === 'christmas' && here !== 'mountains' && w === 'mountains');
        if (toward) m.choose('turn');
        return toward;
      },
      { world, here: s.world },
    );
    if (!taken) await page.evaluate(() => (window as unknown as Debug).__metro.warp(40));
    await page.waitForTimeout(150);
  }
  throw new Error(`never got into ${world}`);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(autoDoors);
});

test('a junction in the mountains leads into the Christmas world: the express, the film, back to the view', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(fakePad, 'Xbox Wireless Controller');
  await page.goto('./?e2e&mode=trip&nosw&seed=11&world=mountains');
  await ready(page);
  // Its small picture sits on the mountains' corner in the row of worlds.
  await expect(page.locator('.world.side[data-world="christmas"]')).toBeVisible();
  expect((await state(page)).openWorlds).toContain('christmas');

  await intoChristmas(page);
  let s = await state(page);
  // Still the child's own metro, its pantograph on the wire with the lights.
  expect(s.xmas.express).toBe(false);
  expect(s.xmas.pantographsUp).toBe(true);
  const view = s.view;

  // Where the wire ends: the change, and the film shot along the express (in full, the first time).
  await expect
    .poll(async () => (await state(page)).xmas.film, { timeout: 60_000, intervals: [100] })
    .toBe('full');
  s = await state(page);
  expect(s.xmas.express).toBe(true);
  expect(s.xmas.trainLength).toBeGreaterThan(40);
  await expect(page.locator('.letterbox.on')).toBeVisible();

  // A tap and the controller's bottom button only whistle or ring the bell: the shot goes on.
  await connectPad(page);
  const horns = s.horns;
  await page.locator('canvas').dispatchEvent('pointerdown', { clientX: 400, clientY: 300 });
  await press(page, PAD.south);
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).xmas.filmTaps).toBeGreaterThanOrEqual(2);
  s = await state(page);
  expect(s.xmas.film).toBe('full');
  expect(s.horns).toBeGreaterThan(horns);

  // Nothing stops the train during the shot, and it ends back in the child's view.
  let slowest = Infinity;
  for (let i = 0; i < 200; i++) {
    s = await state(page);
    if (!s.xmas.film) break;
    slowest = Math.min(slowest, s.speed);
    expect(s.held).toBe(false);
    await page.waitForTimeout(100);
  }
  expect(s.xmas.film).toBeNull();
  expect(slowest).toBeGreaterThan(3);
  expect(s.view).toBe(view);
  expect(s.cam).toBe(view);
  await expect(page.locator('.letterbox.on')).toHaveCount(0);
  expect(s.xmas.films).toBe(1);

  // Out of the Christmas world: a short change back to the child's metro, no film.
  for (let i = 0; i < 300 && (await state(page)).world === 'christmas'; i++) {
    const taken = await page.evaluate(() => {
      const m = (window as unknown as Debug).__metro;
      return m.turnWorld() ? m.choose('turn') || true : false;
    });
    if (!taken) await page.evaluate(() => (window as unknown as Debug).__metro.warp(40));
    await page.waitForTimeout(150);
  }
  await expect.poll(async () => (await state(page)).xmas.express, { timeout: 30_000 }).toBe(false);
  s = await state(page);
  expect(s.xmas.film).toBeNull();
  expect(s.xmas.films).toBe(1);

  // In again: the whole film again (at every way in, not once a day).
  await intoChristmas(page);
  await expect
    .poll(async () => (await state(page)).xmas.film, { timeout: 60_000, intervals: [100] })
    .toBe('full');
  await expect.poll(async () => (await state(page)).xmas.film, { timeout: 30_000 }).toBeNull();
  s = await state(page);
  expect(s.xmas.films).toBe(2);
  expect(s.xmas.express).toBe(true);
  expect(errors).toEqual([]);
});

test('in the driver mode too: into the Christmas world, the change and the film, nothing waits meanwhile', async ({
  page,
}) => {
  test.setTimeout(180_000);
  // (autoDoors taps the big button for the start and red signals too.)
  await page.goto('./?e2e&mode=driver&nosw&seed=11&world=mountains');
  await ready(page);
  for (let i = 0; i < 400; i++) {
    const s = (await state(page)) as State & { gate: string | null; phase: string };
    if (s.world === 'christmas') break;
    if (s.gate === 'junction') {
      const xmas = page.locator('.junction[data-world="christmas"]:not([hidden])');
      await ((await xmas.count()) ? xmas : page.locator('.junction.right')).first().tap({ force: true });
    } else if (!s.gate && s.phase === 'none') {
      const w = await page.evaluate(() => (window as unknown as Debug).__metro.turnWorld());
      if (w !== 'christmas') await page.evaluate(() => (window as unknown as Debug).__metro.warp(30));
    }
    await page.waitForTimeout(150);
  }
  expect((await state(page)).world).toBe('christmas');
  await expect
    .poll(async () => (await state(page)).xmas.film, { timeout: 60_000, intervals: [100] })
    .toBe('full');
  let slowest = Infinity;
  for (let i = 0; i < 200; i++) {
    const s = (await state(page)) as State & { gate: string | null };
    if (!s.xmas.film) break;
    expect(s.gate).toBeNull();
    slowest = Math.min(slowest, s.speed);
    await page.waitForTimeout(100);
  }
  expect(slowest).toBeGreaterThan(3);
  expect((await state(page)).xmas.express).toBe(true);
});

test('presents open with a toy for the album; Santa loops when tapped', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./?e2e&mode=trip&nosw&seed=21&world=christmas');
  await ready(page);
  // Starting in the Christmas world, the train is the express from the start (no change, no film).
  await expect.poll(async () => (await state(page)).xmas.express).toBe(true);
  expect((await state(page)).xmas.films).toBe(0);
  await page.locator('canvas').dispatchEvent('pointerdown', { clientX: 5, clientY: 500 });

  expect(await page.evaluate(() => (window as unknown as Debug).__metro.dropPresents(3))).toBeGreaterThan(0);
  await expect
    .poll(async () => (await state(page)).xmas.presents.some((p) => p.landed), { timeout: 15_000 })
    .toBe(true);
  expect(await page.evaluate(() => (window as unknown as Debug).__metro.tapPresent())).toBe(true);
  let s = await state(page);
  expect(s.xmas.presentsOpened).toBe(1);
  const toy = s.xmas.toys[0]!;
  expect(['teddy', 'ball', 'toyTrain', 'jackInBox']).toContain(toy);
  // The toy flies onto the Christmas page of the album.
  await expect.poll(async () => (await state(page)).stickers, { timeout: 10_000 }).toContain(toy);

  // Santa's sleigh comes over; a tap: a loop the loop (more taps while it loops change nothing).
  await page.evaluate(() => (window as unknown as Debug).__metro.sleighSoon());
  await expect.poll(async () => (await state(page)).xmas.sleigh, { timeout: 30_000 }).toBe(true);
  expect(await page.evaluate(() => (window as unknown as Debug).__metro.tapSleigh())).toBe(true);
  await page.evaluate(() => (window as unknown as Debug).__metro.tapSleigh());
  s = await state(page);
  expect(s.xmas.sleighLoops).toBe(1);
  expect(s.speed).toBeGreaterThan(3);
});

test('the parent switches the Christmas world off: no picture, no page, no junction into it', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.goto('./?e2e&mode=trip&nosw&seed=11&world=mountains');
  await ready(page);
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 6000 });
  const off = page.locator('.parent [data-act="feature"][data-k="christmas"][data-v="off"]');
  await off.click();
  await expect(off).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.parent [data-act="close"]').click();

  let s = await state(page);
  expect(s.features.christmas).toBe(false);
  expect(s.openWorlds).not.toContain('christmas');
  await expect(page.locator('.world[data-world="christmas"]')).toBeHidden();
  await page.locator('.album-btn').dispatchEvent('pointerdown');
  await expect(page.locator('.album-tab[data-world="mountains"]')).toBeVisible();
  await expect(page.locator('.album-tab[data-world="christmas"]')).toBeHidden();
  await page.locator('.album-close').dispatchEvent('pointerdown');

  // Ride through many junctions in the mountains: none leads into the Christmas world.
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const w = await page.evaluate(() => (window as unknown as Debug).__metro.turnWorld());
    if (w) seen.add(w);
    const before = (await state(page)).s;
    await page.evaluate(() => (window as unknown as Debug).__metro.warp(60));
    await expect.poll(async () => (await state(page)).s).toBeGreaterThan(before);
  }
  expect(seen.size).toBeGreaterThan(0);
  expect(seen.has('christmas')).toBe(false);

  // The switch stays after a reload; switched on again, the world is back.
  await page.reload();
  await ready(page);
  expect((await state(page)).features.christmas).toBe(false);
  await page.evaluate(() => (window as unknown as Debug).__metro.setFeature('christmas', true));
  s = await state(page);
  expect(s.openWorlds).toContain('christmas');
  await expect(page.locator('.world[data-world="christmas"]')).toBeVisible();
});

test('a controller opens a present: its ring goes onto it, the bottom button unwraps it', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.addInitScript(fakePad, 'Wireless Controller');
  await page.goto('./?e2e&mode=trip&nosw&seed=21&world=christmas');
  await ready(page);
  await connectPad(page);
  await press(page, PAD.south);
  await page.evaluate(() => (window as unknown as Debug).__metro.dropPresents(3));
  // Walk the ring over the things on screen until it is on a present lying in the snow, then press.
  let opened = false;
  for (let tries = 0; tries < 6 && !opened; tries++) {
    await expect
      .poll(async () => (await state(page)).xmas.presents.some((p) => p.landed && !p.opened && p.ahead > 8), {
        timeout: 20_000,
      })
      .toBe(true)
      .catch(() => page.evaluate(() => (window as unknown as Debug).__metro.dropPresents(3)));
    for (let i = 0; i < 24; i++) {
      if ((await state(page)).thingFocus === 'present') break;
      await press(page, i % 6 < 3 ? PAD.right : PAD.left);
    }
    if ((await state(page)).thingFocus !== 'present') continue;
    await press(page, PAD.south);
    opened = (await state(page)).xmas.presentsOpened > 0;
  }
  expect(opened).toBe(true);
});
