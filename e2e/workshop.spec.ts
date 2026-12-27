import { expect, test, type Page } from '@playwright/test';
import { connectPad, fakePad, PAD, press } from './fakePad';

/*
 * The workshop in the depot (paint the train, stickers on it, one's own
 * station), by touch and with a controller, and the end of the day: dusk on
 * the way home, the lights going out in the depot, "Good night!".
 */

interface State {
  speed: number;
  session: string;
  train: string;
  depotOpen: boolean;
  workshopOpen: boolean;
  workshopPage: string;
  paint: { body?: string; stripe?: string; stickers: string[] } | null;
  myStation: { roof: string; color: string; items: string[] } | null;
  dusk: number;
  asleepFor: number;
}
interface Debug {
  __metro: {
    state: State;
    warp(m: number): void;
    endDay(): void;
    addStickers(ids: string[]): void;
    voicePlayed(): { text: string; at: number }[];
  };
}

const state = (page: Page) => page.evaluate(() => (window as unknown as Debug).__metro.state);
const said = (page: Page) =>
  page.evaluate(() => (window as unknown as Debug).__metro.voicePlayed().map((p) => p.text));
const ready = (page: Page) =>
  page.waitForFunction(() => (window as unknown as Debug).__metro?.state !== undefined);

test('the workshop: paint the train, stick stickers on it, build a station; it all stays', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await ready(page);
  await page.evaluate(() => (window as unknown as Debug).__metro.addStickers(['cow', 'snowman']));
  await page.locator('.train-btn').tap();
  await page.locator('.workshop-btn').tap({ force: true });
  await expect(page.locator('.workshop')).toBeVisible();
  // No text anywhere in the workshop.
  await expect(page.locator('.workshop')).toHaveText('');
  // Big dots paint the body, small ones the stripe; the picture changes at once.
  await page.locator('.ws-colours.body [data-colour="red"]').tap({ force: true });
  // Its English word (quick taps say only the last word, so one at a time here).
  await expect.poll(() => said(page), { timeout: 10_000 }).toContain('Red');
  await page.locator('.ws-colours.stripe [data-colour="yellow"]').tap({ force: true });
  await page.locator('.ws-sticker[data-sticker="cow"]').tap({ force: true });
  // The picture shows the train in its new paint (its body is a shape in the paint's colour).
  await expect(page.locator('.ws-picture [fill="#e53935"]').first()).toBeAttached();
  await expect(page.locator('.ws-on[data-sticker="cow"]')).toBeVisible();
  expect((await state(page)).paint).toEqual({ body: 'red', stripe: 'yellow', stickers: ['cow'] });
  // A tap on the sticker on the train peels it off again.
  await page.locator('.ws-on[data-sticker="cow"]').tap({ force: true });
  expect((await state(page)).paint?.stickers).toEqual([]);
  await page.locator('.ws-sticker[data-sticker="snowman"]').tap({ force: true });

  // The station page: a roof, its colour, things on the platform.
  await page.locator('.ws-tab[data-page="station"]').tap({ force: true });
  await page.locator('.ws-roof[data-roof="arch"]').tap({ force: true });
  await page.locator('.ws-colours.roof [data-colour="blue"]').tap({ force: true });
  await page.locator('.ws-item[data-item="bench"]').tap({ force: true });
  await page.waitForTimeout(400);
  await page.locator('.ws-item[data-item="cat"]').tap({ force: true });
  expect((await state(page)).myStation).toEqual({ roof: 'arch', color: 'blue', items: ['bench', 'cat'] });
  await expect.poll(() => said(page), { timeout: 10_000 }).toContain('A cat');
  await page.locator('.ws-close').tap({ force: true });
  await expect(page.locator('.workshop')).toBeHidden();

  // Everything stays after a restart.
  await page.reload();
  await ready(page);
  const st = await state(page);
  expect(st.paint).toEqual({ body: 'red', stripe: 'yellow', stickers: ['snowman'] });
  expect(st.myStation).toEqual({ roof: 'arch', color: 'blue', items: ['bench', 'cat'] });
  expect(errors).toEqual([]);
});

test('the workshop with a controller only', async ({ page }, info) => {
  test.skip(info.project.name !== 'ipad-webkit');
  await page.addInitScript(fakePad, 'Xbox Wireless Controller');
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await ready(page);
  await connectPad(page);
  // The depot (menu button), down to the workshop button, press it.
  await press(page, PAD.menu);
  await expect.poll(async () => (await state(page)).depotOpen).toBe(true);
  // Down to the last row of trains, then right to the workshop button in the corner.
  for (let i = 0; i < 12 && !(await page.locator('.workshop-btn.pad-focus').count()); i++)
    await press(page, i < 4 ? PAD.down : PAD.right);
  await expect(page.locator('.workshop-btn.pad-focus')).toBeVisible();
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).workshopOpen).toBe(true);
  // The focus starts on the first colour: press it, then one to the right.
  await expect(page.locator('.ws-colour.pad-focus')).toBeVisible();
  await press(page, PAD.south);
  await press(page, PAD.right);
  await press(page, PAD.south);
  await expect.poll(async () => (await state(page)).paint?.body).toBe('orange');
  await press(page, PAD.east);
  await expect.poll(async () => (await state(page)).workshopOpen).toBe(false);
});

test('the end of the day: dusk on the way home, the lights go out in the depot, good night', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.goto('./?e2e&mode=trip&nosw&seed=3');
  await ready(page);
  await page.locator('[data-cam="chase"]').tap();
  await expect.poll(async () => (await state(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4);
  await page.evaluate(() => (window as unknown as Debug).__metro.endDay());
  // Dusk falls little by little.
  await expect.poll(async () => (await state(page)).dusk, { timeout: 20_000 }).toBeGreaterThan(0.15);
  const d1 = (await state(page)).dusk;
  expect(d1).toBeLessThan(1);
  for (let i = 0; i < 6 && (await state(page)).session !== 'asleep'; i++) {
    await page.waitForTimeout(1500);
    await page.evaluate(() => (window as unknown as Debug).__metro.warp(120));
  }
  await expect.poll(async () => (await state(page)).session, { timeout: 90_000 }).toBe('asleep');
  // In the depot: the lights go out, a soft good night, then the night sky with the sleeping train.
  await expect.poll(() => said(page), { timeout: 20_000 }).toContain('Good night!');
  await expect(page.locator('.sleep.on .sleepy-train')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.sleep')).toHaveText('');
});
