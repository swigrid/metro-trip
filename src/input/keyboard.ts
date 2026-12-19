/*
 * A keyboard as a game controller: a Mac, an iPad with a keyboard, and later
 * the d-pad of a TV remote (Android TV sends it as arrow keys and Enter).
 * The keys make the frame of a controller with the standard mapping, so the
 * keyboard does exactly what the controller does (see gamepad.ts). No
 * button glyphs are drawn for it: a keyboard has no coloured buttons.
 *
 *   arrows                      d-pad: junction, focus, menus
 *   Enter, space                bottom button: confirm
 *   Esc, Backspace, H           right button: horn; in a menu: back
 *   S                           left button: stop and go
 *   A                           top button: the album
 *   D                           menu button: the depot
 *   Q, Page Up / E, C, Page Down  bumpers: camera back / on
 */
import { BTN, type PadFrame } from './gamepad';

/** Keys by `KeyboardEvent.code` (letters by their place, whatever the layout) or `key`. */
const KEYS: Record<string, number> = {
  ArrowLeft: BTN.left,
  ArrowRight: BTN.right,
  ArrowUp: BTN.up,
  ArrowDown: BTN.down,
  Enter: BTN.south,
  NumpadEnter: BTN.south,
  Space: BTN.south,
  ' ': BTN.south,
  Escape: BTN.east,
  Backspace: BTN.east,
  KeyH: BTN.east,
  KeyS: BTN.west,
  KeyA: BTN.north,
  KeyD: BTN.menu,
  KeyQ: BTN.lb,
  PageUp: BTN.lb,
  KeyE: BTN.rb,
  KeyC: BTN.rb,
  PageDown: BTN.rb,
};

/** The controller button a key stands for, or null for keys the game leaves alone. */
export function keyButton(e: { code?: string; key?: string }): number | null {
  if (e.code && e.code in KEYS) return KEYS[e.code];
  if (e.key && e.key in KEYS) return KEYS[e.key];
  return null;
}

/** The buttons held down as a controller's frame. */
export function keyFrame(held: ReadonlySet<number>): PadFrame {
  const buttons: boolean[] = [];
  for (let i = 0; i <= 15; i++) buttons.push(held.has(i));
  return { buttons, axes: [0, 0, 0, 0] };
}

/**
 * Listens to the keyboard. It counts as a controller from the first game
 * key until a finger or mouse touches the screen again.
 */
export class KeyboardPad {
  private readonly held = new Set<number>();
  /** Keys that went down since the last frame: a quick tap counts even if it is up again already. */
  private readonly tapped = new Set<number>();
  active = false;

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const b = keyButton(e);
      if (b === null) return;
      e.preventDefault();
      this.held.add(b);
      this.tapped.add(b);
      this.active = true;
    });
    target.addEventListener('keyup', (e) => {
      const b = keyButton(e);
      if (b !== null) this.held.delete(b);
    });
    target.addEventListener('blur', () => this.held.clear());
    target.addEventListener('pointerdown', () => (this.active = false), { capture: true });
  }

  /** The keys as a controller's frame (call once per frame). */
  frame(): PadFrame {
    const f = keyFrame(new Set([...this.held, ...this.tapped]));
    this.tapped.clear();
    return f;
  }
}
