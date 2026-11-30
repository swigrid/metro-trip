import { expect, test, type Page } from '@playwright/test';

/**
 * English words on taps. The test browser has no voices, so a stand-in for
 * `speechSynthesis` records what the game asks it to say.
 */
interface Said {
  text: string;
  at: number;
  rate: number;
  volume: number;
  voice: string | undefined;
}

function fakeSpeech(): void {
  type U = {
    text: string;
    voice: { name: string } | null;
    rate: number;
    volume: number;
    onend: (() => void) | null;
    onerror: ((e: unknown) => void) | null;
  };
  const said: Said[] = [];
  const events: string[] = [];
  let current: U | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const voices = [
    { name: 'Laura', lang: 'sk-SK', voiceURI: 'sk', localService: true, default: true },
    { name: 'Google UK English Male', lang: 'en-GB', voiceURI: 'g', localService: false, default: false },
    { name: 'Daniel', lang: 'en-GB', voiceURI: 'compact.Daniel', localService: true, default: false },
  ];
  class Utterance {
    voice = null;
    lang = '';
    rate = 1;
    pitch = 1;
    volume = 1;
    onend = null;
    onerror = null;
    constructor(public text: string) {}
  }
  const synth = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => voices,
    addEventListener: () => undefined,
    resume: () => undefined,
    speak(u: U) {
      // The silent phrase that unlocks speech on iOS.
      if (u.volume === 0) return void events.push('unlock');
      said.push({
        text: u.text,
        at: performance.now(),
        rate: u.rate,
        volume: u.volume,
        voice: u.voice?.name,
      });
      current = u;
      synth.speaking = true;
      clearTimeout(timer);
      timer = setTimeout(
        () => {
          synth.speaking = false;
          current = null;
          u.onend?.();
        },
        400 + u.text.length * 60,
      );
    },
    cancel() {
      events.push('cancel');
      clearTimeout(timer);
      const u = current;
      current = null;
      synth.speaking = false;
      u?.onerror?.({ error: 'interrupted' });
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    value: Utterance,
    configurable: true,
    writable: true,
  });
  (window as unknown as { __speech: unknown }).__speech = { said, events };
}

const said = (page: Page) =>
  page.evaluate(() => (window as unknown as { __speech: { said: Said[] } }).__speech.said);
const texts = async (page: Page) => (await said(page)).map((s) => s.text);
const speed = (page: Page) =>
  page.evaluate(() => (window as unknown as { __metro: { state: { speed: number } } }).__metro.state.speed);
const now = (page: Page) => page.evaluate(() => performance.now());

test.beforeEach(async ({ page }) => {
  await page.addInitScript(fakeSpeech);
});

test('says in English what the child picked, after the sound and without piling up', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?e2e&nosw&seed=3');
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(4);

  // Horn first, then "Toot toot!" in an English voice from the device, slowly.
  const t0 = await now(page);
  await page.locator('.horn').tap();
  await expect.poll(() => texts(page)).toContain('Toot toot!');
  const toot = (await said(page)).find((s) => s.text === 'Toot toot!')!;
  expect(toot.at - t0).toBeGreaterThan(700);
  expect(toot.voice).toBe('Daniel');
  expect(toot.rate).toBeCloseTo(0.85);
  expect(toot.volume).toBeCloseTo(0.8);

  await page.locator('[data-cam="side"]').tap();
  await expect.poll(() => texts(page)).toContain('Side view');

  // Three quick taps: only the last camera is named.
  const before = (await said(page)).length;
  await page.evaluate(() => {
    for (const m of ['cab', 'bird', 'chase'])
      document
        .querySelector(`[data-cam="${m}"]`)!
        .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
  });
  await expect.poll(async () => (await texts(page)).slice(before)).toEqual(['Behind the train']);
  await page.waitForTimeout(800);
  expect((await texts(page)).slice(before)).toEqual(['Behind the train']);

  // A new train: its whistle, then its name.
  await page.locator('.train-btn').tap();
  const t1 = await now(page);
  await page.locator('.pick[data-train="steam-black"]').tap();
  await expect.poll(() => texts(page)).toContain('Black steam train');
  const name = (await said(page)).find((s) => s.text === 'Black steam train')!;
  expect(name.at - t1).toBeGreaterThan(900);

  // Stop and go.
  await page.locator('.stopgo').tap();
  await expect.poll(() => texts(page)).toContain('Stop!');
  await expect.poll(() => texts(page), { timeout: 15_000 }).toContain("Let's go!");
  expect(errors).toEqual([]);
});

test('the parent can switch the words off and slow them down', async ({ page }) => {
  await page.goto('./?e2e&nosw&seed=3');
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(4);
  await page.locator('.parent-corner').dispatchEvent('pointerdown');
  await expect(page.locator('.parent')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('.parent .voice')).toContainText('Daniel (en-GB)');
  await expect(page.locator('[data-act="voice"][data-v="on"]')).toHaveAttribute('aria-pressed', 'true');

  // Slow speed, and the sample is heard even though the game is paused.
  await page.locator('[data-act="voiceRate"][data-v="slow"]').click();
  await page.locator('[data-act="voiceTest"]').click();
  await expect.poll(() => texts(page)).toContain('Green train');
  expect((await said(page)).at(-1)!.rate).toBeCloseTo(0.7);

  await page.locator('[data-act="voice"][data-v="off"]').click();
  await expect(page.locator('[data-act="voiceTest"]')).toBeDisabled();
  await page.locator('[data-act="close"]').click();
  const count = (await said(page)).length;
  await page.locator('[data-cam="side"]').tap();
  await page.locator('.horn').tap();
  await page.waitForTimeout(2000);
  expect((await said(page)).length).toBe(count);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('metro-na-vylete:v1') ?? '{}'));
  expect(saved.settings).toMatchObject({ voice: false, voiceRate: 'slow' });
});

test('at a station: "Station!", the doors, the chime, then "All aboard!"', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./?e2e&nosw&seed=7');
  await expect.poll(() => speed(page), { timeout: 30_000 }).toBeGreaterThan(4);
  // Speech starts only after a tap (as on iOS).
  await page.locator('[data-cam="side"]').tap();
  await page.evaluate(() => (window as unknown as { __metro: { warp(m: number): void } }).__metro.warp(150));
  const phase = () =>
    page.evaluate(() => (window as unknown as { __metro: { state: { phase: string } } }).__metro.state.phase);
  await expect.poll(phase, { timeout: 60_000 }).toBe('boarding');
  await expect.poll(phase, { timeout: 40_000 }).toBe('none');
  const station = ['Station!', 'Doors opening', 'All aboard!', 'Doors closing'];
  await expect
    .poll(async () => (await texts(page)).filter((t) => station.includes(t)), { timeout: 10_000 })
    .toEqual(station);
});
