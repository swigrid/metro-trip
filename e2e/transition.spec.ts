import { expect, test, type Page } from '@playwright/test';
import { autoDoors } from './autoDoors';

/*
 * Into another world the train rides, the world does not switch: the new
 * world is there before the junction, the switch and the old world stay
 * behind the train and fade away, the sky blends as the train goes and the
 * camera never jumps.
 */

interface State {
  s: number;
  speed: number;
  world: string;
  junctionsPassed: number;
  choice: string;
  junctions: number;
  leftovers: number;
  blend: number;
  landBehind: string | null;
  landAhead: string | null;
  camRate: number;
}
interface Scene {
  sFront: number;
  sTail: number;
  pieces: {
    id: number;
    world: string;
    s0: number;
    s1: number;
    ready: boolean;
    visible: boolean;
    left: boolean;
  }[];
  junctions: { s: number; passed: boolean }[];
}
interface Debug {
  __metro: { state: State; scene(): Scene; resetStats(): void; programs(): number };
}

const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const scene = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.scene());
const programs = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.programs());
const untilS = (page: Page, s: number, timeout = 60_000) =>
  expect.poll(async () => (await state(page)).s, { timeout, intervals: [100] }).toBeGreaterThan(s);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(autoDoors);
});

test('rides through a junction into another world: the switch and the old world stay behind', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));

  // Seed 3: the first junction leads from the meadow into the snowy mountains.
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  const first = await scene(page);
  const j = first.junctions[0]!.s;
  const target = first.pieces.find((p) => Math.abs(p.s0 - j) < 0.01 && p.world !== 'meadow')!;
  expect(target.world).toBe('mountains');
  const shaders = await programs(page);

  // The child picks the other world.
  const other = page.locator('.junction:not(.sel)');
  await other.first().waitFor({ state: 'visible', timeout: 60_000 });
  await other.first().tap({ force: true });
  await expect.poll(async () => (await state(page)).choice).toBe('turn');

  // Before the junction the new world is already there: its track and land lie ahead.
  await untilS(page, j - 45);
  let st = await state(page);
  expect(st.world).toBe('meadow');
  expect(st.blend).toBe(1);
  expect(st.landBehind).toBe('meadow');
  expect(st.landAhead).toBe('mountains');
  const ahead = (await scene(page)).pieces.find((p) => p.id === target.id)!;
  expect(ahead.visible).toBe(true);
  await page.evaluate(() => (window as unknown as Debug).__metro.resetStats());

  // Right over the switch: it has not vanished, nor has the meadow behind the train.
  await expect.poll(async () => (await state(page)).junctionsPassed, { timeout: 30_000 }).toBe(1);
  st = await state(page);
  let sc = await scene(page);
  expect(st.world).toBe('mountains');
  expect(sc.junctions.filter((x) => x.passed).map((x) => x.s)).toEqual([j]);
  const meadowBehind = sc.pieces.filter((p) => p.world === 'meadow' && p.s0 < j && p.visible);
  expect(meadowBehind.length).toBeGreaterThan(0);
  // The branch not taken stays aside in its own world (the meadow), out of the route.
  expect(sc.pieces.some((p) => p.left && p.world === 'meadow' && Math.abs(p.s0 - j) < 0.01)).toBe(true);
  // The sky has only started to change.
  expect(st.blend).toBeLessThan(0.1);
  expect(st.landBehind).toBe('meadow');

  // Riding on: the sky blends a little at a time, the switch is still behind the train.
  const blends: number[] = [];
  for (const d of [30, 60, 90, 120]) {
    await untilS(page, j + d);
    st = await state(page);
    blends.push(st.blend);
  }
  for (let i = 1; i < blends.length; i++) {
    expect(blends[i]!).toBeGreaterThan(blends[i - 1]!);
    expect(blends[i]! - blends[i - 1]!).toBeLessThan(0.5);
  }
  expect(blends.at(-1)!).toBeLessThan(1);
  expect(st.landBehind).toBe('meadow');

  // Far behind and out of sight, the old switch and branch are recycled like any track.
  await untilS(page, j + 260, 90_000);
  st = await state(page);
  sc = await scene(page);
  expect(sc.junctions.filter((x) => x.passed)).toHaveLength(0);
  expect(st.blend).toBe(1);
  expect(st.landAhead).toBe('mountains');

  // The camera glided all the way (a jump would be a burst of tens of metres per second).
  expect(st.camRate).toBeLessThan(40);
  // The new world needed no new shaders: nothing had to be compiled on the way.
  expect(await programs(page)).toBeLessThanOrEqual(shaders);
  expect(errors).toEqual([]);
});

test('without a tap the train stays in its world and the other branch is left aside', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  const first = await scene(page);
  const j = first.junctions[0]!.s;
  await expect.poll(async () => (await state(page)).junctionsPassed, { timeout: 60_000 }).toBe(1);
  const st = await state(page);
  const sc = await scene(page);
  expect(st.world).toBe('meadow');
  expect(st.blend).toBe(1);
  // The hint of the mountains stays beside the track and fades behind the train.
  expect(sc.pieces.some((p) => p.left && p.world === 'mountains' && Math.abs(p.s0 - j) < 0.01)).toBe(true);
  expect(sc.junctions.some((x) => x.passed && x.s === j)).toBe(true);
  await untilS(page, j + 40);
  expect((await state(page)).landAhead).toBe('meadow');
});

test('the side view glides into the tunnel right behind the switch instead of jumping', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  await page.locator('[data-cam="side"]').tap();
  const j = (await scene(page)).junctions[0]!.s;
  const other = page.locator('.junction:not(.sel)');
  await other.first().waitFor({ state: 'visible', timeout: 60_000 });
  await other.first().tap({ force: true });
  await untilS(page, j - 40);
  await page.evaluate(() => (window as unknown as Debug).__metro.resetStats());
  // The mountains begin with a tunnel: the camera moves in behind the train before the portal.
  await untilS(page, j + 170, 60_000);
  const st = await state(page);
  expect(st.world).toBe('mountains');
  expect(st.camRate).toBeLessThan(40);
});
