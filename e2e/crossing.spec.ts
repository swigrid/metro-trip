import { expect, test, type Page } from '@playwright/test';
import { autoDoors } from './autoDoors';

/*
 * Level crossings: as our train comes up to one, the camera flies there and
 * watches the lights flash, the bell ring, the barriers come down and the
 * cars wait; once the train has passed it returns to the view the child picked.
 */

interface Crossing {
  piece: number;
  kind: string;
  s: number;
  phase: string;
  barrier: number;
  lamp: number | null;
  trains: number;
  warnings: number;
  cars: number;
  waiting: number;
  onTracks: number;
  crossed: number;
}
interface State {
  s: number;
  speed: number;
  cam: string;
  view: string;
  crossings: Crossing[];
  bells: number;
  bellsPlayed: number;
  crossingShots: number;
  cars: number;
  fps: number;
}
interface Metro {
  state: State;
  warp(m: number): void;
  tapCrossing(): boolean;
  voicePlayed(): { text: string; at: number }[];
}
type W = { __metro: Metro };

const state = (page: Page) => page.evaluate(() => (window as unknown as W).__metro.state);
const said = (page: Page) =>
  page.evaluate(() => (window as unknown as W).__metro.voicePlayed().map((p) => p.text));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(autoDoors);
});

/**
 * Ride over the first crossing and record what happens there. The ride
 * starts past the first station, a little before the crossing.
 */
async function rideOver(page: Page, url: string, pick: string | null) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  // The first tap switches the sound on (a browser rule).
  await page.locator('.horn').tap();
  if (pick) await page.locator(`[data-cam="${pick}"]`).tap();
  await page.evaluate(() => (window as unknown as W).__metro.warp(255));
  const own = pick ?? 'chase';
  // Riding up to it: the picked view, the road still open (its piece is built a moment after the jump).
  const ahead = (x: State) => x.crossings.find((c) => c.s > x.s);
  await expect.poll(async () => !!ahead(await state(page)), { timeout: 20_000 }).toBe(true);
  let st = await state(page);
  expect(st.view).toBe(own);
  const x0 = ahead(st)!;
  expect(x0.phase).toBe('idle');

  const seen = {
    views: new Set<string>(),
    phases: [] as string[],
    maxWaiting: 0,
    bellsAt: 0,
    lamps: new Set<number>(),
  };
  let downChecked = false;
  // Watch the crossing until the train has passed and the camera is back.
  await expect
    .poll(
      async () => {
        st = await state(page);
        seen.views.add(st.view);
        const x = st.crossings.find((c) => c.piece === x0.piece);
        if (!x) return 'gone';
        if (seen.phases.at(-1) !== x.phase) seen.phases.push(x.phase);
        if (x.lamp !== null) seen.lamps.add(x.lamp);
        if (x.phase === 'down') {
          seen.maxWaiting = Math.max(seen.maxWaiting, x.waiting);
          // No car is on the tracks while the barriers are down.
          expect(x.onTracks).toBe(0);
          if (!downChecked) {
            downChecked = true;
            expect(x.barrier).toBe(1);
            // The camera watches the crossing meanwhile.
            expect(st.view).toBe('crossing');
            seen.bellsAt = st.bellsPlayed;
          }
        }
        return seen.phases.includes('raising') && st.view === own ? 'back' : 'riding';
      },
      { timeout: 90_000, intervals: [100] },
    )
    .toBe('back');
  return { seen, st, errors, x0 };
}

test('full barriers: the camera watches the barriers come down, the bell, the waiting cars and the train', async ({
  page,
}) => {
  test.setTimeout(150_000);
  // Seed 1 in the city: the first crossing after the first station, with full barriers.
  const { seen, st, errors, x0 } = await rideOver(page, './?e2e&mode=trip&nosw&seed=1&world=city', 'side');
  expect(x0.kind).toBe('full');
  expect(seen.phases).toEqual(['idle', 'warning', 'lowering', 'down', 'raising']);
  // The bell really rang (Web Audio running), and both lamps flashed in turn.
  expect(st.bells).toBeGreaterThan(5);
  expect(st.bellsPlayed).toBeGreaterThan(5);
  expect(seen.bellsAt).toBeGreaterThan(0);
  expect([...seen.lamps].sort()).toEqual([0, 1]);
  // Cars waited at the barrier, and drawn with the rest of the scene.
  expect(seen.maxWaiting).toBeGreaterThanOrEqual(1);
  expect(st.cars).toBeGreaterThan(0);
  // To the crossing and back to the view picked before it.
  expect(seen.views).toContain('crossing');
  expect(st.crossingShots).toBe(1);
  expect(st.view).toBe('side');
  expect(st.cam).toBe('side');
  // A train riding over a crossing says nothing.
  expect(await said(page)).not.toContain('Level crossing');
  // The road opens again and the cars drive on.
  await expect
    .poll(async () => (await state(page)).crossings.find((c) => c.piece === x0.piece)?.phase, {
      timeout: 20_000,
    })
    .toBe('idle');
  const crossed = (await state(page)).crossings.find((c) => c.piece === x0.piece)!.crossed;
  await expect
    .poll(async () => (await state(page)).crossings.find((c) => c.piece === x0.piece)?.crossed ?? 0, {
      timeout: 30_000,
    })
    .toBeGreaterThan(crossed);
  expect(errors).toEqual([]);
});

test('a field track with only a cross: a car waits for the train, no bell, and a tap says its name', async ({
  page,
}) => {
  test.setTimeout(150_000);
  // Seed 8 in the meadow: the first crossing is a field track with only the warning cross.
  const { seen, st, errors, x0 } = await rideOver(page, './?e2e&mode=trip&nosw&seed=8', null);
  expect(x0.kind).toBe('cross');
  expect(seen.maxWaiting).toBeGreaterThanOrEqual(1);
  expect(seen.lamps.size).toBe(0);
  expect(st.bells).toBe(0);
  expect(st.view).toBe('chase');
  // A tap on the crossing: its sound, then the English word.
  expect(await page.evaluate(() => (window as unknown as W).__metro.tapCrossing())).toBe(true);
  await expect.poll(() => said(page), { timeout: 8_000 }).toContain('Level crossing');
  expect(errors).toEqual([]);
});
