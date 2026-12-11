import { expect, test, type Page } from '@playwright/test';
import { connectPad, disconnectPad, fakePad, PAD, press, setButtons, waitFrames } from './fakePad';

/*
 * The whole game with a game controller only, not a single touch: the drawn
 * hints, stop and go, the horn, the cameras, a junction, things to tap, a
 * station's doors, the album, the depot and the parent menu.
 */

interface State {
  s: number;
  held: boolean;
  cam: string;
  phase: string;
  doorPrompt: string | null;
  junctionVisible: boolean;
  choice: string;
  train: string;
  horns: number;
  albumOpen: boolean;
  albumPage: string;
  depotOpen: boolean;
  menuOpen: boolean;
  pad: string | null;
  thingFocus: string | null;
  tapped: number;
  features: { passengers: boolean };
  stationAhead: number | null;
}
interface Debug {
  __metro: { state: State; warp(m: number): void };
}

const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const warp = (page: Page, m: number) => page.evaluate((d) => (window as unknown as Debug).__metro.warp(d), m);
const focused = (page: Page) =>
  page.evaluate(() => {
    const e = document.querySelector('.pad-focus') as HTMLElement | null;
    return e ? { cls: e.className, data: { ...e.dataset } } : null;
  });

test('the whole game with a controller only', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(fakePad, 'Xbox Wireless Controller');
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  await page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
  // No hints before the controller shows up (Safari shows it after its first press).
  await expect(page.locator('.hud.has-pad')).toHaveCount(0);
  await connectPad(page);
  await expect(page.locator('.hud.has-pad[data-pad="xbox"]')).toBeVisible();
  expect((await state(page)).pad).toBe('xbox');
  const hint = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.hud')!).getPropertyValue('--pad-south'),
  );
  // The bottom button drawn green, as on an Xbox controller.
  expect(decodeURIComponent(hint)).toContain('#3fb34f');

  // Stop (left button) and go again (bottom button).
  await press(page, PAD.west);
  await expect.poll(async () => (await state(page)).held).toBe(true);
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).held).toBe(false);
  // Horn (right button), cameras (bumpers).
  const horns = (await state(page)).horns;
  await press(page, PAD.east);
  await expect.poll(async () => (await state(page)).horns).toBe(horns + 1);
  await press(page, PAD.rb);
  await expect.poll(async () => (await state(page)).cam).toBe('side');
  await press(page, PAD.lb);
  await expect.poll(async () => (await state(page)).cam).toBe('chase');

  // Things to tap: the d-pad puts a ring on one, the bottom button taps it.
  await expect(page.locator('.thing-focus')).toBeHidden();
  let st = await state(page);
  expect(st.junctionVisible).toBe(false);
  await press(page, PAD.left);
  await expect(page.locator('.thing-focus')).toBeVisible();
  expect((await state(page)).thingFocus).not.toBeNull();
  const tapped = (await state(page)).tapped;
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).tapped).toBe(tapped + 1);

  // A junction: left and right pick the branches.
  for (let i = 0; i < 200 && !(await state(page)).junctionVisible; i++) {
    await warp(page, 5);
    await page.waitForTimeout(40);
  }
  st = await state(page);
  expect(st.junctionVisible).toBe(true);
  await expect(page.locator('.junction.left')).toBeVisible();
  for (const [button, side] of [
    [PAD.left, 'left'],
    [PAD.right, 'right'],
  ] as const) {
    await press(page, button);
    await expect(page.locator(`.junction.${side}.sel`)).toBeVisible();
  }

  // A station: the bottom button opens the doors and closes them.
  for (let i = 0; i < 300; i++) {
    st = await state(page);
    if (st.doorPrompt === 'open') break;
    if (st.phase === 'none' && st.stationAhead !== null && st.stationAhead > 70)
      await warp(page, st.stationAhead - 60);
    await page.waitForTimeout(150);
  }
  expect((await state(page)).doorPrompt).toBe('open');
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).doorPrompt, { timeout: 40_000 }).toBe('close');
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).phase, { timeout: 15_000 }).toBe('none');

  // The album (top button): the d-pad walks over its pages and stickers, B closes it.
  await press(page, PAD.north);
  await expect.poll(async () => (await state(page)).albumOpen).toBe(true);
  await waitFrames(page);
  // The focus starts on the page's tab; one tab along (left from the last one).
  const first = await focused(page);
  expect(first?.cls).toContain('album-tab');
  const last = ['rainbow', 'christmas'].includes(first?.data.world ?? '');
  await press(page, last ? PAD.left : PAD.right);
  const tab = await focused(page);
  expect(tab?.cls).toContain('album-tab');
  expect(tab?.data.world).not.toBe(first?.data.world);
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).albumPage).toBe(tab!.data.world);
  await press(page, PAD.down);
  expect((await focused(page))?.cls).toContain('album-slot');
  await press(page, PAD.east);
  await expect.poll(async () => (await state(page)).albumOpen).toBe(false);

  // The depot (menu button): pick another train with the d-pad.
  await press(page, PAD.menu);
  await expect.poll(async () => (await state(page)).depotOpen).toBe(true);
  await press(page, PAD.right);
  const pick = await focused(page);
  expect(pick?.data.train).toBe('yellow');
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).train).toBe('yellow');
  expect((await state(page)).depotOpen).toBe(false);

  // The parent menu: view and menu held together for three seconds (a short hold does nothing).
  await setButtons(page, [PAD.view, PAD.menu], true);
  await page.waitForTimeout(1000);
  expect((await state(page)).menuOpen).toBe(false);
  await expect(page.locator('.parent-corner.holding')).toHaveCount(1);
  await expect.poll(async () => (await state(page)).menuOpen, { timeout: 10_000 }).toBe(true);
  await setButtons(page, [PAD.view, PAD.menu], false);
  expect((await state(page)).depotOpen).toBe(false);
  // Walk down to "travellers off" and press it.
  let found = false;
  for (let i = 0; i < 20 && !found; i++) {
    await press(page, PAD.down);
    const f = await focused(page);
    if (f?.data.act === 'feature') {
      await press(page, PAD.right);
      found = (await focused(page))?.data.v === 'off';
    }
  }
  expect(found).toBe(true);
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).features.passengers).toBe(false);
  // The focus stays on the same button though the menu was drawn anew.
  await waitFrames(page);
  expect((await focused(page))?.data.v).toBe('off');
  await press(page, PAD.east);
  await expect.poll(async () => (await state(page)).menuOpen).toBe(false);

  // Unplugged: the hints go, touch goes on as before.
  await disconnectPad(page);
  await expect(page.locator('.hud.has-pad')).toHaveCount(0);
  await page.locator('[data-cam="bird"]').tap();
  await expect.poll(async () => (await state(page)).cam).toBe('bird');
  expect(errors).toEqual([]);
});

test('a PlayStation controller gets its own shapes, any other one the button positions', async ({ page }) => {
  await page.addInitScript(fakePad, 'DualSense Wireless Controller');
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
  await connectPad(page);
  await expect(page.locator('.hud.has-pad[data-pad="playstation"]')).toBeVisible();
  const south = await page.evaluate(() =>
    decodeURIComponent(getComputedStyle(document.querySelector('.hud')!).getPropertyValue('--pad-south')),
  );
  // ✕ in its blue, drawn as two strokes, no letter.
  expect(south).toContain('#7fa8f0');
  expect(south).not.toMatch(/<text/);
});
