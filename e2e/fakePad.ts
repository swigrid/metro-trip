import type { Page } from '@playwright/test';

/*
 * A pretend game controller for the WebKit tests: `navigator.getGamepads()`
 * returns it, and the tests press its buttons and push its sticks.
 * Use with `page.addInitScript(fakePad, id)`.
 */
export function fakePad(id: string): void {
  const button = () => ({ pressed: false, touched: false, value: 0 });
  const pad = {
    id,
    index: 0,
    connected: false,
    mapping: 'standard',
    timestamp: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, button),
    vibrationActuator: null,
  };
  const w = window as unknown as { __pad: typeof pad };
  w.__pad = pad;
  Object.defineProperty(Navigator.prototype, 'getGamepads', {
    configurable: true,
    value: () => [pad.connected ? pad : null, null, null, null],
  });
}

/** Standard mapping: bottom, right, left, top face buttons, bumpers, view, menu, d-pad. */
export const PAD = {
  south: 0,
  east: 1,
  west: 2,
  north: 3,
  lb: 4,
  rb: 5,
  view: 8,
  menu: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

/** Plug the controller in (Safari shows it after its first press). */
export async function connectPad(page: Page): Promise<void> {
  await page.evaluate(() => {
    const p = (window as unknown as { __pad: { connected: boolean } }).__pad;
    p.connected = true;
    window.dispatchEvent(new Event('gamepadconnected'));
  });
}

export async function disconnectPad(page: Page): Promise<void> {
  await page.evaluate(() => {
    const p = (window as unknown as { __pad: { connected: boolean } }).__pad;
    p.connected = false;
    window.dispatchEvent(new Event('gamepaddisconnected'));
  });
}

/** Hold buttons down (or let them go). */
export async function setButtons(page: Page, buttons: number[], down: boolean): Promise<void> {
  await page.evaluate(
    ({ buttons, down }) => {
      const p = (
        window as unknown as { __pad: { buttons: { pressed: boolean; touched: boolean; value: number }[] } }
      ).__pad;
      for (const b of buttons) p.buttons[b] = { pressed: down, touched: down, value: down ? 1 : 0 };
    },
    { buttons, down },
  );
}

type Frames = { __metro: { state: { frames: number } } };
const frames = (page: Page) => page.evaluate(() => (window as unknown as Frames).__metro.state.frames);

/**
 * Wait until the game has drawn `n` more frames (a slow test machine draws
 * only a few a second), checked in the page every frame, so a button is not
 * held so long that it starts repeating.
 */
export async function waitFrames(page: Page, n = 2): Promise<void> {
  const f0 = await frames(page);
  await page.waitForFunction((f) => (window as unknown as Frames).__metro.state.frames >= f, f0 + n, {
    timeout: 10_000,
    polling: 'raf',
  });
}

/** A press of a button: down until the game has seen it, then up again. */
export async function press(page: Page, button: number): Promise<void> {
  await setButtons(page, [button], true);
  await waitFrames(page);
  await setButtons(page, [button], false);
  await waitFrames(page);
}
