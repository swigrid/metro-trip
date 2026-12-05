/*
 * Drawn controller buttons for the hints next to the game's buttons, as they
 * look on the child's controller and without letters: the four face buttons
 * as a diamond with the one to press big and in its colour (Xbox) or with its
 * shape (PlayStation ✕ ○ □ △); other controllers get the diamond with the
 * position lit. The d-pad, bumpers, right stick and menu button by shape.
 */
import type { PadKind } from '../input/gamepad';

export type PadControl =
  'south' | 'east' | 'west' | 'north' | 'menu' | 'lb' | 'rb' | 'dpadLeft' | 'dpadRight' | 'rstick';

type Face = 'south' | 'east' | 'west' | 'north';

/** Where each face button sits in the diamond (centre of a 48 × 48 box). */
const FACE_AT: Record<Face, [number, number]> = {
  south: [24, 36],
  east: [36, 24],
  west: [12, 24],
  north: [24, 12],
};

/** Xbox face buttons by colour (A green, B red, X blue, Y yellow). */
export const XBOX_COLOUR: Record<Face, string> = {
  south: '#3fb34f',
  east: '#e0413c',
  west: '#3b7ddd',
  north: '#f5c400',
};

/** PlayStation face buttons by shape and colour (✕ blue, ○ red, □ pink, △ green). */
export const PS_SHAPE: Record<Face, 'cross' | 'circle' | 'square' | 'triangle'> = {
  south: 'cross',
  east: 'circle',
  west: 'square',
  north: 'triangle',
};
const PS_COLOUR: Record<Face, string> = {
  south: '#7fa8f0',
  east: '#ff6b6b',
  west: '#f08fd0',
  north: '#4fd1b0',
};

const svg = (body: string) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;

function psShape(face: Face, x: number, y: number, r: number): string {
  const c = PS_COLOUR[face];
  const w = `stroke="${c}" stroke-width="${(r * 0.32).toFixed(1)}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  const k = r * 0.5;
  switch (PS_SHAPE[face]) {
    case 'cross':
      return `<path d="M${x - k} ${y - k} L${x + k} ${y + k} M${x + k} ${y - k} L${x - k} ${y + k}" ${w}/>`;
    case 'circle':
      return `<circle cx="${x}" cy="${y}" r="${k}" ${w}/>`;
    case 'square':
      return `<rect x="${x - k}" y="${y - k}" width="${2 * k}" height="${2 * k}" ${w}/>`;
    default:
      return `<path d="M${x} ${y - k * 1.1} L${x + k} ${y + k * 0.7} L${x - k} ${y + k * 0.7}Z" ${w}/>`;
  }
}

/** The four face buttons with `face` the one to press. */
function faceGlyph(kind: PadKind, face: Face): string {
  let out = '';
  // The other three as small dots, so the child sees which position it is.
  for (const f of ['north', 'west', 'east', 'south'] as Face[]) {
    if (f === face) continue;
    const [x, y] = FACE_AT[f];
    out += `<circle cx="${x}" cy="${y}" r="5" fill="rgba(21,26,34,.55)" stroke="#fff" stroke-width="1.5"/>`;
  }
  const [x, y] = FACE_AT[face];
  const r = 10.5;
  if (kind === 'xbox')
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${XBOX_COLOUR[face]}" stroke="#151a22" stroke-width="2.5"/><circle cx="${x - 3}" cy="${y - 3}" r="3" fill="rgba(255,255,255,.55)"/>`;
  else if (kind === 'playstation')
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="#1d2230" stroke="#fff" stroke-width="2"/>${psShape(face, x, y, r)}`;
  else
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffd23f" stroke="#151a22" stroke-width="2.5"/><circle cx="${x - 3}" cy="${y - 3}" r="3" fill="rgba(255,255,255,.6)"/>`;
  return svg(out);
}

/** A d-pad with one arm lit. */
function dpad(arm: 'left' | 'right' | null): string {
  const lit = (a: 'left' | 'right') => (arm === a ? '#ffd23f' : '#3a4150');
  return svg(
    `<path d="M18 6 H30 V18 H42 V30 H30 V42 H18 V30 H6 V18 H18Z" fill="#3a4150" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>` +
      `<path d="M7 19 H18 V29 H7Z" fill="${lit('left')}"/><path d="M30 19 H41 V29 H30Z" fill="${lit('right')}"/>` +
      (arm === 'left'
        ? '<path d="M14 24 L9 24 M12 21 L9 24 L12 27" stroke="#151a22" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
        : '') +
      (arm === 'right'
        ? '<path d="M34 24 L39 24 M36 21 L39 24 L36 27" stroke="#151a22" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
        : ''),
  );
}

/** The top of a controller with the left or right bumper lit. */
function bumper(side: 'lb' | 'rb'): string {
  const l = side === 'lb' ? '#ffd23f' : '#3a4150';
  const r = side === 'rb' ? '#ffd23f' : '#3a4150';
  return svg(
    `<path d="M6 30 Q6 18 16 18 H32 Q42 18 42 30 Q42 40 34 40 Q28 40 24 34 Q20 40 14 40 Q6 40 6 30Z" fill="#3a4150" stroke="#fff" stroke-width="2"/>` +
      `<path d="M5 15 Q7 9 16 9 H19 V14 H9 Q6 14 5 15Z" fill="${l}" stroke="#fff" stroke-width="1.6"/>` +
      `<path d="M43 15 Q41 9 32 9 H29 V14 H39 Q42 14 43 15Z" fill="${r}" stroke="#fff" stroke-width="1.6"/>`,
  );
}

/** The right stick, pushed sideways. */
const RSTICK = svg(
  '<circle cx="24" cy="24" r="12" fill="#3a4150" stroke="#fff" stroke-width="2"/><circle cx="24" cy="24" r="6" fill="#ffd23f"/><path d="M8 24 H3 M5.5 21 L3 24 L5.5 27 M40 24 H45 M42.5 21 L45 24 L42.5 27" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
);

/** The menu button: a small pill with three lines. */
const MENU = svg(
  '<rect x="8" y="14" width="32" height="20" rx="10" fill="#3a4150" stroke="#fff" stroke-width="2"/><path d="M17 19.5 H31 M17 24 H31 M17 28.5 H31" stroke="#ffd23f" stroke-width="2.6" stroke-linecap="round"/>',
);

/** The drawing of a controller's button or stick, as it looks on a controller of this kind. */
export function padGlyph(kind: PadKind, control: PadControl): string {
  switch (control) {
    case 'south':
    case 'east':
    case 'west':
    case 'north':
      return faceGlyph(kind, control);
    case 'lb':
    case 'rb':
      return bumper(control);
    case 'dpadLeft':
      return dpad('left');
    case 'dpadRight':
      return dpad('right');
    case 'rstick':
      return RSTICK;
    default:
      return MENU;
  }
}
