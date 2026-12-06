import { expect, test, type Page } from '@playwright/test';
import { connectPad, fakePad, PAD, press } from './fakePad';

/*
 * Rewards a three-year-old understands (Roman's notes of 6 December): the
 * place a traveller goes to is one big picture, the same on their bubble,
 * their badge and the junction button, and the voice says it simply ("To the
 * sea!"); nothing covers the row of worlds at the top; the seek-and-find's
 * cloud reads "look for this", a tap on it says what to find and shows the
 * way, the thing itself has a ring (and after a while a finger) on it, and the
 * camera brings it into the picture from any view and comes back after.
 */

interface State {
  world: string;
  phase: string;
  doorPrompt: string | null;
  stationAhead: number | null;
  riders: { id: number; dest: string }[];
  bubble: string | null;
  cam: string;
  view: string;
  seek: {
    kind: string;
    found: boolean;
    ahead: number;
    onScreen: boolean;
    marked: boolean;
    hand: boolean;
    pointing: boolean;
  } | null;
  seekAsked: number;
  thingFocus: string | null;
}
interface Debug {
  __metro: {
    state: State;
    warp(m: number): void;
    rideTo(w: string): string | null;
    seekSoon(): void;
    tapSeek(): boolean;
    setFeature(k: string, on: boolean): void;
    camera(m: string): void;
    voicePlayed(): { text: string }[];
  };
}
type Api = Debug['__metro'];
const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const call = <K extends Exclude<keyof Api, 'state'>>(page: Page, name: K, ...args: Parameters<Api[K]>) =>
  page.evaluate(([n, a]) => ((window as unknown as Debug).__metro[n] as (...x: unknown[]) => unknown)(...a), [
    name,
    args,
  ] as const);
const said = async (page: Page) =>
  ((await call(page, 'voicePlayed')) as { text: string }[]).map((p) => p.text);
const ready = (page: Page) =>
  page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);

const DEST_WORD: Record<string, string> = {
  meadow: 'To the farm!',
  mountains: 'To the mountains!',
  sea: 'To the sea!',
  city: 'To the city!',
  desert: 'To the desert!',
  jungle: 'To the jungle!',
  harbor: 'To the harbour!',
  rainbow: 'To the rainbow!',
};

interface Box {
  name: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}
/** Boxes on screen of everything matching the selectors (visible ones only). */
const boxes = (page: Page, selectors: string[]) =>
  page.evaluate((sels) => {
    const out: Box[] = [];
    for (const sel of sels)
      for (const e of document.querySelectorAll<HTMLElement>(sel)) {
        const r = e.getBoundingClientRect();
        if (r.width && r.height && getComputedStyle(e).visibility !== 'hidden')
          out.push({ name: sel, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
    return out;
  }, selectors);
const overlaps = (a: Box[], b: Box[]) =>
  a.flatMap((x) =>
    b
      .filter(
        (y) => x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1,
      )
      .map((y) => `${x.name} over ${y.name}`),
  );
const TOP = ['.worlds .world', '.album-btn', '.train-btn'];

/** On to the next station with the open-doors button showing. */
async function toStation(page: Page): Promise<void> {
  for (let i = 0; i < 400; i++) {
    const s = await state(page);
    if (s.doorPrompt === 'open') return;
    if (s.phase === 'none' && (s.stationAhead === null || s.stationAhead > 70))
      await call(page, 'warp', s.stationAhead === null ? 25 : s.stationAhead - 60);
    await page.waitForTimeout(120);
  }
  throw new Error('no station');
}

/** Ride on (through any station) until the seek-and-find's thing has come. */
async function untilSeek(page: Page): Promise<void> {
  for (let i = 0; i < 400; i++) {
    const s = await state(page);
    if (s.seek) return;
    if (s.doorPrompt) {
      await page.locator('.doorbtn:not([hidden])').tap({ force: true });
      await page.waitForTimeout(300);
      continue;
    }
    await call(page, 'warp', 5);
    await page.waitForTimeout(80);
  }
  throw new Error('no seek-and-find thing came');
}

test('where a traveller goes: one big picture everywhere, a simple word, nothing over the top row', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  await ready(page);
  await page.locator('[data-cam="side"]').tap();
  await toStation(page);
  await expect(page.locator('.bubble:not([hidden])')).toBeVisible();
  const dest = (await state(page)).bubble!;
  // The bubble shows the place's picture, the same as in the row of worlds.
  const picture = await page
    .locator('.bubble svg')
    .first()
    .evaluate((e) => e.outerHTML);
  expect(picture).toContain(`wp-${dest}`);
  expect(overlaps(await boxes(page, ['.bubble']), await boxes(page, TOP))).toEqual([]);
  // On board: the badge has the same picture, and the voice says where to, simply.
  await page.locator('.doorbtn[data-door="open"]').tap({ force: true });
  await expect(page.locator(`.rider[data-dest="${dest}"]`)).toBeVisible({ timeout: 30_000 });
  expect(await page.locator(`.rider[data-dest="${dest}"] .want svg`).evaluate((e) => e.outerHTML)).toBe(
    picture,
  );
  await expect.poll(() => said(page), { timeout: 15_000 }).toContain(DEST_WORD[dest]);
  // Two travellers and the seek-and-find's cloud: none of them covers the worlds, the album or the depot.
  await expect(page.locator('.doorbtn[data-door="close"]')).toBeVisible({ timeout: 40_000 });
  await page.locator('.doorbtn[data-door="close"]').tap({ force: true });
  // A tap on the badge says it again (other words came in between).
  await expect.poll(() => said(page), { timeout: 10_000 }).toContain('Doors closing');
  const before = (await said(page)).filter((t) => t === DEST_WORD[dest]).length;
  await page.locator(`.rider[data-dest="${dest}"]`).tap();
  await expect
    .poll(async () => (await said(page)).filter((t) => t === DEST_WORD[dest]).length, { timeout: 10_000 })
    .toBe(before + 1);

  await call(page, 'seekSoon');
  await untilSeek(page);
  await expect(page.locator('.seek:not([hidden])')).toBeVisible();
  // (Two travellers: a second one gets on only now and then, so ask until one does.)
  const other = (await state(page)).riders.some((r) => r.dest === 'desert') ? 'jungle' : 'desert';
  for (let i = 0; i < 30 && (await state(page)).riders.length < 2; i++) await call(page, 'rideTo', other);
  await expect(page.locator('.rider')).toHaveCount(2);
  // (Once the badges have stopped hopping in.)
  await page.waitForTimeout(1500);
  const mine = await boxes(page, ['.rider', '.rider .want', '.seek .cloud', '.seek .find']);
  expect(mine.length).toBeGreaterThanOrEqual(6);
  expect(overlaps(mine, await boxes(page, TOP))).toEqual([]);
  expect(errors).toEqual([]);
});

test('the seek-and-find: look for this, where to look, a ring and a finger, the camera shows it', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?e2e&mode=trip&nosw&seed=31&world=meadow');
  await ready(page);
  await call(page, 'setFeature', 'passengers', false);
  // The side view, from which the thing would be out of sight.
  await page.locator('[data-cam="side"]').tap();
  await call(page, 'seekSoon');
  await untilSeek(page);
  // A magnifying glass by the picture: look for this.
  await expect(page.locator('.seek:not([hidden]) .find svg')).toBeVisible();
  // A tap on the cloud: the voice says what to find and an arrow shows the way.
  await page.locator('.seek').dispatchEvent('pointerdown');
  await expect.poll(async () => (await state(page)).seek?.pointing).toBe(true);
  expect((await state(page)).seekAsked).toBe(1);
  await expect.poll(() => said(page), { timeout: 10_000 }).toContain('Find the tractor!');
  await expect(page.locator('.seek-arrow:not([hidden])')).toBeVisible();

  // As it comes near, the camera glides out to show it, though the side view could not.
  let s = await state(page);
  for (let i = 0; i < 300 && !(s.view === 'seek' && s.seek?.onScreen && s.seek.marked); i++) {
    await call(page, 'warp', s.seek && s.seek.ahead < 95 ? 1.5 : 5);
    await page.waitForTimeout(80);
    s = await state(page);
  }
  expect(s.view).toBe('seek');
  expect(s.cam).toBe('side');
  expect(s.seek).toMatchObject({ onScreen: true, marked: true });
  await expect(page.locator('.seek-mark:not([hidden])')).toBeVisible();
  // Not tapped for a few seconds: a finger shows how.
  await expect.poll(async () => (await state(page)).seek?.hand, { timeout: 8000 }).toBe(true);
  await expect(page.locator('.seek-mark.hint .hand svg')).toBeVisible();
  // Found: the camera glides back to the side view.
  expect(await call(page, 'tapSeek')).toBe(true);
  await expect(page.locator('.seek-mark')).toBeHidden();
  await expect.poll(async () => (await state(page)).view, { timeout: 10_000 }).toBe('side');
  expect(errors).toEqual([]);
});

test('with a controller, the bottom button asks the cloud when there is nothing else to press', async ({
  page,
}) => {
  await page.addInitScript(fakePad, 'Xbox Wireless Controller');
  await page.goto('./?e2e&mode=trip&nosw&seed=31&world=meadow');
  await ready(page);
  await connectPad(page);
  await call(page, 'setFeature', 'passengers', false);
  // From the side view the thing is out of sight when it comes: nothing to press yet.
  await call(page, 'camera', 'side');
  await call(page, 'seekSoon');
  await untilSeek(page);
  expect((await state(page)).thingFocus).toBeNull();
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).seekAsked).toBe(1);
  await expect.poll(() => said(page), { timeout: 10_000 }).toContain('Find the tractor!');
  // In sight, the controller's ring goes onto it.
  let s = await state(page);
  for (let i = 0; i < 300 && s.thingFocus !== 'tractor'; i++) {
    await call(page, 'warp', 2);
    await page.waitForTimeout(80);
    s = await state(page);
  }
  expect(s.thingFocus).toBe('tractor');
});
