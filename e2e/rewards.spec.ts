import { expect, test, type Page } from '@playwright/test';

/*
 * Travellers, stickers, the album and the depot, tap by tap: a traveller gets
 * on with a bubble showing the place they want to go to ("To the sea!"), the
 * child takes the junction with the same picture, the traveller gets off there,
 * waves and gives a sticker: the second in the album, which brings the first
 * special train (that of the sticker's page), and the child rides it.
 * Everything survives a reload, and the parent can switch the travellers off.
 */

interface State {
  s: number;
  world: string;
  phase: string;
  doorPrompt: string | null;
  junctionVisible: boolean;
  train: string;
  riders: { id: number; dest: string }[];
  bubble: string | null;
  stickers: string[];
  trainsUnlocked: string[];
  newTrains: string[];
  albumOpen: boolean;
  depotOpen: boolean;
  stickersGiven: number;
  celebrations: number;
  features: { passengers: boolean };
  stationAhead: number | null;
}
interface Debug {
  __metro: {
    state: State;
    warp(m: number): void;
    addStickers(ids: string[]): void;
    turnWorld(): string | null;
    voicePlayed(): { text: string; at: number }[];
  };
}

/** Album pages: four stickers travellers give, then the seek-and-find one. */
const PAGES: Record<string, string[]> = {
  meadow: ['cow', 'sheep', 'duck', 'windmill', 'tractor'],
  mountains: ['snowman', 'chalet', 'deer', 'fir', 'eagle'],
  sea: ['lighthouse', 'boat', 'crab', 'seagull', 'dolphin'],
  city: ['house', 'car', 'fireworks', 'crossing', 'helicopter'],
  desert: ['camel', 'cactus', 'pyramid', 'palm', 'jeep'],
  jungle: ['monkey', 'parrot', 'frog', 'flower', 'elephant'],
  harbor: ['ship', 'tug', 'crane', 'container', 'seaplane'],
  rainbow: ['rainbow', 'umbrella', 'cloud', 'balloon', 'butterfly'],
};
const PAGE_TRAIN: Record<string, string> = {
  meadow: 'tram',
  mountains: 'plough',
  sea: 'steam-seaside',
  city: 'night',
  desert: 'steam-gold',
  jungle: 'steam-jungle',
  harbor: 'steam-harbour',
  rainbow: 'rainbow',
};

/** What the voice says when a traveller gets on (see DEST in audio/phrases.ts). */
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

const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const warp = (page: Page, m: number) => page.evaluate((d) => (window as unknown as Debug).__metro.warp(d), m);
const said = (page: Page) =>
  page.evaluate(() => (window as unknown as Debug).__metro.voicePlayed().map((p) => p.text));

/** Jump to just before the next station and wait until the open-doors button shows. */
async function toStation(page: Page): Promise<void> {
  for (let i = 0; i < 300; i++) {
    const st = await state(page);
    if (st.doorPrompt === 'open') return;
    if (st.phase === 'none' && st.stationAhead !== null && st.stationAhead > 70)
      await warp(page, st.stationAhead - 60);
    await page.waitForTimeout(200);
  }
  throw new Error('no station');
}

/** Tap the door button through a whole stop (open, everyone in, close). */
async function throughStation(page: Page): Promise<void> {
  await page.locator('.doorbtn[data-door="open"]').tap({ force: true });
  await expect(page.locator('.doorbtn[data-door="close"]')).toBeVisible({ timeout: 40_000 });
  await page.locator('.doorbtn[data-door="close"]').tap({ force: true });
  await expect.poll(async () => (await state(page)).phase, { timeout: 15_000 }).toBe('none');
}

test('a traveller rides to their world and gives a sticker; two stickers unlock a train', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  await page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
  // A new game: an empty album, no special trains, travellers on.
  let st = await state(page);
  expect(st).toMatchObject({ stickers: [], trainsUnlocked: [], riders: [], features: { passengers: true } });
  await expect(page.locator('.album-btn')).toBeVisible();
  await page.locator('[data-cam="side"]').tap();

  // At the first station a traveller waits with a bubble showing the world they want to go to.
  await toStation(page);
  await expect(page.locator('.bubble:not([hidden])')).toBeVisible();
  st = await state(page);
  const dest = st.bubble!;
  expect(dest).toBeTruthy();
  expect(dest).not.toBe(st.world);
  const box = (await page.locator('.bubble').boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x).toBeGreaterThan(-box.width / 2);
  expect(box.x + box.width).toBeLessThan(vp.width + box.width / 2);
  expect(box.y).toBeGreaterThan(-10);

  // The doors open, the traveller gets on: the bubble flies up to the traveller's badge.
  await page.locator('.doorbtn[data-door="open"]').tap({ force: true });
  await expect(page.locator(`.rider[data-dest="${dest}"]`)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.bubble')).toBeHidden({ timeout: 10_000 });
  expect((await state(page)).riders).toMatchObject([{ id: 1, dest }]);
  await expect(page.locator('.doorbtn[data-door="close"]')).toBeVisible({ timeout: 40_000 });
  await page.locator('.doorbtn[data-door="close"]').tap({ force: true });

  // The voice says where they go, simply.
  await expect.poll(() => said(page), { timeout: 15_000 }).toContain(DEST_WORD[dest]);
  // One sticker in the album already (that page's seek-and-find one): the traveller brings the second.
  await page.evaluate((ids) => (window as unknown as Debug).__metro.addStickers(ids), [PAGES[dest]![4]!]);

  // Ride on until a junction leads into the traveller's world, and take it.
  let taken = false;
  for (let i = 0; i < 400 && !taken; i++) {
    st = await state(page);
    if (st.doorPrompt) {
      await throughStation(page);
      continue;
    }
    if (st.junctionVisible) {
      const button = page.locator(`.junction[data-world="${dest}"]:not([hidden])`);
      if (await button.count()) {
        // The same picture as in the traveller's badge.
        const want = await page.locator(`.rider[data-dest="${dest}"] .want`).innerHTML();
        expect(await button.locator('> svg').evaluate((e) => e.outerHTML)).toBe(want);
        await button.tap({ force: true });
        // The traveller is happy about it.
        await expect(page.locator(`.rider[data-dest="${dest}"].cheer`)).toBeVisible();
        taken = true;
        break;
      }
    }
    await warp(page, st.junctionVisible ? 4 : 10);
    await page.waitForTimeout(60);
  }
  expect(taken, 'a junction into the traveller’s world').toBe(true);
  await expect
    .poll(
      async () => {
        await warp(page, 4);
        return (await state(page)).world;
      },
      { timeout: 30_000 },
    )
    .toBe(dest);
  await expect(page.locator(`.rider[data-dest="${dest}"].here`)).toBeVisible();

  // The next station in that world: the traveller gets off, waves, says thank you, gives the sticker.
  await toStation(page);
  await page.locator('.doorbtn[data-door="open"]').tap({ force: true });
  await expect(page.locator('.fly-sticker')).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => (await state(page)).stickersGiven, { timeout: 15_000 }).toBe(1);
  st = await state(page);
  // (Somebody else waiting there may get on in their place.)
  expect(st.riders.map((r) => r.id)).not.toContain(1);
  expect(st.stickers).toHaveLength(2);
  expect(st.stickers).toContain(PAGES[dest]![4]!);
  await expect.poll(() => said(page), { timeout: 10_000 }).toContain('Thank you!');

  // Two stickers: a celebration, and the special train of the sticker's page waits new in the depot.
  const special = PAGE_TRAIN[dest]!;
  await expect(page.locator('.celebrate')).toBeVisible();
  st = await state(page);
  expect(st).toMatchObject({ celebrations: 1, trainsUnlocked: [special], newTrains: [special] });
  await expect(page.locator('.celebrate')).toBeHidden({ timeout: 10_000 });
  await expect(page.locator('.train-btn.has-new')).toBeVisible();
  await expect(page.locator('.doorbtn[data-door="close"]')).toBeVisible({ timeout: 40_000 });
  await page.locator('.doorbtn[data-door="close"]').tap({ force: true });

  // The album: two stickers on the traveller's page, and its train unlocked.
  await page.locator('.album-btn').tap();
  await expect(page.locator('.album')).toBeVisible();
  await page.locator(`.album-tab[data-world="${dest}"]`).tap();
  await expect(page.locator('.album-slot.has')).toHaveCount(2);
  await expect(page.locator('.album-train:not(.locked)')).toBeVisible();
  await page.locator('.album-tab[data-world="rainbow"]').tap();
  await expect(page.locator('.album-slot.empty')).toHaveCount(5);
  await page.locator('.album-close').tap();
  await expect(page.locator('.album')).toBeHidden();

  // The depot: the new train glows, the child picks it and rides it.
  await page.locator('.train-btn').tap();
  await expect(page.locator(`.pick.fresh[data-train="${special}"]`)).toBeVisible();
  // Nine special trains, one of them unlocked now.
  await expect(page.locator('.pick.locked')).toHaveCount(8);
  await page.locator(`.pick[data-train="${special}"]`).tap();
  await expect.poll(async () => (await state(page)).train).toBe(special);
  await expect(page.locator('.train-btn.has-new')).toHaveCount(0);

  // Everything is still there after a restart.
  await page.reload();
  await page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
  st = await state(page);
  expect(st.stickers).toHaveLength(2);
  expect(st).toMatchObject({ trainsUnlocked: [special], newTrains: [], train: special });
  expect(errors).toEqual([]);
});

test('the parent switches the travellers off (and on) in the parent menu', async ({ page }) => {
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  await page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
  // Hold the corner for three seconds.
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 6000 });
  const off = page.locator('[data-act="feature"][data-k="passengers"][data-v="off"]');
  await off.click();
  await expect(off).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.parent [data-act="close"]').click();
  expect((await state(page)).features.passengers).toBe(false);

  // No traveller gets on at a station now.
  await page.locator('[data-cam="side"]').tap();
  await toStation(page);
  await page.waitForTimeout(800);
  await expect(page.locator('.bubble')).toBeHidden();
  expect((await state(page)).bubble).toBeNull();
  await page.locator('.doorbtn[data-door="open"]').tap({ force: true });
  await page.waitForTimeout(3000);
  expect((await state(page)).riders).toEqual([]);

  // The switch is remembered.
  await page.reload();
  await page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
  expect((await state(page)).features.passengers).toBe(false);
});
