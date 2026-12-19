/*
 * Game controllers (Xbox, PlayStation, MFi...) through the Gamepad API with
 * its standard mapping. Everything here is plain logic, so it can be tested
 * without a controller: which kind of controller it is (for the drawn hints),
 * and which of the game's actions a frame of buttons and sticks means.
 *
 * The whole game can be played with a controller alone, and touch keeps
 * working next to it. The speed stays automatic.
 *
 *   bottom button (Xbox A, PlayStation ✕)    confirm: the station doors, go again
 *                                            after stop, tap the thing in focus,
 *                                            press the focused button of a menu
 *   right button  (Xbox B, PlayStation ○)    horn; in a menu: back
 *   left button   (Xbox X, PlayStation □)    stop and go
 *   top button    (Xbox Y, PlayStation △)    the album
 *   menu button   (≡, Options)               the depot
 *   bumpers, right stick left / right        the camera views, one by one
 *   d-pad, left stick                        at a junction: left or right; else the
 *                                            focus over things to tap; in a menu:
 *                                            the focus over its buttons
 *   view (⧉, Share) + menu held for 3 s      the parent menu (a grown-up's gesture)
 */

/** The kind of controller; 'keyboard' is a keyboard used as one (see keyboard.ts). */
export type PadKind = 'xbox' | 'playstation' | 'nintendo' | 'generic' | 'keyboard';

/** Recognise a controller from its `Gamepad.id` (Safari gives the product name, others add vendor ids). */
export function padKind(id: string): PadKind {
  const s = id.toLowerCase();
  if (/xbox|xinput|microsoft|045e/.test(s)) return 'xbox';
  if (/dualsense|dualshock|playstation|sony|054c|wireless controller/.test(s)) return 'playstation';
  if (/nintendo|switch|pro controller|joy-con|057e/.test(s)) return 'nintendo';
  return 'generic';
}

/** Buttons of the standard mapping (https://w3c.github.io/gamepad/#remapping). */
export const BTN = {
  south: 0,
  east: 1,
  west: 2,
  north: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  view: 8,
  menu: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

export type PadAction =
  | 'confirm'
  | 'horn'
  | 'stopGo'
  | 'album'
  | 'depot'
  | 'camPrev'
  | 'camNext'
  | 'left'
  | 'right'
  | 'up'
  | 'down';

/** One frame of a controller: which buttons are down and where the sticks are. */
export interface PadFrame {
  buttons: readonly boolean[];
  axes: readonly number[];
}

/** A stick counts as pushed past this (0..1). */
export const STICK = 0.55;
/** A held direction repeats after this long, then this often (seconds), for moving a focus along. */
export const REPEAT_AFTER = 0.45;
export const REPEAT_EVERY = 0.2;
/** Holding view and menu together this long opens the parent menu (seconds). */
export const PARENT_HOLD_S = 3;

const DIRS = ['left', 'right', 'up', 'down'] as const;
type Dir = (typeof DIRS)[number];

/** A browser Gamepad as a frame (pressed buttons, axes). */
export function frameOf(gp: {
  buttons: readonly { pressed: boolean; value: number }[];
  axes: readonly number[];
}): PadFrame {
  return { buttons: gp.buttons.map((b) => b.pressed || b.value > 0.5), axes: [...gp.axes] };
}

/**
 * Turns frames of a controller into the game's actions: a button acts once
 * when it goes down; a held direction repeats slowly (to walk a focus over
 * buttons). Holding view and menu together counts towards the parent menu.
 */
export class PadReader {
  private prev: boolean[] = [];
  private prevRight = 0;
  private held: Record<Dir, number> = { left: -1, right: -1, up: -1, down: -1 };
  /** Seconds view and menu have been held together (0 when not). */
  parentHold = 0;
  private parentDone = false;

  /** The actions of this frame, `dt` seconds after the last one. */
  read(f: PadFrame, dt: number): PadAction[] {
    const out: PadAction[] = [];
    const down = (i: number) => !!f.buttons[i];
    const pressed = (i: number) => down(i) && !this.prev[i];
    const combo = down(BTN.view) && down(BTN.menu);
    if (combo) this.parentHold += dt;
    else {
      this.parentHold = 0;
      this.parentDone = false;
    }
    if (pressed(BTN.south)) out.push('confirm');
    if (pressed(BTN.east)) out.push('horn');
    if (pressed(BTN.west)) out.push('stopGo');
    if (pressed(BTN.north)) out.push('album');
    // The menu button opens the depot, but not as part of the parent's gesture.
    if (pressed(BTN.menu) && !down(BTN.view)) out.push('depot');
    if (pressed(BTN.lb)) out.push('camPrev');
    if (pressed(BTN.rb)) out.push('camNext');
    // The right stick flicked left or right: one camera view on.
    const rx = f.axes[2] ?? 0;
    const right = rx < -STICK ? -1 : rx > STICK ? 1 : 0;
    if (right && right !== this.prevRight) out.push(right < 0 ? 'camPrev' : 'camNext');
    this.prevRight = right;
    // D-pad or left stick.
    const lx = f.axes[0] ?? 0;
    const ly = f.axes[1] ?? 0;
    const dir: Record<Dir, boolean> = {
      left: down(BTN.left) || lx < -STICK,
      right: down(BTN.right) || lx > STICK,
      up: down(BTN.up) || ly < -STICK,
      down: down(BTN.down) || ly > STICK,
    };
    for (const d of DIRS) {
      if (!dir[d]) {
        this.held[d] = -1;
        continue;
      }
      const t = this.held[d];
      if (t < 0) {
        out.push(d);
        this.held[d] = 0;
        continue;
      }
      const next = t + dt;
      const before = Math.floor((t - REPEAT_AFTER) / REPEAT_EVERY);
      const after = Math.floor((next - REPEAT_AFTER) / REPEAT_EVERY);
      if (next >= REPEAT_AFTER && (t < REPEAT_AFTER || after > before)) out.push(d);
      this.held[d] = next;
    }
    this.prev = [...f.buttons];
    return out;
  }

  /** True once, when the parent's gesture has been held long enough. */
  takeParent(): boolean {
    if (this.parentDone || this.parentHold < PARENT_HOLD_S) return false;
    this.parentDone = true;
    return true;
  }

  reset(): void {
    this.prev = [];
    this.prevRight = 0;
    this.held = { left: -1, right: -1, up: -1, down: -1 };
    this.parentHold = 0;
    this.parentDone = false;
  }
}

/** A rectangle on screen (CSS pixels). */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Moving a focus over buttons with a d-pad: the nearest box in that
 * direction, preferring ones straight ahead over ones off to the side.
 * Returns its index, or `from` when there is none that way.
 */
export function nextInDirection(boxes: readonly Box[], from: number, dir: Dir): number {
  const a = boxes[from];
  if (!a) return boxes.length ? 0 : -1;
  const cx = (b: Box) => (b.left + b.right) / 2;
  const cy = (b: Box) => (b.top + b.bottom) / 2;
  let best = from;
  let bestScore = Infinity;
  boxes.forEach((b, i) => {
    if (i === from) return;
    const dx = cx(b) - cx(a);
    const dy = cy(b) - cy(a);
    const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    // Only buttons wholly beyond this one's middle: not one that sits half under it (a wide
    // slot below a small tab is down from it, not to its right).
    const beyond =
      dir === 'right'
        ? b.left >= cx(a) - 2
        : dir === 'left'
          ? b.right <= cx(a) + 2
          : dir === 'down'
            ? b.top >= cy(a) - 2
            : b.bottom <= cy(a) + 2;
    if (!beyond) return;
    // Off to the side by the gap between the two (none when they overlap, as under a wide button).
    const across =
      dir === 'left' || dir === 'right'
        ? Math.max(0, b.top - a.bottom, a.top - b.bottom)
        : Math.max(0, b.left - a.right, a.left - b.right);
    if (along <= 1) return;
    const score = along + across * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}
