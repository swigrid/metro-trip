// App Store screenshots of the App Store edition (npm run build:store), at the exact sizes
// App Store Connect asks for, rendered sharp in WebKit like on the devices:
//   iPhone with Dynamic Island, medium display: 874 x 402 points at 3x = 2622 x 1206 px
//   iPad 13":                                   1376 x 1032 points at 2x = 2752 x 2064 px
// Run: npm run build:store && node scripts/store-shots.mjs [port]
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { webkit } from '@playwright/test';

const port = Number(process.argv[2] ?? 4310);
const base = `http://localhost:${port}/`;
const out = new URL('../store/screenshots/', import.meta.url);

const DEVICES = [
  { dir: 'iphone-6.3', viewport: { width: 874, height: 402 }, scale: 3, mobile: true },
  { dir: 'ipad-13', viewport: { width: 1376, height: 1032 }, scale: 2, mobile: true },
];

const state = (page) => page.evaluate(() => window.__metro.state);
const until = async (page, test, ms, step = async () => {}) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await test()) return true;
    await step();
    await page.waitForTimeout(500);
  }
  return false;
};

/** Each shot: the address, what to do, and when it is ready. */
const SHOTS = [
  {
    name: '01-junction',
    url: '?mode=trip&seed=11&world=meadow',
    ready: async (page) =>
      until(
        page,
        async () => (await state(page)).junctionVisible,
        90_000,
        () => page.evaluate(() => window.__metro.warp(20)),
      ).then(() => page.waitForTimeout(1500)),
  },
  {
    name: '02-station',
    url: '?mode=trip&seed=7&world=sea',
    ready: async (page) => {
      // The second piece of track is always a station: jump close to it, wait for the doors.
      await until(page, async () => (await state(page)).speed > 4, 30_000);
      await page.evaluate(() => window.__metro.warp(150));
      await until(page, async () => (await state(page)).phase === 'awaitOpen', 60_000);
      await page.locator('.doorbtn[data-door="open"]').click();
      await page.waitForTimeout(4000);
    },
  },
  {
    name: '03-christmas',
    url: '?mode=trip&seed=5&world=christmas',
    ready: async (page) => {
      await page.waitForTimeout(16_000);
      await page.evaluate(() => window.__metro.sleighSoon());
      await page.waitForTimeout(5000);
    },
  },
  {
    name: '04-city',
    url: '?mode=trip&seed=8&world=city',
    ready: async (page) => page.waitForTimeout(14_000),
  },
  {
    name: '05-album',
    url: '?mode=trip&seed=3&world=mountains',
    ready: async (page) => {
      await page.waitForTimeout(6000);
      await page.evaluate(() =>
        window.__metro.addStickers([
          'cow',
          'sheep',
          'duck',
          'snowman',
          'cabin',
          'dolphin',
          'crab',
          'lighthouse',
        ]),
      );
      await page.waitForTimeout(3000);
      await page.locator('.album-btn').click();
      await page.waitForTimeout(1500);
    },
  },
];

const server = spawn(
  'npx',
  ['vite', 'preview', '--outDir', 'dist-store', '--port', String(port), '--strictPort'],
  {
    stdio: 'ignore',
  },
);
try {
  await new Promise((r) => setTimeout(r, 2500));
  const browser = await webkit.launch();
  for (const d of DEVICES) {
    mkdirSync(new URL(`${d.dir}/`, out), { recursive: true });
    for (const shot of SHOTS) {
      const ctx = await browser.newContext({
        viewport: d.viewport,
        deviceScaleFactor: d.scale,
        isMobile: d.mobile,
        hasTouch: true,
        locale: 'en-GB',
      });
      const page = await ctx.newPage();
      await page.goto(base + shot.url + '&sharp');
      await page.waitForFunction(() => window.__metro?.state, null, { timeout: 60_000 });
      // In the app the sound starts by itself, so its "tap for sound" hint never shows there.
      await page.addStyleTag({ content: '.sound-hint{display:none!important}' });
      await shot.ready(page);
      // App Store screenshots may not have an alpha channel: shot as a JPEG, saved as a PNG by sips.
      const file = new URL(`${d.dir}/${shot.name}.png`, out);
      const jpg = new URL(`${d.dir}/${shot.name}.jpg`, out);
      await page.screenshot({ path: jpg.pathname, type: 'jpeg', quality: 100 });
      execFileSync('sips', ['-s', 'format', 'png', jpg.pathname, '--out', file.pathname]);
      rmSync(jpg);
      console.warn('shot', d.dir, shot.name);
      await ctx.close();
    }
  }
  await browser.close();
} finally {
  server.kill();
}
