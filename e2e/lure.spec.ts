import { expect, test, type Page } from '@playwright/test';
import { connectPad, fakePad, PAD, press, setButtons } from './fakePad';

/*
 * Luring into other worlds (the preview, core/lure.ts): a peek behind a
 * junction button, a friend from the favourite world riding to a world the
 * child seldom visits, the gap a traveller will fill shown in their bubble,
 * and the favourite world growing. Each has its own switch in the parent
 * menu, which a controller can reach too.
 */

interface State {
  world: string;
  phase: string;
  doorPrompt: string | null;
  junctionVisible: boolean;
  choice: string;
  stationAhead: number | null;
  riders: { id: number; dest: string; friend: string | null; gift: string | null }[];
  bubble: string | null;
  bubbleGap: string | null;
  favourite: string | null;
  peeking: string[];
  waitingAhead: string | null;
  friendsHappy: number;
  grown: string[];
  stickers: string[];
  stickersGiven: number;
  menuOpen: boolean;
  features: Record<string, boolean>;
}
interface Debug {
  __metro: {
    state: State;
    warp(m: number): void;
    choose(b: 'straight' | 'turn'): void;
    turnWorld(): string | null;
    addStickers(ids: string[]): void;
    setWorldStations(c: Record<string, number>): void;
    friendSoon(): void;
    setFeature(k: string, on: boolean): void;
    voicePlayed(): { text: string }[];
  };
}

type Api = Debug['__metro'];
const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
/** Call one of the game's test helpers. */
const call = <K extends Exclude<keyof Api, 'state'>>(page: Page, name: K, ...args: Parameters<Api[K]>) =>
  page.evaluate(([n, a]) => ((window as unknown as Debug).__metro[n] as (...x: unknown[]) => unknown)(...a), [
    name,
    args,
  ] as const);
const ready = (page: Page) =>
  page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);
const tapDoor = (page: Page) => page.locator('.doorbtn').tap({ force: true });

/** On to the next station with the open-doors button showing (through any stop on the way). */
async function toStation(page: Page, stopAt: (s: State) => boolean = () => true): Promise<State> {
  for (let i = 0; i < 600; i++) {
    const s = await state(page);
    if (s.doorPrompt === 'open' && stopAt(s)) return s;
    if (s.doorPrompt) {
      await tapDoor(page);
      await page.waitForTimeout(300);
      continue;
    }
    if (s.phase === 'none' && (s.stationAhead === null || s.stationAhead > 70))
      await call(page, 'warp', s.stationAhead === null ? 25 : s.stationAhead - 60);
    await page.waitForTimeout(120);
  }
  throw new Error('no such station');
}

test('a peek behind the junction button, a gap in the bubble, a friend who hops for joy', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  await ready(page);
  await page.locator('[data-cam="side"]').tap();

  // The peek: a junction into another world shows a little window into it behind its button.
  let s = await state(page);
  for (let i = 0; i < 300 && !(s.junctionVisible && s.peeking.length); i++) {
    if (s.doorPrompt) await tapDoor(page);
    await call(page, 'warp', 5);
    await page.waitForTimeout(40);
    s = await state(page);
  }
  expect(s.peeking.length).toBeGreaterThan(0);
  const other = s.peeking[0]!;
  expect(other).not.toBe(s.world);
  const peek = page.locator(`.junction-peek[data-world="${other}"]:not([hidden])`);
  await expect(peek).toBeVisible();
  await expect(peek.locator('.thing svg')).toBeVisible();
  // A tap on the window picks that way, as its button would.
  const side = (await peek.getAttribute('class'))!.includes('left') ? 'left' : 'right';
  await peek.tap({ force: true });
  await expect(page.locator(`.junction.${side}.sel[data-world="${other}"]`)).toBeVisible();

  // The favourite world: the mountains. A friend waits at the next station built.
  await call(page, 'setWorldStations', { mountains: 9, meadow: 2 });
  await call(page, 'friendSoon');
  expect((await state(page)).favourite).toBe('mountains');

  // A full meadow page: travellers rather want worlds with gaps, and their bubble shows the gap.
  await call(page, 'addStickers', ['cow', 'sheep', 'duck', 'windmill']);
  s = await toStation(page, (st) => st.bubble !== null || st.waitingAhead !== 'traveller');
  // (Unless they want to go to the full meadow after all: then there is no gap to show.)
  if (s.bubble && s.bubble !== 'meadow') {
    expect(s.bubbleGap).not.toBeNull();
    await expect(page.locator('.bubble .gap svg')).toBeVisible();
  }

  // The friend: a snowman from the mountains with a backpack, off to a world seldom seen.
  // (Travellers already aboard leave first, so it has room.)
  for (let i = 0; i < 600; i++) {
    s = await state(page);
    if (s.doorPrompt === 'open' && s.waitingAhead === 'snowman') break;
    if (s.waitingAhead === 'snowman' && !s.doorPrompt && s.riders.length) {
      await call(page, 'setFeature', 'passengers', false);
      await call(page, 'setFeature', 'passengers', true);
    }
    if (s.doorPrompt) {
      await tapDoor(page);
      await page.waitForTimeout(300);
      continue;
    }
    if (s.phase === 'none' && (s.stationAhead === null || s.stationAhead > 70))
      await call(page, 'warp', s.stationAhead === null ? 25 : s.stationAhead - 60);
    await page.waitForTimeout(120);
  }
  expect(s.waitingAhead).toBe('snowman');
  await expect(page.locator('.bubble:not([hidden])')).toBeVisible();
  await tapDoor(page);
  await expect
    .poll(async () => (await state(page)).riders.find((r) => r.friend === 'snowman'), { timeout: 30_000 })
    .toBeTruthy();
  const friend = (await state(page)).riders.find((r) => r.friend === 'snowman')!;
  expect(friend.dest).not.toBe('mountains');
  // Its badge (once it has walked in) shows the snowman, not a traveller.
  await expect(page.locator(`.rider[data-friend="snowman"][data-dest="${friend.dest}"]`)).toBeVisible({
    timeout: 30_000,
  });

  // Into its world, and at the next station there it hops for joy: "Hooray!" and a sticker.
  let taken = false;
  for (let i = 0; i < 600; i++) {
    s = await state(page);
    if (taken && s.world === friend.dest) break;
    if (s.doorPrompt) {
      await tapDoor(page);
      await page.waitForTimeout(300);
      continue;
    }
    const button = page.locator(`.junction[data-world="${friend.dest}"]:not([hidden])`);
    if (s.junctionVisible && (await button.count())) {
      await button.tap({ force: true });
      taken = true;
    }
    await call(page, 'warp', s.junctionVisible ? 4 : 12);
    await page.waitForTimeout(60);
  }
  expect((await state(page)).world).toBe(friend.dest);
  await toStation(page);
  const before = (await state(page)).stickersGiven;
  await tapDoor(page);
  await expect.poll(async () => (await state(page)).friendsHappy, { timeout: 30_000 }).toBe(1);
  await expect
    .poll(async () => ((await call(page, 'voicePlayed')) as { text: string }[]).map((p) => p.text), {
      timeout: 10_000,
    })
    .toContain('Hooray!');
  // Its sticker flies into the album (one the child may have already, if its page was full).
  await expect.poll(async () => (await state(page)).stickersGiven, { timeout: 15_000 }).toBe(before + 1);
  expect(errors).toEqual([]);
});

test('the favourite world grows; each pull has its own switch in the parent menu', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('./?e2e&mode=trip&nosw&seed=11&world=mountains');
  await ready(page);
  await call(page, 'setWorldStations', { mountains: 25 });
  await call(page, 'setFeature', 'passengers', false);
  // New pieces of the mountains get sledging children, a snow blower and northern lights.
  const ride = async (until: (s: State) => boolean) => {
    for (let i = 0; i < 120; i++) {
      const s = await state(page);
      if (until(s)) return s;
      if (s.doorPrompt) await tapDoor(page);
      const w = await call(page, 'turnWorld');
      await call(page, 'choose', w === 'mountains' ? 'turn' : 'straight');
      await call(page, 'warp', 30);
      await page.waitForTimeout(100);
    }
    return state(page);
  };
  const s = await ride((st) => ['sledges', 'snowBlower', 'aurora'].every((k) => st.grown.includes(k)));
  expect(s.grown).toEqual(expect.arrayContaining(['sledges', 'snowBlower', 'aurora']));

  // The parent switches all four off; the switches stay after a reload.
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 6000 });
  await expect(page.locator('.parent .lure h3')).toBeVisible();
  for (const k of ['peek', 'friend', 'pull', 'grow']) {
    const off = page.locator(`.parent [data-act="feature"][data-k="${k}"][data-v="off"]`);
    await off.click();
    await expect(off).toHaveAttribute('aria-pressed', 'true');
  }
  await page.locator('.parent [data-act="close"]').click();
  await page.reload();
  await ready(page);
  const f = (await state(page)).features;
  expect([f.peek, f.friend, f.pull, f.grow]).toEqual([false, false, false, false]);
  // Nothing grows any more, and no window peeks behind a junction button.
  const after = await ride((st) => st.junctionVisible);
  expect(after.grown).toEqual([]);
  expect(after.peeking).toEqual([]);
  await expect(page.locator('.junction-peek:not([hidden])')).toHaveCount(0);
});

test('a controller reaches the luring switches in the parent menu', async ({ page }) => {
  await page.addInitScript(fakePad, 'Xbox Wireless Controller');
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await ready(page);
  await connectPad(page);
  await setButtons(page, [PAD.view, PAD.menu], true);
  await expect.poll(async () => (await state(page)).menuOpen, { timeout: 10_000 }).toBe(true);
  await setButtons(page, [PAD.view, PAD.menu], false);
  // Down to the peek's switch, across to "off", press.
  let found = false;
  for (let i = 0; i < 40 && !found; i++) {
    await press(page, PAD.down);
    const f = await page.evaluate(() => {
      const e = document.querySelector('.pad-focus') as HTMLElement | null;
      return e ? { ...e.dataset } : null;
    });
    if (f?.act === 'feature' && f.k === 'peek') {
      await press(page, PAD.right);
      found = await page.evaluate(
        () => (document.querySelector('.pad-focus') as HTMLElement | null)?.dataset.v === 'off',
      );
    }
  }
  expect(found).toBe(true);
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).features.peek).toBe(false);
  await press(page, PAD.east);
  await expect.poll(async () => (await state(page)).menuOpen).toBe(false);
});
