import { describe, expect, it } from 'vitest';
import {
  BTN,
  nextInDirection,
  PARENT_HOLD_S,
  padKind,
  PadReader,
  REPEAT_AFTER,
  REPEAT_EVERY,
  type PadAction,
  type PadFrame,
} from '../src/input/gamepad';
import { padGlyph, PS_SHAPE, XBOX_COLOUR } from '../src/ui/padGlyphs';

const frame = (down: number[] = [], axes: number[] = [0, 0, 0, 0]): PadFrame => {
  const buttons = Array.from({ length: 17 }, (_, i) => down.includes(i));
  return { buttons, axes };
};

/** Feed frames of 1/60 s for `seconds` and collect the actions. */
const hold = (r: PadReader, f: PadFrame, seconds: number): PadAction[] => {
  const out: PadAction[] = [];
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) out.push(...r.read(f, 1 / 60));
  return out;
};

describe('which controller it is', () => {
  it('recognises Xbox, PlayStation and Nintendo controllers by their name, anything else is generic', () => {
    expect(padKind('Xbox Wireless Controller')).toBe('xbox');
    expect(padKind('045e-0b13-Xbox Wireless Controller')).toBe('xbox');
    expect(padKind('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
    expect(padKind('DualSense Wireless Controller')).toBe('playstation');
    expect(padKind('DUALSHOCK 4 Wireless Controller')).toBe('playstation');
    expect(padKind('054c-09cc-Wireless Controller')).toBe('playstation');
    expect(padKind('Pro Controller')).toBe('nintendo');
    expect(padKind('MFi Gamepad')).toBe('generic');
    expect(padKind('')).toBe('generic');
  });
});

describe('controller buttons to game actions', () => {
  it('maps every face button, the menu button and the bumpers once per press', () => {
    const r = new PadReader();
    const cases: [number, PadAction][] = [
      [BTN.south, 'confirm'],
      [BTN.east, 'horn'],
      [BTN.west, 'stopGo'],
      [BTN.north, 'album'],
      [BTN.menu, 'depot'],
      [BTN.lb, 'camPrev'],
      [BTN.rb, 'camNext'],
    ];
    for (const [b, action] of cases) {
      expect(r.read(frame([b]), 1 / 60)).toEqual([action]);
      // Held down: nothing more.
      expect(hold(r, frame([b]), 1)).toEqual([]);
      expect(r.read(frame(), 1 / 60)).toEqual([]);
    }
  });

  it('a direction moves once, then repeats slowly while held (d-pad or left stick)', () => {
    const r = new PadReader();
    expect(r.read(frame([BTN.right]), 1 / 60)).toEqual(['right']);
    const first = hold(r, frame([BTN.right]), REPEAT_AFTER - 0.05);
    expect(first).toEqual([]);
    const more = hold(r, frame([BTN.right]), 0.05 + REPEAT_EVERY * 3 + 0.01);
    expect(more.length).toBeGreaterThanOrEqual(3);
    expect(more.length).toBeLessThanOrEqual(5);
    expect(new Set(more)).toEqual(new Set(['right']));
    r.read(frame(), 1 / 60);
    expect(r.read(frame([], [-0.9, 0, 0, 0]), 1 / 60)).toEqual(['left']);
    r.read(frame(), 1 / 60);
    expect(r.read(frame([], [0, 0.9, 0, 0]), 1 / 60)).toEqual(['down']);
    // A small push of the stick does nothing.
    r.read(frame(), 1 / 60);
    expect(hold(r, frame([], [0.3, -0.3, 0.3, 0]), 1)).toEqual([]);
  });

  it('the right stick flicked sideways turns the camera one view', () => {
    const r = new PadReader();
    expect(r.read(frame([], [0, 0, 0.9, 0]), 1 / 60)).toEqual(['camNext']);
    expect(hold(r, frame([], [0, 0, 0.9, 0]), 1)).toEqual([]);
    r.read(frame(), 1 / 60);
    expect(r.read(frame([], [0, 0, -0.9, 0]), 1 / 60)).toEqual(['camPrev']);
  });

  it('the parent menu needs view and menu held together for 3 s, and does not open the depot', () => {
    const r = new PadReader();
    const both = frame([BTN.view, BTN.menu]);
    r.read(frame([BTN.view]), 1 / 60);
    expect(r.read(both, 1 / 60)).toEqual([]);
    hold(r, both, PARENT_HOLD_S - 0.2);
    expect(r.takeParent()).toBe(false);
    hold(r, both, 0.3);
    expect(r.takeParent()).toBe(true);
    // Only once per hold.
    hold(r, both, 1);
    expect(r.takeParent()).toBe(false);
    // Letting go starts it over; a short hold is not enough.
    r.read(frame(), 1 / 60);
    hold(r, both, 1);
    expect(r.takeParent()).toBe(false);
    expect(r.parentHold).toBeGreaterThan(0.9);
    r.read(frame(), 1 / 60);
    expect(r.parentHold).toBe(0);
  });
});

describe('moving a focus over buttons', () => {
  // A row of three and one below the middle.
  const boxes = [
    { left: 0, top: 0, right: 50, bottom: 50 },
    { left: 100, top: 0, right: 150, bottom: 50 },
    { left: 200, top: 0, right: 250, bottom: 50 },
    { left: 100, top: 100, right: 150, bottom: 150 },
  ];
  it('goes to the nearest button in that direction, and stays at the edge', () => {
    expect(nextInDirection(boxes, 0, 'right')).toBe(1);
    expect(nextInDirection(boxes, 1, 'right')).toBe(2);
    expect(nextInDirection(boxes, 2, 'right')).toBe(2);
    expect(nextInDirection(boxes, 1, 'down')).toBe(3);
    expect(nextInDirection(boxes, 0, 'down')).toBe(3);
    expect(nextInDirection(boxes, 3, 'up')).toBe(1);
    expect(nextInDirection(boxes, 3, 'left')).toBe(0);
    expect(nextInDirection(boxes, 0, 'left')).toBe(0);
  });

  it('a wide button half under a small one is down from it, not beside it', () => {
    const album = [
      { left: 0, top: 0, right: 36, bottom: 36 }, // a tab
      { left: 40, top: 0, right: 76, bottom: 36 }, // the next tab
      { left: 0, top: 44, right: 70, bottom: 114 }, // a sticker under the first tab
    ];
    expect(nextInDirection(album, 0, 'right')).toBe(1);
    expect(nextInDirection(album, 0, 'down')).toBe(2);
    expect(nextInDirection(album, 2, 'up')).toBe(0);
  });

  it('from a wide button, down goes to the nearest button under any part of it', () => {
    const menu = [
      { left: 0, top: 0, right: 600, bottom: 40 }, // a wide button
      { left: 450, top: 60, right: 520, bottom: 100 }, // a small one on the right just below
      { left: 0, top: 130, right: 600, bottom: 160 }, // a wide slider further down
    ];
    expect(nextInDirection(menu, 0, 'down')).toBe(1);
    expect(nextInDirection(menu, 1, 'down')).toBe(2);
    expect(nextInDirection(menu, 2, 'up')).toBe(1);
  });
});

describe('drawn controller buttons', () => {
  it('Xbox buttons by colour, PlayStation by shape, others by position, never with a letter', () => {
    for (const face of ['south', 'east', 'west', 'north'] as const) {
      const x = padGlyph('xbox', face);
      expect(x).toContain(XBOX_COLOUR[face]);
      const ps = padGlyph('playstation', face);
      const shape = PS_SHAPE[face];
      if (shape === 'circle') expect(ps.match(/<circle/g)!.length).toBeGreaterThanOrEqual(5);
      if (shape === 'square') expect(ps).toContain('<rect');
      if (shape === 'cross' || shape === 'triangle') expect(ps).toMatch(/<path d="M/);
      const g = padGlyph('generic', face);
      expect(g).toContain('#ffd23f');
      expect(padGlyph('nintendo', face)).toBe(g);
    }
    expect(padGlyph('xbox', 'south')).not.toBe(padGlyph('xbox', 'east'));
    expect(padGlyph('playstation', 'south')).not.toBe(padGlyph('playstation', 'east'));
    for (const kind of ['xbox', 'playstation', 'nintendo', 'generic'] as const)
      for (const c of [
        'south',
        'east',
        'west',
        'north',
        'menu',
        'lb',
        'rb',
        'dpadLeft',
        'dpadRight',
        'rstick',
      ] as const)
        expect(padGlyph(kind, c), `${kind} ${c}`).not.toMatch(/<text|>[A-Za-z]</);
  });
});
