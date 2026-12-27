import { expect, test, type Page } from '@playwright/test';
import { autoDoors } from './autoDoors';

interface MetroState {
  s: number;
  speed: number;
  world: string;
  junctionsPassed: number;
  junctionVisible: boolean;
  choice: string;
  drawCalls: number;
}

const state = (page: Page) =>
  page.evaluate(() => (window as unknown as { __metro: { state: MetroState } }).__metro.state);

// These tests ride along; at a station someone has to tap the doors (see station.spec.ts).
test.beforeEach(async ({ page }) => {
  await page.addInitScript(autoDoors);
});

test('rides on its own for 60 s and takes a junction into a new world', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  const started = Date.now();
  await page.goto('./?e2e&mode=trip&nosw&seed=7');
  await expect(page.locator('canvas')).toBeVisible();
  // No letters for the child: every control is a pictogram.
  await expect(page.locator('.hud')).toHaveText('');

  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);

  // Wait for the pulsing junction buttons and tap the other world.
  const other = page.locator('.junction:not(.sel)');
  await other.first().waitFor({ state: 'visible', timeout: 60_000 });
  // The buttons pulse forever, so skip Playwright's "stable element" wait.
  await other.first().tap({ force: true });
  await expect.poll(async () => (await state(page)).choice).toBe('turn');

  await expect
    .poll(async () => (await state(page)).junctionsPassed, { timeout: 60_000 })
    .toBeGreaterThanOrEqual(1);
  expect((await state(page)).world).not.toBe('meadow');
  await expect(page.locator('.world.on')).toHaveCount(2);

  // Keep riding until a full minute has passed; the train must keep moving.
  const before = (await state(page)).s;
  const left = 60_000 - (Date.now() - started);
  if (left > 0) await page.waitForTimeout(left);
  const after = await state(page);
  expect(after.s).toBeGreaterThan(before);
  expect(after.drawCalls).toBeGreaterThan(0);

  expect(errors).toEqual([]);
});

test('stop button holds the train and it continues by itself', async ({ page }) => {
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  await page.locator('.stopgo').tap();
  await expect(page.locator('.stopgo.go')).toBeVisible();
  await expect.poll(async () => (await state(page)).speed, { timeout: 20_000 }).toBeLessThan(0.1);
  // Resumes on its own after a short wait.
  await expect(page.locator('.stopgo.stop')).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => (await state(page)).speed, { timeout: 20_000 }).toBeGreaterThan(1);
});

test('camera buttons switch views', async ({ page }) => {
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  for (const cam of ['side', 'cab', 'bird', 'chase']) {
    await page.locator(`[data-cam="${cam}"]`).tap();
    await expect(page.locator(`[data-cam="${cam}"]`)).toHaveAttribute('aria-pressed', 'true');
  }
});

test('is installable and works offline (manifest + service worker)', async ({ page, request }) => {
  const manifest = await (await request.get('./manifest.webmanifest')).json();
  expect(manifest.display).toBe('fullscreen');
  expect(manifest.orientation).toBe('landscape');
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  const sw = await request.get('./sw.js');
  expect(sw.ok()).toBe(true);
  const body = await sw.text();
  expect(body).toContain('index.html');
  await page.goto('./?e2e&mode=trip');
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
});

type Debug = { __metro: { warp(m: number): void; endDay(): void } };
const endDay = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.endDay());
const warp = (page: Page, m: number) => page.evaluate((d) => (window as unknown as Debug).__metro.warp(d), m);

test('train picker changes the train and remembers it', async ({ page }) => {
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await page.locator('.train-btn').tap();
  await expect(page.locator('.picker')).toBeVisible();
  await page.locator('.pick[data-train="red"]').tap();
  await expect(page.locator('.picker')).toBeHidden();
  await expect
    .poll(async () => (await state(page)) as unknown as { train: string })
    .toMatchObject({ train: 'red' });
  await page.reload();
  await expect.poll(async () => ((await state(page)) as unknown as { train: string }).train).toBe('red');
});

/**
 * The trains' pictures (the train button, the depot, the album) and the clips
 * that cut their bands and aprons to the shape of the train: no clip id twice
 * on the page, every picture clipped by the clip inside it.
 */
const trainClips = (page: Page) =>
  page.evaluate(() => {
    const pics = [
      ...document.querySelectorAll('.train-btn svg, .pick > svg, .album-train svg, .ws-picture svg'),
    ];
    const ids = pics.flatMap((p) => [...p.querySelectorAll('clipPath')].map((c) => c.id));
    const twice = ids.filter((id) => document.querySelectorAll(`[id="${id}"]`).length !== 1);
    const elsewhere = pics.flatMap((p) =>
      [...p.querySelectorAll('[clip-path]')]
        .map((e) => /url\(#(.+)\)/.exec(e.getAttribute('clip-path') ?? '')?.[1] ?? '')
        .filter((id) => !p.contains(document.getElementById(id))),
    );
    return { count: ids.length, twice, elsewhere };
  });

test('every train picture has its own clip, also in the album while the depot is closed', async ({
  page,
}) => {
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await page.locator('.train-btn').tap();
  await expect(page.locator('.picker')).toBeVisible();
  await page.locator('.pick[data-train="green"]').tap();
  await expect(page.locator('.picker')).toBeHidden();
  await page.locator('.album-btn').dispatchEvent('pointerdown');
  // The meadow's page waits for the tram, a metro picture with a clip, like the depot's.
  await expect(page.locator('.album-train svg')).toBeVisible();
  const clips = await trainClips(page);
  expect(clips.count).toBeGreaterThan(8);
  expect(clips.twice).toEqual([]);
  expect(clips.elsewhere).toEqual([]);
});

test('steam trains: picked like the metro, they smoke, whistle and need no wire', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  type Steam = { train: string; electric: boolean; smoke: number; horns: number; speed: number };
  const steam = async () => (await state(page)) as unknown as Steam;
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await page.locator('.train-btn').tap();
  // Four metro trains and four steam trains, all as pictograms (and nine special ones, still locked).
  await expect(page.locator('.pick.metro:not(.locked)')).toHaveCount(4);
  await expect(page.locator('.pick.steam:not(.locked)')).toHaveCount(4);
  await expect(page.locator('.pick.locked')).toHaveCount(9);
  await expect(page.locator('.picker')).toHaveText('');
  await page.locator('.pick[data-train="steam-red"]').tap();
  await expect(page.locator('.picker')).toBeHidden();
  await expect.poll(async () => (await steam()).train).toBe('steam-red');
  expect((await steam()).electric).toBe(false);
  await expect(page.locator('.horn[data-kind="steam"]')).toBeVisible();
  // Smoke rises from the chimney, more of it once the train is running.
  await expect.poll(async () => (await steam()).smoke, { timeout: 10_000 }).toBeGreaterThan(3);
  await expect.poll(async () => (await steam()).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  await expect.poll(async () => (await steam()).smoke, { timeout: 10_000 }).toBeGreaterThan(10);
  const horns = (await steam()).horns;
  await page.waitForTimeout(400);
  await page.locator('.horn').tap();
  expect((await steam()).horns).toBe(horns + 1);
  // Riding on keeps working (no pantograph, no sparks needed).
  const s0 = (await state(page)).s;
  await page.waitForTimeout(3000);
  expect((await state(page)).s).toBeGreaterThan(s0);
  await page.reload();
  await expect.poll(async () => (await steam()).train).toBe('steam-red');
  expect(errors).toEqual([]);
});

test('parent menu opens only after holding the corner for 3 s', async ({ page }) => {
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  const corner = page.locator('.parent-corner');
  // A short tap does nothing.
  await corner.dispatchEvent('pointerdown');
  await page.waitForTimeout(500);
  await corner.dispatchEvent('pointerup');
  await page.waitForTimeout(3000);
  await expect(page.locator('.parent')).toBeHidden();
  // Holding for 3 s opens it and pauses the ride.
  await corner.dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 5000 });
  await page.locator('[data-act="minutes"][data-v="30"]').click();
  await expect(page.locator('[data-act="minutes"][data-v="30"]')).toHaveAttribute('aria-pressed', 'true');
  const s1 = (await state(page)).s;
  await page.waitForTimeout(1000);
  expect((await state(page)).s).toBe(s1);
  await page.locator('[data-act="close"]').click();
  await expect(page.locator('.parent')).toBeHidden();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('metro-na-vylete:v1') ?? '{}'));
  expect(saved.settings.playMinutes).toBe(30);
});

test('at the end of the day the metro drives to the depot and goes to sleep', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('./?e2e&mode=trip&nosw&seed=5');
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  await endDay(page);
  // Skip ahead along the line; the depot comes within the next two pieces.
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(1500);
    const st = (await state(page)) as unknown as { session: string };
    if (st.session === 'asleep') break;
    await warp(page, 120);
  }
  await expect
    .poll(async () => ((await state(page)) as unknown as { session: string }).session, { timeout: 90_000 })
    .toBe('asleep');
  await expect(page.locator('.sleep.on')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.stopgo')).toBeHidden();
  // The parent starts a new day from the menu.
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 5000 });
  await page.locator('[data-act="newday"]').click();
  await expect(page.locator('.sleep')).toBeHidden();
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(2);
});
