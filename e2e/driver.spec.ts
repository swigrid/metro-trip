import { expect, test, type Page } from '@playwright/test';
import { connectPad, fakePad, PAD, press } from './fakePad';

/*
 * The driver mode ("Strojvodca"), by touch and by a controller: the start
 * screen with the two modes, then the train waits for the child at the start,
 * at a red signal, before a junction and after a station, and goes on only
 * after the child's tap. Nothing ever goes wrong: it just waits.
 */

interface State {
  s: number;
  speed: number;
  phase: string;
  doorPrompt: string | null;
  mode: string;
  modePicker: boolean;
  gate: string | null;
  prompt: string | null;
  nextGate: { kind: string; ahead: number } | null;
  signals: { piece: number; s: number; aspect: string }[];
  menuOpen: boolean;
  junctionVisible: boolean;
}
interface Debug {
  __metro: { state: State; warp(m: number): void };
}

const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const warp = (page: Page, m: number) => page.evaluate((d) => (window as unknown as Debug).__metro.warp(d), m);

/** The train stands still at its gate for a while: nothing moves it by itself. */
async function waits(page: Page, gate: string): Promise<void> {
  const a = await state(page);
  expect(a.gate).toBe(gate);
  await page.waitForTimeout(2000);
  const b = await state(page);
  expect(b).toMatchObject({ gate, speed: 0 });
  expect(b.s).toBe(a.s);
}

type Act = (page: Page, gate: string) => Promise<void>;

/**
 * Ride on, doing what the child does at every stop (by `act`), until the
 * train has waited at a red signal and before a junction.
 */
async function rideThrough(page: Page, act: Act): Promise<Set<string>> {
  const seen = new Set<string>();
  for (let i = 0; i < 1200 && !(seen.has('signal') && seen.has('junction')); i++) {
    const st = await state(page);
    if (st.gate || st.doorPrompt) {
      const what = st.gate ?? `doors-${st.doorPrompt}`;
      if (st.gate && !seen.has(st.gate)) {
        if (st.gate === 'signal') {
          // The signal the train waits at shows red.
          const next = st.signals.find((g) => g.s > st.s);
          expect(next?.aspect).toBe('red');
        }
        await waits(page, st.gate);
        seen.add(st.gate);
      }
      await act(page, what);
      await expect
        .poll(async () => {
          const n = await state(page);
          return n.gate !== st.gate || n.doorPrompt !== st.doorPrompt;
        })
        .toBe(true);
      continue;
    }
    const g = st.nextGate;
    if (g && g.ahead > 70 && st.phase === 'none') await warp(page, g.ahead - 60);
    else if (!g && st.phase === 'none') await warp(page, 20);
    await page.waitForTimeout(120);
  }
  return seen;
}

// Seed 23: a red signal comes within the first few pieces (seed 21 now rides into the Christmas
// world and meets its first signal much later, too late for a slow test machine).
test('driver mode by touch: start, red signal, junction and station all wait for the child', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./?e2e&nosw&seed=23');
  // The start screen: two big pictures, the trip (picked last, the default) has the ring.
  await expect(page.locator('.mode-picker')).toBeVisible();
  await expect(page.locator('.mode')).toHaveCount(2);
  await expect(page.locator('.mode.last[data-mode="trip"]')).toBeVisible();
  await expect(page.locator('.mode-picker')).toHaveText('');
  // Nothing moves before the child picks.
  const s0 = (await state(page)).s;
  await page.waitForTimeout(1500);
  expect((await state(page)).s).toBe(s0);
  await page.locator('.mode[data-mode="driver"]').tap({ force: true });
  await expect(page.locator('.mode-picker')).toBeHidden();
  // The train waits for its start: a big green button.
  await expect.poll(async () => (await state(page)).gate).toBe('start');
  await expect(page.locator('.doorbtn[data-door="go"]')).toBeVisible();
  await waits(page, 'start');
  await page.locator('.doorbtn[data-door="go"]').tap({ force: true });
  await expect.poll(async () => (await state(page)).speed, { timeout: 10_000 }).toBeGreaterThan(1);

  const seen = await rideThrough(page, async (p, what) => {
    if (what === 'junction') await p.locator('.junction.right').tap({ force: true });
    else await p.locator('.doorbtn:not([hidden])').tap({ force: true });
  });
  expect([...seen]).toEqual(expect.arrayContaining(['junction', 'signal']));

  // The parent switches to the trip: nothing waits any more.
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 6000 });
  await page.locator('[data-act="mode"][data-v="trip"]').click();
  await page.locator('.parent [data-act="close"]').click();
  expect((await state(page)).mode).toBe('trip');
  expect((await state(page)).gate).toBeNull();
  // The start screen remembers the last choice.
  await page.reload();
  await expect(page.locator('.mode.last[data-mode="trip"]')).toBeVisible();
  await page.locator('.mode[data-mode="driver"]').tap({ force: true });
  await page.reload();
  await expect(page.locator('.mode.last[data-mode="driver"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('driver mode with a controller only', async ({ page }, info) => {
  // The controller is the same on every screen: the iPad is enough (the ride takes a while).
  test.skip(info.project.name !== 'ipad-webkit');
  test.setTimeout(240_000);
  await page.addInitScript(fakePad, 'Xbox Wireless Controller');
  await page.goto('./?e2e&nosw&seed=23');
  await expect(page.locator('.mode-picker')).toBeVisible();
  await connectPad(page);
  // The focus starts on the mode picked last; the d-pad moves it, the bottom button picks.
  await expect(page.locator('.mode.pad-focus[data-mode="trip"]')).toBeVisible();
  await press(page, PAD.left);
  await expect(page.locator('.mode.pad-focus[data-mode="driver"]')).toBeVisible();
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).gate).toBe('start');
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).speed, { timeout: 10_000 }).toBeGreaterThan(1);
  const seen = await rideThrough(page, async (p, what) => {
    // Junction: a side on the d-pad; everything else: the bottom button.
    await press(p, what === 'junction' ? PAD.right : PAD.south);
  });
  expect([...seen]).toEqual(expect.arrayContaining(['junction', 'signal']));
});
