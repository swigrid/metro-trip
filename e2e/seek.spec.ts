import { expect, test, type Page } from '@playwright/test';
import { connectPad, fakePad, PAD, press } from './fakePad';

/*
 * The seek-and-find and the worlds that open one by one: a bubble shows what
 * is coming along the line, a tap on it gives its sticker, one that goes by
 * untapped does nothing; a new game has three worlds and every few stations
 * one more opens. The parent can switch both off. And all of it with a
 * controller too.
 */

interface State {
  s: number;
  phase: string;
  doorPrompt: string | null;
  seek: { kind: string; found: boolean; ahead: number; onScreen: boolean } | null;
  seeksFound: number;
  stickers: string[];
  openWorlds: string[];
  stationsServed: number;
  worldsOpened: number;
  thingFocus: string | null;
  stationAhead: number | null;
  features: { seek: boolean; unlockWorlds: boolean };
}
interface Debug {
  __metro: {
    state: State;
    warp(m: number): void;
    seekSoon(): void;
    tapSeek(): boolean;
    setStations(n: number): void;
    setFeature(k: string, on: boolean): void;
    voicePlayed(): { text: string; at: number }[];
  };
}
const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const warp = (page: Page, m: number) => page.evaluate((d) => (window as unknown as Debug).__metro.warp(d), m);
const seekSoon = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.seekSoon());
const tapSeek = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.tapSeek());
const setStations = (page: Page, n: number) =>
  page.evaluate((k) => (window as unknown as Debug).__metro.setStations(k), n);
const said = (page: Page) =>
  page.evaluate(() => (window as unknown as Debug).__metro.voicePlayed().map((p) => p.text));

/** Call for the next thing and ride up until it is in sight, close ahead. */
async function nextSeek(page: Page): Promise<NonNullable<State['seek']>> {
  for (let i = 0; i < 300; i++) {
    const st = await state(page);
    if (st.doorPrompt) {
      await page.locator('.doorbtn:not([hidden])').tap({ force: true });
      await page.waitForTimeout(300);
      continue;
    }
    if (!st.seek) await seekSoon(page);
    else if (st.seek.ahead > 70) await warp(page, 10);
    else if (st.seek.onScreen && st.seek.ahead < 45) return st.seek;
    await page.waitForTimeout(150);
  }
  throw new Error('no seek-and-find thing came');
}

test('seek-and-find: tap the thing for its sticker; one that goes by does nothing', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?e2e&mode=trip&nosw&seed=31&world=meadow');
  await page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
  await page.locator('[data-cam="chase"]').tap();
  const seek = await nextSeek(page);
  expect(seek.kind).toBe('tractor');
  // Its picture in a cloud at the top.
  await expect(page.locator('.seek:not([hidden]) .cloud svg')).toBeVisible();
  expect(await tapSeek(page)).toBe(true);
  await expect(page.locator('.fly-sticker')).toBeVisible();
  await expect.poll(async () => (await state(page)).stickers).toContain('tractor');
  await expect.poll(() => said(page), { timeout: 10_000 }).toContain('A tractor');
  await expect(page.locator('.seek')).toBeHidden({ timeout: 5000 });
  expect((await state(page)).seeksFound).toBe(1);

  // The next one goes by untapped: the cloud fades, no sticker, nothing else.
  // (The train has to ride past it; on a slow software-rendered runner the game clock runs behind.)
  await expect.poll(async () => (await state(page)).seek, { timeout: 60_000 }).toBeNull();
  const stickers = (await state(page)).stickers.length;
  await nextSeek(page);
  await warp(page, 120);
  await expect.poll(async () => (await state(page)).seek, { timeout: 40_000 }).toBeNull();
  await expect(page.locator('.seek')).toBeHidden({ timeout: 5000 });
  expect((await state(page)).stickers.length).toBe(stickers);
  expect((await state(page)).seeksFound).toBe(1);
  expect(errors).toEqual([]);
});

test('a new game has three worlds; every few stations one more opens, and stays', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  await page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
  let st = await state(page);
  // (The Christmas world off the mountains is open with its own switch, not by riding.)
  expect(st.openWorlds).toEqual(['meadow', 'mountains', 'sea', 'christmas']);
  await expect(page.locator('.world.locked')).toHaveCount(5);
  // Three stations already: the next one opens the city.
  await setStations(page, 3);
  await page.locator('[data-cam="side"]').tap();
  for (let i = 0; i < 300 && !(await state(page)).doorPrompt; i++) {
    st = await state(page);
    if (st.phase === 'none' && st.stationAhead !== null && st.stationAhead > 70)
      await warp(page, st.stationAhead - 60);
    await page.waitForTimeout(150);
  }
  await page.locator('.doorbtn[data-door="open"]').tap({ force: true });
  await expect.poll(async () => (await state(page)).openWorlds).toContain('city');
  await expect(page.locator('.world.opened')).toHaveCount(1);
  await expect(page.locator('.world.locked')).toHaveCount(4);
  await expect.poll(() => said(page), { timeout: 10_000 }).toContain('City at night');
  await page.reload();
  await page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
  expect((await state(page)).openWorlds).toEqual(['meadow', 'mountains', 'sea', 'city', 'christmas']);

  // The parent switches the opening off: every world at once; and the seek-and-find off: none comes.
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 6000 });
  await page.locator('[data-act="feature"][data-k="unlockWorlds"][data-v="off"]').click();
  await page.locator('[data-act="feature"][data-k="seek"][data-v="off"]').click();
  await page.locator('.parent [data-act="close"]').click();
  st = await state(page);
  expect(st.openWorlds).toHaveLength(9);
  expect(st.features).toMatchObject({ seek: false, unlockWorlds: false });
  await expect(page.locator('.world.locked')).toHaveCount(0);
  await seekSoon(page);
  await page.waitForTimeout(3000);
  expect((await state(page)).seek).toBeNull();
});

test('seek-and-find with a controller: the focus jumps onto the thing, the bottom button taps it', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'ipad-webkit');
  test.setTimeout(150_000);
  await page.addInitScript(fakePad, 'Xbox Wireless Controller');
  await page.goto('./?e2e&mode=trip&nosw&seed=31&world=meadow');
  await page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
  await connectPad(page);
  await nextSeek(page);
  await expect.poll(async () => (await state(page)).thingFocus).toBe('tractor');
  await expect(page.locator('.thing-focus')).toBeVisible();
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).seeksFound).toBe(1);
  await expect.poll(async () => (await state(page)).stickers).toContain('tractor');
});
