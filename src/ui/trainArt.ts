/*
 * Pictures of the detailed trains (no letters, in the game's flat style with
 * dark outlines): a metro's front and a steam engine's side for the depot and
 * the album, and the whole train from the side for the workshop, its stickers
 * where the model wears them (render/trainSets.ts stickerSlots).
 */
import type { StickerId } from '../core/album';
import { stickerSlots, type MetroSet, type SteamSet, type TrainSet } from '../render/trainSets';
import { STICKER_ART } from './stickers';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const svg = (body: string, view = '0 0 48 48') => `<svg viewBox="${view}" aria-hidden="true">${body}</svg>`;
const inner = (art: string) => art.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const INK = '#151a22';
const MASK = '#1b2027';
const GLASS = '#8fb3cc';
const WARM = '#ffd98e';
const LAMP = '#fff6c8';
const TAIL = '#e04034';
const STEEL = '#c9ced6';
const CAP = '#2a3f6a';
const SKIN = '#f2c7a5';

/** A four-pointed star (the night train's) at (x, y), radius r. */
const star = (x: number, y: number, r: number, fill: string) => {
  const i = r * 0.38;
  return `<path d="M${x} ${y - r} L${x + i} ${y - i} L${x + r} ${y} L${x + i} ${y + i} L${x} ${y + r} L${x - i} ${y + i} L${x - r} ${y} L${x - i} ${y - i}Z" fill="${fill}"/>`;
};
/** A crescent moon at (x, y), radius r. */
const moon = (x: number, y: number, r: number, fill: string) =>
  `<path d="M${x + r * 0.35} ${y - r} a${r} ${r} 0 1 0 ${r * 0.65} ${r * 1.75} a${r * 1.25} ${r * 1.25} 0 0 1 ${-r * 0.65} ${-r * 1.75}Z" fill="${fill}"/>`;

// ---------- the depot and the album ----------

/** Shapes of a metro's front: its outline and its windscreen (the window frames a little driver). */
const FRONT: Record<string, { body: string; ws: string; display: boolean }> = {
  round: {
    body: '<rect x="8" y="7" width="32" height="34" rx="11"/>',
    ws: 'M12 23.5 H36 V14.5 Q36 11 32.5 11 H15.5 Q12 11 12 14.5Z',
    display: true,
  },
  wedge: {
    body: '<path d="M8 41 V18 Q8 8.5 15 7 H33 Q40 8.5 40 18 V41Z"/>',
    ws: 'M11.5 23.5 H36.5 L33.5 11 H14.5Z',
    display: true,
  },
  bullet: {
    body: '<path d="M8 41 V22 Q8 9 24 6.5 Q40 9 40 22 V41Z"/>',
    ws: 'M13 23.5 Q24 21.5 35 23.5 L31 12 Q24 10 17 12Z',
    display: false,
  },
  flat: {
    body: '<rect x="8" y="7" width="32" height="34" rx="4"/>',
    ws: 'M10.5 23.5 H37.5 V11 H10.5Z',
    display: true,
  },
  tram: {
    body: '<rect x="9" y="8" width="30" height="33" rx="9"/>',
    ws: 'M12 24 H36 V14 Q36 11.5 33.5 11.5 H14.5 Q12 11.5 12 14Z',
    display: true,
  },
};

/**
 * Each picture's clip gets its own id: the same picture is on the page more than
 * once (the train button, the depot, the album), and url(#id) takes the first
 * element with that id, which may sit in a hidden depot and clip nothing.
 */
let clipSeq = 0;

/** A metro train's front, coloured and shaped like its model (its nose, lamps, band and extras). */
export function metroFront(t: MetroSet): string {
  const shape = t.style === 'tram' ? 'tram' : t.style === 'plough' ? 'flat' : t.nose;
  const f = FRONT[shape]!;
  const id = `mf-${t.id}-${++clipSeq}`;
  const body = hex(t.carBodies?.[0] ?? t.body);
  const stripe = hex(t.stripe);
  const warm = t.style === 'night';
  // The night train's windscreen sits a little higher and smaller and its band
  // lower, to make room for a whole moon and star between them.
  const band = warm ? 29.2 : 27.5;
  let s = `<defs><clipPath id="${id}">${f.body}</clipPath></defs>`;
  // Pantograph on the roof (the snowplough's amber beacon beside it).
  s += `<path d="M17.5 2.2 H30.5 M24 2.2 L20.5 4.8 L24 7.5" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (t.style === 'plough')
    s += `<rect x="9.5" y="3.4" width="5" height="4" rx="1.6" fill="#ffa51f" stroke="${INK}" stroke-width="1.2"/>`;
  if (t.style === 'tram')
    s += `<rect x="14" y="3.5" width="20" height="5.5" rx="1.5" fill="${hex(t.roof)}" stroke="${INK}" stroke-width="1.5"/>`;
  s += f.body.replace('/>', ` fill="${body}"/>`);
  s += `<g clip-path="url(#${id})">`;
  // The tram's cream lower half; everyone's dark apron under the front.
  if (t.style === 'tram') s += `<rect x="0" y="27" width="48" height="16" fill="${hex(t.accent)}"/>`;
  s += `<rect x="0" y="37.5" width="48" height="5" fill="${hex(t.skirt)}"/>`;
  // The band round the front at the lamps (the rainbow's in its four colours).
  if (t.style === 'rainbow')
    ['#f39c12', '#f6c218', '#2ea84f', '#2e86de'].forEach((c, k) => {
      s += `<rect x="0" y="${27.5 + k * 1.2}" width="48" height="1.25" fill="${c}"/>`;
    });
  else if (t.style !== 'tram') s += `<rect x="0" y="${band}" width="48" height="4.8" fill="${stripe}"/>`;
  else s += `<rect x="0" y="27" width="48" height="1.2" fill="${body}"/>`;
  s += '</g>';
  // The windscreen in its dark frame, the driver inside.
  const frame = t.style === 'tram' ? body : MASK;
  if (warm) s += '<g transform="translate(0 0.3) scale(1 0.88)">';
  s += `<path d="${f.ws}" fill="${warm ? WARM : GLASS}" stroke="${frame}" stroke-width="2.6" stroke-linejoin="round"/>`;
  if (t.style === 'tram') s += `<path d="M20 11.5 V24 M28 11.5 V24" stroke="${INK}" stroke-width="1.4"/>`;
  s += `<path d="M19.5 23.4 Q24 19.6 28.5 23.4Z" fill="${CAP}"/><circle cx="24" cy="18.6" r="2.5" fill="${SKIN}"/><path d="M21.3 17.4 Q24 14.4 26.7 17.4Z" fill="${CAP}"/>`;
  if (warm) s += '</g>';
  if (f.display)
    s += `<rect x="17" y="7.9" width="14" height="2.4" rx="0.8" fill="${MASK}"/><rect x="21" y="8.6" width="8" height="1" fill="${hex(t.accent)}"/>`;
  // Lamps: a cluster on each side (tail lamp, head lamp, small lamp), the tram's one big lamp.
  if (t.style === 'tram') {
    s += `<circle cx="24" cy="34" r="3" fill="${LAMP}" stroke="${INK}" stroke-width="1.2"/>`;
    s += `<circle cx="14" cy="34" r="1.1" fill="${TAIL}"/><circle cx="34" cy="34" r="1.1" fill="${TAIL}"/>`;
  } else
    for (const side of [-1, 1]) {
      const cx = 24 + side * 10.4;
      const ly = band + 2.4;
      s += `<rect x="${cx - 4.6}" y="${ly - 2.1}" width="9.2" height="4.2" rx="1.8" fill="${MASK}"/>`;
      s += `<circle cx="${cx + side * 2.6}" cy="${ly}" r="1" fill="${TAIL}"/>`;
      s += `<circle cx="${cx - side * 0.1}" cy="${ly}" r="1.6" fill="${LAMP}"/>`;
      s += `<circle cx="${cx - side * 2.6}" cy="${ly}" r="0.85" fill="${LAMP}"/>`;
    }
  // The snowplough's hazard bars between its lamps, the night train's moon and star by its windscreen.
  if (t.style === 'plough')
    for (let x = 18.4; x < 29; x += 2.6)
      s += `<path d="M${x} 32.2 L${x + 2} 27.6" stroke="${INK}" stroke-width="1.2"/>`;
  if (warm) s += moon(13.6, 25.7, 2.7, stripe) + star(34.4, 25.7, 3.1, stripe);
  s += f.body.replace('/>', ` fill="none" stroke="${INK}" stroke-width="2"/>`);
  // Coupler and bogies; the snowplough's blade in front.
  s += `<rect x="21" y="40.5" width="6" height="2.6" rx="1" fill="#30353d" stroke="${INK}" stroke-width="1"/>`;
  s += `<path d="M16 41 L12 46.5 M32 41 L36 46.5" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  if (t.style === 'plough')
    s +=
      `<path d="M6 47 L24 39 L42 47Z" fill="#ffd23f" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` +
      `<path d="M12.5 45 L16 41.5 M21 42.5 L24 40 L27 42.5 M32 41.5 L35.5 45" stroke="${INK}" stroke-width="2"/>`;
  return svg(s);
}

/** The chimney on a steam engine's side picture, centred at x (top of the smokebox at y). */
function chimney(t: SteamSet, x: number, y: number): string {
  const o = `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"`;
  const sb = hex(t.smokebox);
  const tr = hex(t.trim);
  switch (t.chimney) {
    case 'balloon':
      return `<path d="M${x - 2} ${y} V${y - 5} L${x - 5.5} ${y - 11} H${x + 5.5} L${x + 2} ${y - 5} V${y}Z" fill="${sb}" ${o}/><rect x="${x - 6.2}" y="${y - 12.4}" width="12.4" height="2" rx="0.8" fill="${tr}" ${o}/>`;
    case 'capped':
      return `<rect x="${x - 2.6}" y="${y - 5.5}" width="5.2" height="5.5" fill="${sb}" ${o}/><rect x="${x - 3.8}" y="${y - 7.4}" width="7.6" height="2.4" rx="0.8" fill="${tr}" ${o}/>`;
    case 'bell':
      return `<path d="M${x - 2.2} ${y} V${y - 4} Q${x - 3.2} ${y - 7.5} ${x - 4.6} ${y - 10} H${x + 4.6} Q${x + 3.2} ${y - 7.5} ${x + 2.2} ${y - 4} V${y}Z" fill="${sb}" ${o}/><rect x="${x - 5.1}" y="${y - 11.2}" width="10.2" height="1.8" rx="0.8" fill="${tr}" ${o}/>`;
    default:
      return `<rect x="${x - 2.3}" y="${y - 10}" width="4.6" height="10" fill="${sb}" ${o}/><rect x="${x - 3.6}" y="${y - 12}" width="7.2" height="2.6" rx="0.8" fill="${tr}" ${o}/>`;
  }
}

/** A wheel at (x, y), radius r, with its hub; its crank pin at `pin` (or none). */
const wheel = (x: number, y: number, r: number, fill: string, pin: boolean) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="1.6"/>` +
  `<circle cx="${x}" cy="${y}" r="${r * 0.32}" fill="${INK}"/>` +
  (pin ? `<circle cx="${x + r * 0.5}" cy="${y}" r="0.9" fill="${STEEL}"/>` : '');

/**
 * A steam engine from the side, coloured and built like its model: tender or
 * side tanks, the chimney's shape, two big or three smaller driving wheels with
 * their rods, a leading bogie, the cow catcher and the express's decorations.
 */
export function steamSide(t: SteamSet): string {
  const o = (w = 1.6) => `stroke="${INK}" stroke-width="${w}"`;
  const boiler = hex(t.boiler);
  const trim = hex(t.trim);
  const wheels = hex(t.wheels);
  const tank = !t.tender;
  const three = t.drivers === 3;
  const cab0 = tank ? 4.5 : 10.5;
  const cab1 = cab0 + 9;
  let s = '';
  // Smoke out of the chimney.
  s += `<g fill="#eef1f5" stroke="#9aa3ad" stroke-width="1"><circle cx="34" cy="5.5" r="3.6"/><circle cx="27" cy="4.2" r="2.8"/><circle cx="21.5" cy="3.4" r="2"/></g>`;
  // Tender with its coal, or the tank engine's coal bunker behind the cab.
  if (!tank) {
    s += `<path d="M1.8 20.8 q1.4 -3 2.8 0 q1.4 -3.2 2.8 0 q1.2 -2.4 2.4 0Z" fill="#17181b"/>`;
    s += `<rect x="1" y="20.5" width="9.5" height="11" rx="1.4" fill="${boiler}" ${o(1.5)}/>`;
    s += `<path d="M2.2 24 H9.3" stroke="${trim}" stroke-width="1"/>`;
    for (const x of [3.6, 8]) s += wheel(x, 36.5, 2.6, wheels, false);
  } else {
    s += `<path d="M1.4 22.4 q1 -2.4 2 0 q0.8 -2 1.6 0Z" fill="#17181b"/>`;
    s += `<rect x="1" y="22" width="4" height="9.5" rx="1" fill="${boiler}" ${o(1.4)}/>`;
  }
  // Boiler with its bands and dome, smokebox, chimney.
  const b0 = cab1 - 0.5;
  s += chimney(t, 39.2, 19);
  s += `<rect x="${b0}" y="19.5" width="${38 - b0}" height="11" rx="4" fill="${boiler}" ${o(2)}/>`;
  for (const x of [b0 + (38 - b0) * 0.35, b0 + (38 - b0) * 0.7])
    s += `<path d="M${x} 20 V30" stroke="${trim}" stroke-width="1.8"/>`;
  s += `<path d="M${b0 + 6} 19.8 a3 3 0 0 1 6 0Z" fill="${trim}" ${o(1)}/>`;
  s += `<rect x="36" y="18.5" width="6.5" height="12.5" rx="2" fill="${hex(t.smokebox)}" ${o(2)}/>`;
  // The tank engine's water tank along the boiler.
  if (tank) {
    s += `<rect x="${cab1}" y="22.5" width="${33 - cab1}" height="8.8" rx="1.2" fill="${boiler}" ${o(1.5)}/>`;
    s += `<rect x="${cab1 + 1.5}" y="24" width="${30 - cab1}" height="5.6" rx="0.6" fill="none" stroke="${trim}" stroke-width="0.8"/>`;
  }
  // Cab, its window and roof.
  s += `<rect x="${cab0}" y="12.5" width="9" height="18.5" rx="1.5" fill="${hex(t.cab)}" ${o(2)}/>`;
  s += `<rect x="${cab0 + 2}" y="15.2" width="5" height="5.2" rx="1" fill="${t.express ? '#ffa14a' : '#1d2633'}"/>`;
  s += `<rect x="${cab0 - 1.4}" y="10.9" width="${cab1 - cab0 + 2.8}" height="2.8" rx="1.2" fill="${hex(t.roof)}" ${o(1.5)}/>`;
  // Head lamp (the express's big round one), its bell and wreath.
  if (t.express) {
    s += `<circle cx="42" cy="15.6" r="2.5" fill="${LAMP}" stroke="${trim}" stroke-width="1.2"/>`;
    s += `<path d="M31.6 19.6 Q31.8 16.4 33 16.2 Q34.2 16.4 34.4 19.6Z" fill="#d4a537" ${o(0.8)}/>`;
    s += `<circle cx="42.6" cy="24.6" r="2.2" fill="none" stroke="#1d5e3a" stroke-width="1.6"/><circle cx="42.6" cy="26.8" r="0.8" fill="#d8342b"/>`;
  } else s += `<rect x="40.6" y="15.4" width="3.6" height="3.4" rx="0.8" fill="${LAMP}" ${o(1)}/>`;
  // Running board with its lining.
  s += `<rect x="${cab0 - 1}" y="31" width="${46 - cab0}" height="2.4" fill="${INK}"/>`;
  s += `<path d="M${cab0} 32.6 H44" stroke="${trim}" stroke-width="0.7"/>`;
  // Wheels: the drivers with their rods, the carrying wheels, the cylinder in front.
  const drivers = three ? [cab0 + 10, cab0 + 18.5, cab0 + 27] : [cab0 + 9.5, cab0 + 20];
  const r = three ? 4.2 : 5.2;
  const dy = 38.4 - (three ? 0 : 0.9);
  const cyl = three ? Math.min(drivers[2]! + 6, 43.5) : 39;
  s += `<rect x="${cyl - 3}" y="33.4" width="6" height="4" rx="1.6" fill="${boiler}" ${o(1.3)}/>`;
  if (!three) for (const x of [38.6, 44]) s += wheel(x, 40, 2.6, wheels, false);
  s += wheel(cab0 + 2.5, 40.2, 2.4, wheels, false);
  for (const x of drivers) s += wheel(x, dy, r, wheels, true);
  const pin = r * 0.5;
  s += `<path d="M${drivers[0]! + pin} ${dy} H${drivers[drivers.length - 1]! + pin}" stroke="${STEEL}" stroke-width="1.8" stroke-linecap="round"/>`;
  s += `<path d="M${drivers[drivers.length - 1]! + pin} ${dy} L${cyl - 3} 35.4" stroke="${STEEL}" stroke-width="1.4" stroke-linecap="round"/>`;
  if (t.cowcatcher)
    s += `<path d="M44.6 33.4 L47.8 41.6 H42.6Z" fill="${trim}" ${o(1.4)} stroke-linejoin="round"/><path d="M45.2 36 L44.2 41.4 M46.4 38.6 L45.9 41.4" stroke="${INK}" stroke-width="0.8"/>`;
  return svg(s);
}

/** The picture of a detailed train in the depot and the album. */
export const detailedIcon = (t: TrainSet): string => (t.kind === 'metro' ? metroFront(t) : steamSide(t));

// ---------- the workshop ----------

/** A sticker spot on the workshop's picture (fractions of its width and height). */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

const W = 320;
const CAR = 6.2;

/** A rectangle with its own corner radii (top left, top right, bottom right, bottom left). */
function rr(x0: number, y0: number, x1: number, y1: number, r: [number, number, number, number]): string {
  const [a, b, c, d] = r;
  return (
    `M${x0 + a} ${y0} H${x1 - b} Q${x1} ${y0} ${x1} ${y0 + b} V${y1 - c} Q${x1} ${y1} ${x1 - c} ${y1} ` +
    `H${x0 + d} Q${x0} ${y1} ${x0} ${y1 - d} V${y0 + a} Q${x0} ${y0} ${x0 + a} ${y0}Z`
  );
}

/** A metro car's windows (car-local metres, + towards the front), like the model's (metroDetail carPlan). */
function metroWindows(first: boolean, last: boolean): [number, number][] {
  const L = 3.1;
  const noseFront = first;
  const noseBack = last && !first;
  const xa = noseBack ? -2.25 : -L;
  const xb = noseFront ? 2.25 : L;
  const bays: [number, number, number, number][] = [
    [xa, -2.07, noseBack ? 0.6 : 0.14, 0.13],
    [-0.83, 0.83, 0.13, 0.13],
    [2.07, xb, 0.13, noseFront ? 0.6 : 0.14],
  ];
  return bays
    .filter(([b0, b1, p0, p1]) => b1 - p1 - (b0 + p0) > 0.3)
    .map(([b0, b1, p0, p1]) => [b0 + p0, b1 - p1]);
}

/** The whole train from the side for the workshop (front to the left), and where its stickers are. */
export function trainSidePicture(
  t: TrainSet,
  stickers: readonly StickerId[],
): { svg: string; spots: Spot[] } {
  const n = t.cars;
  const gap = 5;
  const cw = (W - 16 - gap * (n - 1)) / n;
  // One scale both ways (metres to the picture), so the train has its true shape.
  const px = cw / CAR;
  const py = px;
  const ch = 2.6 * px;
  // As tall as the train (with its chimney or pantographs), the rails at the bottom.
  const H = Math.round((t.kind === 'metro' ? 3.75 : 4.55) * px + 18);
  const base = H - 9;
  const carX = (k: number) => 8 + k * (cw + gap) + cw / 2;
  // Height in metres above the rails (the model's) to the picture.
  const Y = (m: number) => base - (m - 0.5) * py;
  let s = '';
  const doors: { cx: number; y: number }[] = [];
  if (t.kind === 'metro') {
    for (let k = 0; k < n; k++) {
      const cx = carX(k);
      const X = (m: number) => cx - m * px;
      const first = k === 0;
      const last = k === n - 1;
      const body = hex(t.carBodies?.[k] ?? t.body);
      const r: [number, number, number, number] = [
        first ? ch * 0.38 : 5,
        last ? ch * 0.38 : 5,
        last ? 8 : 5,
        first ? 8 : 5,
      ];
      const x0 = cx - cw / 2;
      const x1 = cx + cw / 2;
      const y0 = Y(3.1);
      const y1 = Y(0.64);
      // Tram: a clerestory on the roof; everyone: pantographs where the model has them.
      if (t.style === 'tram')
        s += `<rect x="${x0 + cw * 0.18}" y="${y0 - 5}" width="${cw * 0.64}" height="6" rx="2" fill="${hex(t.roof)}" stroke="${INK}" stroke-width="2"/>`;
      if (first || (last && n > 2)) {
        const pxx = X(first ? -1.35 : 1.35);
        s += `<path d="M${pxx - 9} ${y0 - 9} H${pxx + 9} M${pxx} ${y0 - 9} L${pxx - 6} ${y0 - 4} L${pxx} ${y0}" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      s += `<path d="${rr(x0, y0, x1, y1, r)}" fill="${body}" stroke="${INK}" stroke-width="3"/>`;
      if (t.style === 'tram')
        s += `<rect x="${x0 + 2}" y="${Y(1.4)}" width="${cw - 4}" height="${Y(0.84) - Y(1.4)}" fill="${hex(t.accent)}"/>`;
      // Windows (warm on the night train), the band under them, the doors.
      for (const [w0, w1] of metroWindows(first, last))
        s += `<rect x="${X(w1)}" y="${Y(2.48)}" width="${(w1 - w0) * px}" height="${Y(1.62) - Y(2.48)}" rx="2.5" fill="${t.style === 'night' ? WARM : '#1d2633'}" stroke="${INK}" stroke-width="1.5"/>`;
      if (t.style !== 'tram') {
        const band = t.style === 'rainbow' ? hex(t.stripe) : hex(t.stripe);
        s += `<rect x="${x0 + (first ? ch * 0.2 : 2)}" y="${Y(1.26)}" width="${cw - (first ? ch * 0.2 : 2) - (last ? ch * 0.2 : 2)}" height="${Y(0.98) - Y(1.26)}" fill="${band}"/>`;
      }
      if (t.style === 'night')
        for (const [w0, w1] of metroWindows(first, last))
          s += star(X((w0 + w1) / 2), Y(1.44), Math.min(5, cw * 0.05), hex(t.accent));
      for (const d of [-1.45, 1.45]) {
        const dx = X(d);
        s += `<rect x="${dx - 0.62 * px}" y="${Y(2.59)}" width="${1.24 * px}" height="${Y(0.64) - Y(2.59)}" fill="${hex(t.doors)}" stroke="${INK}" stroke-width="1.5"/>`;
        s += `<path d="M${dx} ${Y(2.59)} V${Y(0.64)}" stroke="${INK}" stroke-width="1.2"/>`;
        for (const sx of [-1, 1])
          s += `<rect x="${dx + sx * 0.31 * px - 0.12 * px}" y="${Y(2.4)}" width="${0.24 * px}" height="${Y(1.62) - Y(2.4)}" rx="1" fill="${t.style === 'night' ? WARM : '#1d2633'}"/>`;
        doors.push({ cx: dx, y: Y(0.64) });
      }
      // The noses: windscreen and lamps at the front and at the back.
      for (const [end, on] of [
        [1, first],
        [-1, last && n > 1],
      ] as const) {
        if (!on) continue;
        const ex = X(end * 3.0);
        const wx = X(end * 2.55);
        s += `<path d="M${wx} ${Y(2.55)} L${ex + end * -1} ${Y(2.2)} L${ex} ${Y(1.62)} L${wx} ${Y(1.62)}Z" fill="${t.style === 'night' ? WARM : GLASS}" stroke="${MASK}" stroke-width="2"/>`;
        s += `<circle cx="${X(end * 2.9)}" cy="${Y(1.12)}" r="${Math.max(1.6, cw * 0.022)}" fill="${end > 0 ? LAMP : TAIL}" stroke="${INK}" stroke-width="1"/>`;
      }
      if (t.style === 'plough' && first)
        s += `<path d="M${x0 - 6} ${y1 + 6} L${x0 + 4} ${y1 - 10} L${x0 + 12} ${y1 - 10} L${x0 + 12} ${y1 + 6}Z" fill="#ffd23f" stroke="${INK}" stroke-width="2"/><path d="M${x0 - 1} ${y1 + 5} L${x0 + 5} ${y1 - 6} M${x0 + 5} ${y1 + 5} L${x0 + 10} ${y1 - 5}" stroke="${INK}" stroke-width="2.5"/><rect x="${X(2.2) - 3}" y="${y0 - 6}" width="6" height="5" rx="2" fill="#ffa51f" stroke="${INK}" stroke-width="1.5"/>`;
      // Bogies and wheels.
      for (const b of [-2.0, 2.0])
        for (const w of [-0.65, 0.65])
          s += `<circle cx="${X(b + w)}" cy="${y1 + 5}" r="${Math.max(3.5, cw * 0.05)}" fill="${INK}"/>`;
    }
  } else {
    const coaches = t.cars - 1 - (t.tender ? 1 : 0);
    let k = 0;
    // The engine, its front to the left.
    {
      const cx = carX(k++);
      const X = (m: number) => cx - m * px;
      s += steamEngineSide(t, X, Y, px, py);
    }
    if (t.tender) {
      const cx = carX(k++);
      const X = (m: number) => cx - m * px;
      s += `<path d="M${X(2.5)} ${Y(2.42)} q${px * 0.6} ${-py * 0.5} ${px * 1.2} 0 q${px * 0.6} ${-py * 0.6} ${px * 1.2} 0 q${px * 0.6} ${-py * 0.5} ${px * 1.2} 0 q${px * 0.6} ${-py * 0.5} ${px * 1.2} 0Z" fill="#17181b"/>`;
      s += `<rect x="${X(2.75)}" y="${Y(2.42)}" width="${5.5 * px}" height="${Y(0.98) - Y(2.42)}" rx="4" fill="${hex(t.boiler)}" stroke="${INK}" stroke-width="3"/>`;
      s += `<path d="M${X(2.4)} ${Y(2.1)} H${X(-2.4)} M${X(2.4)} ${Y(1.2)} H${X(-2.4)}" stroke="${hex(t.trim)}" stroke-width="2"/>`;
      for (const w of [-1.9, 0, 1.9]) s += wheel(X(w), Y(0.45), 0.45 * py, hex(t.wheels), false);
    }
    for (let c = 0; c < coaches; c++) {
      const cx = carX(k++);
      const X = (m: number) => cx - m * px;
      const x0 = X(2.95);
      const x1 = X(-2.95);
      s += `<path d="${rr(x0 - 2, Y(3.2), x1 + 2, Y(2.86), [6, 6, 0, 0])}" fill="${hex(t.coachRoof)}" stroke="${INK}" stroke-width="2.5"/>`;
      s += `<rect x="${x0}" y="${Y(2.86)}" width="${x1 - x0}" height="${Y(1.8) - Y(2.86)}" fill="${hex(t.coach)}" stroke="${INK}" stroke-width="2.5"/>`;
      s += `<rect x="${x0}" y="${Y(1.8)}" width="${x1 - x0}" height="${Y(1.0) - Y(1.8)}" fill="${hex(t.coachLower)}" stroke="${INK}" stroke-width="2.5"/>`;
      s += `<path d="M${x0} ${Y(1.8)} H${x1}" stroke="${hex(t.trim)}" stroke-width="2"/>`;
      if (t.coachBand !== undefined)
        s += `<rect x="${x0 + 1}" y="${Y(2.84)}" width="${x1 - x0 - 2}" height="${Y(2.66) - Y(2.84)}" fill="${hex(t.coachBand)}"/>`;
      for (const w of [-1.35, -0.45, 0.45, 1.35])
        s += `<rect x="${X(w + 0.31)}" y="${Y(2.64)}" width="${0.62 * px}" height="${Y(1.95) - Y(2.64)}" rx="2" fill="${t.express ? WARM : '#1d2633'}"/>`;
      for (const d of [-2.2, 2.2]) {
        s += `<rect x="${X(d + 0.42)}" y="${Y(2.8)}" width="${0.84 * px}" height="${Y(1.08) - Y(2.8)}" fill="${hex(t.coachLower)}" stroke="${INK}" stroke-width="1.5"/>`;
        s += `<path d="M${X(d)} ${Y(2.8)} V${Y(1.08)}" stroke="${INK}" stroke-width="1"/>`;
        doors.push({ cx: X(d), y: Y(1.08) });
      }
      if (t.express)
        for (let b = 0; b < 7; b++)
          s += `<circle cx="${x0 + ((b + 0.5) * (x1 - x0)) / 7}" cy="${Y(2.86)}" r="1.6" fill="${['#ff3b30', '#34c759', '#ffd23f', '#32ade6'][b % 4]}"/>`;
      for (const w of [-2.0, 2.0])
        for (const ww of [-0.58, 0.58])
          s += `<circle cx="${X(w + ww)}" cy="${Y(0.36)}" r="${0.36 * py}" fill="${INK}"/>`;
    }
  }
  // The stickers, where the model has them.
  const spots: Spot[] = [];
  const slots = stickerSlots(t, stickers.length);
  const first = t.kind === 'metro' ? 0 : 1 + (t.tender ? 1 : 0);
  const sy = t.kind === 'metro' ? Y(1.23) : Y(1.44);
  // Bigger than on the model (to see them and tap them), in the same places.
  const size = Math.min(t.kind === 'metro' ? 26 : 30, px * (t.kind === 'metro' ? 1.45 : 1.65));
  stickers.forEach((id, i) => {
    const slot = slots[i];
    if (!slot) return;
    const x = carX(first + slot.car) - slot.x * px;
    const x0 = x - size / 2;
    const y0 = sy - size / 2;
    s += `<rect x="${x0 - 1.5}" y="${y0 - 1.5}" width="${size + 3}" height="${size + 3}" rx="4" fill="#fff"/>`;
    s += `<svg x="${x0}" y="${y0}" width="${size}" height="${size}" viewBox="0 0 48 48">${inner(STICKER_ART[id])}</svg>`;
    spots.push({ x: (x0 - 2) / W, y: (y0 - 2) / H, w: (size + 4) / W, h: (size + 4) / H });
  });
  void doors;
  void ch;
  return { svg: svg(s, `0 0 ${W} ${H}`), spots };
}

/** The steam engine on the workshop's picture (front to the left): X and Y map metres to the picture. */
function steamEngineSide(
  t: SteamSet,
  X: (m: number) => number,
  Y: (m: number) => number,
  px: number,
  py: number,
): string {
  const boiler = hex(t.boiler);
  const trim = hex(t.trim);
  const wheels = hex(t.wheels);
  const three = t.drivers === 3;
  const R = three ? 0.58 : 0.72;
  const deck = R * 2 + 0.14;
  const by = deck + 0.86;
  const tank = !t.tender;
  const cabBack = tank ? -2.36 : -2.98;
  let s = '';
  // Chimney (by shape), dome, boiler, smokebox and its door.
  const top = by + 0.8;
  const cx = X(2.35);
  const ch: Record<SteamSet['chimney'], [number, number, number]> = {
    stack: [0.28, 0.37, 1.05],
    balloon: [0.24, 0.64, 1.0],
    capped: [0.32, 0.43, 0.6],
    bell: [0.27, 0.46, 0.9],
  };
  const [rb, rt, hc] = ch[t.chimney];
  s += `<path d="M${cx - rb * px} ${Y(top)} L${cx - rt * px} ${Y(top + hc - 0.12)} H${cx + rt * px} L${cx + rb * px} ${Y(top)}Z" fill="${hex(t.smokebox)}" stroke="${INK}" stroke-width="2"/>`;
  s += `<rect x="${cx - (rt + 0.04) * px}" y="${Y(top + hc)}" width="${(rt + 0.04) * 2 * px}" height="${0.14 * py}" rx="2" fill="${trim}" stroke="${INK}" stroke-width="1.5"/>`;
  s += `<path d="M${X(1.05)} ${Y(top - 0.05)} a${0.33 * px} ${0.4 * py} 0 0 1 ${0.66 * px} 0Z" fill="${trim}" stroke="${INK}" stroke-width="1.5"/>`;
  s += `<rect x="${X(1.86)}" y="${Y(by + 0.8)}" width="${(1.86 + 1.28) * px}" height="${1.6 * py}" rx="${0.5 * py}" fill="${boiler}" stroke="${INK}" stroke-width="2.5"/>`;
  for (const b of [0.3, 1.25])
    s += `<path d="M${X(b)} ${Y(by + 0.78)} V${Y(by - 0.78)}" stroke="${trim}" stroke-width="2.2"/>`;
  s += `<rect x="${X(2.9)}" y="${Y(by + 0.85)}" width="${1.05 * px}" height="${1.7 * py}" rx="3" fill="${hex(t.smokebox)}" stroke="${INK}" stroke-width="2.5"/>`;
  if (t.express) {
    s += `<circle cx="${X(2.95)}" cy="${Y(top + 0.36)}" r="${0.34 * py}" fill="${LAMP}" stroke="${trim}" stroke-width="2"/>`;
    s += `<circle cx="${X(2.95)}" cy="${Y(by)}" r="${0.32 * py}" fill="none" stroke="#1d5e3a" stroke-width="3"/>`;
  } else
    s += `<rect x="${X(2.95)}" y="${Y(top + 0.25)}" width="${0.3 * px}" height="${0.26 * py}" rx="1" fill="${LAMP}" stroke="${INK}" stroke-width="1.2"/>`;
  // The tank engine's water tanks and bunker; the cab, its window and roof.
  if (tank) {
    s += `<rect x="${X(1.5)}" y="${Y(deck + 1.08)}" width="${(1.5 + 1.25) * px}" height="${1.08 * py}" rx="2" fill="${boiler}" stroke="${INK}" stroke-width="2"/>`;
    s += `<rect x="${X(1.3)}" y="${Y(deck + 0.9)}" width="${2.4 * px}" height="${0.7 * py}" fill="none" stroke="${trim}" stroke-width="1.2"/>`;
    s += `<rect x="${X(-2.4)}" y="${Y(deck + 1.02)}" width="${0.6 * px}" height="${1.02 * py}" fill="${boiler}" stroke="${INK}" stroke-width="2"/>`;
  }
  s += `<rect x="${X(-1.28)}" y="${Y(deck + 1.95)}" width="${(cabBack * -1 - 1.28) * px}" height="${1.95 * py}" rx="2" fill="${hex(t.cab)}" stroke="${INK}" stroke-width="2.5"/>`;
  s += `<rect x="${X(-1.4)}" y="${Y(deck + 1.7)}" width="${0.6 * px}" height="${0.65 * py}" rx="2" fill="${t.express ? '#ffa14a' : '#1d2633'}"/>`;
  s += `<rect x="${X(-1.08) - 2.5}" y="${Y(deck + 2.0) - 2.5}" width="${X(cabBack - 0.15) - X(-1.08) + 5}" height="5" rx="2" fill="${hex(t.roof)}" stroke="${INK}" stroke-width="2"/>`;
  // Running board, cylinder, wheels and rods, the cow catcher.
  s += `<rect x="${X(3.05)}" y="${Y(deck)}" width="${(3.05 - cabBack) * px}" height="${0.16 * py}" fill="${INK}"/>`;
  const drivers = three ? [1.5, 0.2, -1.1] : [0.5, -1.2];
  const small = three ? [-2.45] : [2.5, 1.72, -2.45];
  const cyl = (three ? 2.55 : 2.15) - 0.2;
  const cy = three ? R + 0.05 : 1.0;
  s += `<rect x="${X(cyl + 0.42)}" y="${Y(cy + 0.3)}" width="${0.84 * px}" height="${0.6 * py}" rx="3" fill="${boiler}" stroke="${INK}" stroke-width="1.8"/>`;
  for (const x of small) s += wheel(X(x), Y(three ? 0.36 : 0.34), (three ? 0.36 : 0.34) * py, wheels, false);
  for (const x of drivers) s += wheel(X(x), Y(R), R * py, wheels, true);
  const pin = R * 0.5 * py;
  s += `<path d="M${X(drivers[0]!) + pin} ${Y(R)} H${X(drivers[drivers.length - 1]!) + pin}" stroke="${STEEL}" stroke-width="3" stroke-linecap="round"/>`;
  s += `<path d="M${X(drivers[0]!) + pin} ${Y(R)} L${X(cyl - 0.42)} ${Y(cy)}" stroke="${STEEL}" stroke-width="2.4" stroke-linecap="round"/>`;
  if (t.cowcatcher)
    s += `<path d="M${X(3.05)} ${Y(deck - 0.5)} L${X(3.9)} ${Y(0.13)} H${X(3.05)}Z" fill="${trim}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  return s;
}
