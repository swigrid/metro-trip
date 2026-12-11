/*
 * Models of the Christmas world, our own toy-like designs from simple shapes
 * (no copy of any film, book, character or brand): Santa in his sleigh, the
 * reindeer, presents and the toys in them, elves, snowmen, a polar bear in a
 * scarf, gingerbread houses, Santa's workshop and Christmas trees. Like
 * props.ts, everything faces +x and stands on y = 0.
 */
import type { Rng } from '../core/rng';
import type { GeoBuilder } from './kit';
import { placed } from './props';

export const RED = 0xd8342b;
export const GREEN = 0x1f8a4c;
export const DARK_GREEN = 0x1d5e3a;
export const GOLD = 0xf2c230;
export const WHITE = 0xf7f9fb;
const SKIN = 0xf1c6a5;
const BROWN = 0x8a5a36;
const DARK = 0x22262d;

/** Paper colours of presents, and the ribbon that goes with each. */
export const WRAPS: readonly [number, number][] = [
  [RED, GOLD],
  [GREEN, RED],
  [0x2e86de, WHITE],
  [0xffd23f, RED],
  [0x8e44ad, GOLD],
  [WHITE, RED],
  [0xe84393, WHITE],
];

/** Bulb colours of Christmas lights. */
export const BULBS = [0xff3b30, 0x34c759, 0xffd23f, 0x32ade6, 0xff8ad8] as const;

// ---------- presents and toys ----------

/** A wrapped present `w` wide and `h` high with a ribbon and a bow on top, standing on y = 0. */
export function present(b: GeoBuilder, w: number, h: number, paper: number, ribbon: number): void {
  b.box(w, h, w, paper, { y: h / 2 });
  b.box(w * 1.02, h * 1.01, w * 0.16, ribbon, { y: h / 2 });
  b.box(w * 0.16, h * 1.01, w * 1.02, ribbon, { y: h / 2 });
  // The bow: two loops and a knot.
  for (const s of [-1, 1])
    b.torus(
      w * 0.17,
      w * 0.05,
      ribbon,
      { x: s * w * 0.16, y: h + w * 0.12, rz: s * 0.5 },
      Math.PI * 2,
      5,
      10,
    );
  b.sphere(w * 0.08, ribbon, { y: h + w * 0.05 }, 6, 4);
}

/** The lid of a present, apart (it flies off when the present is unwrapped). */
export function presentLid(b: GeoBuilder, w: number, paper: number, ribbon: number): void {
  b.box(w * 1.06, w * 0.18, w * 1.06, paper, { y: w * 0.09 });
  b.box(w * 1.08, w * 0.19, w * 0.16, ribbon, { y: w * 0.09 });
  b.box(w * 0.16, w * 0.19, w * 1.08, ribbon, { y: w * 0.09 });
  for (const s of [-1, 1])
    b.torus(w * 0.17, w * 0.05, ribbon, { x: s * w * 0.16, y: w * 0.3, rz: s * 0.5 }, Math.PI * 2, 5, 10);
  b.sphere(w * 0.08, ribbon, { y: w * 0.22 }, 6, 4);
}

/** The open box of a present, without its lid. */
export function presentBox(b: GeoBuilder, w: number, h: number, paper: number, ribbon: number): void {
  b.box(w, h, w, paper, { y: h / 2 });
  b.box(w * 1.02, h * 1.01, w * 0.16, ribbon, { y: h / 2 });
  b.box(w * 0.16, h * 1.01, w * 1.02, ribbon, { y: h / 2 });
  b.box(w * 0.9, 0.02, w * 0.9, 0x5a3a2a, { y: h - 0.01 });
}

export function teddy(b: GeoBuilder): void {
  const F = 0xb07a45;
  const L = 0xe0b48a;
  b.sphere(0.42, F, { y: 0.5, sy: 1.1 }, 9, 7);
  b.sphere(0.28, L, { x: 0.2, y: 0.48, sy: 1.1 }, 7, 5);
  b.sphere(0.32, F, { y: 1.08 }, 9, 7);
  b.sphere(0.13, L, { x: 0.27, y: 1.02 }, 7, 5);
  b.sphere(0.05, DARK, { x: 0.39, y: 1.06 }, 5, 4);
  for (const z of [-0.12, 0.12]) b.sphere(0.045, DARK, { x: 0.27, y: 1.16, z }, 5, 4);
  for (const z of [-0.24, 0.24]) {
    b.sphere(0.12, F, { y: 1.34, z }, 7, 5);
    b.sphere(0.13, F, { x: 0.12, y: 0.62, z: z * 1.6 }, 7, 5);
    b.sphere(0.15, F, { x: 0.18, y: 0.14, z: z * 0.9, sx: 1.3 }, 7, 5);
  }
  // A red bow under the chin.
  for (const z of [-0.1, 0.1]) b.sphere(0.08, RED, { x: 0.22, y: 0.82, z, sz: 1.4 }, 6, 4);
}

export function ball(b: GeoBuilder): void {
  b.sphere(0.45, RED, { y: 0.45 }, 12, 9);
  b.torus(0.455, 0.06, WHITE, { y: 0.45 }, Math.PI * 2, 5, 18);
  b.torus(0.455, 0.06, 0x2e86de, { y: 0.45, rx: Math.PI / 2 }, Math.PI * 2, 5, 18);
  b.sphere(0.12, GOLD, { y: 0.9 }, 6, 4);
}

export function toyTrain(b: GeoBuilder): void {
  b.box(0.9, 0.36, 0.5, RED, { y: 0.34 });
  b.cyl(0.2, 0.2, 0.55, 0x2e86de, { x: 0.2, y: 0.62, rz: Math.PI / 2 }, 10);
  b.box(0.32, 0.5, 0.52, 0x2e86de, { x: -0.3, y: 0.72 });
  b.box(0.4, 0.06, 0.6, GOLD, { x: -0.3, y: 0.99 });
  b.cyl(0.07, 0.1, 0.3, DARK, { x: 0.38, y: 0.95 }, 7);
  for (const x of [-0.26, 0.26])
    for (const z of [-0.27, 0.27]) b.cyl(0.15, 0.15, 0.08, GOLD, { x, y: 0.15, z, rx: Math.PI / 2 }, 10);
}

/** The box of a jack-in-the-box, apart: the jack on its spring is `jack`. */
export function jackBox(b: GeoBuilder): void {
  b.box(0.8, 0.7, 0.8, 0x2e86de, { y: 0.35 });
  b.box(0.82, 0.12, 0.82, GOLD, { y: 0.7 });
  b.cyl(0.05, 0.05, 0.3, GOLD, { z: 0.55, y: 0.4, rx: Math.PI / 2 }, 6);
  b.box(0.08, 0.3, 0.08, GOLD, { z: 0.7, y: 0.52 });
}

/** The clown jack on its spring, standing on y = 0 (it pops up out of its box). */
export function jack(b: GeoBuilder): void {
  for (let i = 0; i < 4; i++)
    b.torus(0.18, 0.04, 0xb7bec6, { y: 0.1 + i * 0.13, rx: Math.PI / 2 }, Math.PI * 2, 5, 12);
  b.sphere(0.3, SKIN, { y: 0.85 }, 9, 7);
  b.sphere(0.07, RED, { x: 0.29, y: 0.83 }, 6, 4);
  for (const z of [-0.1, 0.1]) b.sphere(0.04, DARK, { x: 0.25, y: 0.95, z }, 5, 4);
  b.torus(0.1, 0.025, RED, { x: 0.25, y: 0.75, rz: Math.PI / 2 }, Math.PI, 4, 8);
  b.cone(0.26, 0.45, 0xffd23f, { y: 1.27 }, 8);
  b.sphere(0.07, RED, { y: 1.5 }, 5, 4);
  for (const z of [-0.3, 0.3]) b.sphere(0.12, 0xff8a1f, { y: 0.92, z }, 6, 4);
}

export function jackInBox(b: GeoBuilder): void {
  jackBox(b);
  placed(b, { x: 0, z: 0, y: 0.62 }, jack);
}

// ---------- Santa, his sleigh and the reindeer ----------

/** Santa sitting (in his sleigh), facing +x, holding the reins out in front. */
export function santa(b: GeoBuilder): void {
  b.cyl(0.55, 0.62, 0.9, RED, { y: 0.55 }, 10);
  b.cyl(0.64, 0.64, 0.16, WHITE, { y: 0.12 }, 10);
  b.cyl(0.57, 0.57, 0.14, DARK, { y: 0.62 }, 10);
  b.box(0.18, 0.16, 0.2, GOLD, { x: 0.55, y: 0.62 });
  b.box(0.12, 0.85, 0.24, WHITE, { x: 0.55, y: 0.5 });
  // Head, beard, nose, eyes and the hat.
  b.sphere(0.34, SKIN, { y: 1.3 }, 10, 8);
  b.sphere(0.36, WHITE, { x: 0.12, y: 1.12, sy: 1.15, sx: 0.9 }, 10, 8);
  b.cone(0.28, 0.5, WHITE, { x: 0.22, y: 0.88, rz: Math.PI }, 8);
  b.sphere(0.08, 0xf09a8a, { x: 0.36, y: 1.32 }, 6, 4);
  for (const z of [-0.12, 0.12]) b.sphere(0.04, DARK, { x: 0.3, y: 1.42, z }, 5, 4);
  b.torus(0.3, 0.07, WHITE, { y: 1.52, rx: Math.PI / 2 }, Math.PI * 2, 5, 14);
  b.cone(0.3, 0.6, RED, { x: -0.12, y: 1.8, rz: 0.45 }, 9);
  b.sphere(0.11, WHITE, { x: -0.38, y: 2.0 }, 6, 4);
  // Arms reaching for the reins, white cuffs and black mittens.
  for (const z of [-0.48, 0.48]) {
    b.box(0.6, 0.2, 0.2, RED, { x: 0.28, y: 0.85, z, rz: -0.3 });
    b.cyl(0.12, 0.12, 0.1, WHITE, { x: 0.56, y: 0.74, z, rz: Math.PI / 2 }, 8);
    b.sphere(0.11, DARK, { x: 0.66, y: 0.72, z }, 6, 4);
  }
}

/** The sleigh: a red body with a curled front, golden runners, a sack of presents behind Santa. */
export function sleighBody(b: GeoBuilder): void {
  b.box(2.4, 0.7, 1.5, RED, { y: 0.75 });
  b.box(2.42, 0.12, 1.52, GOLD, { y: 1.12 });
  b.box(0.3, 1.2, 1.5, RED, { x: -1.15, y: 1.0 });
  b.torus(0.45, 0.16, RED, { x: 1.25, y: 0.95, rx: Math.PI / 2, ry: 0 }, Math.PI, 6, 12);
  b.box(2.2, 0.1, 1.3, DARK_GREEN, { y: 1.08 });
  // Runners with curls at the front, on struts.
  for (const z of [-0.65, 0.65]) {
    b.box(2.8, 0.1, 0.12, GOLD, { y: 0.1, z });
    b.torus(0.32, 0.06, GOLD, { x: 1.4, y: 0.42, z }, Math.PI * 1.2, 5, 12);
    for (const x of [-0.8, 0.6]) b.box(0.1, 0.4, 0.1, GOLD, { x, y: 0.3, z });
  }
  // The sack, with presents peeking out.
  b.sphere(0.75, 0x9a6a3a, { x: -0.6, y: 1.55, sy: 1.1 }, 9, 7);
  b.box(0.42, 0.42, 0.42, GREEN, { x: -0.5, y: 2.2, ry: 0.4 });
  b.box(0.36, 0.3, 0.36, 0xffd23f, { x: -0.85, y: 2.15, z: 0.3, ry: 0.9 });
  b.box(0.3, 0.36, 0.3, 0x2e86de, { x: -0.7, y: 2.1, z: -0.35, ry: 0.2 });
}

/** A reindeer (our own: brown with a white chest, a dark nose), facing +x, legs on y = 0. */
export function reindeer(b: GeoBuilder): void {
  const F = 0x9a6a3e;
  b.sphere(0.6, F, { y: 1.25, sx: 1.6, sy: 0.85, sz: 0.85 }, 10, 7);
  b.sphere(0.35, 0xf2e6d0, { x: 0.65, y: 1.2, sx: 0.8 }, 7, 5);
  for (const [x, z] of [
    [0.55, -0.25],
    [0.55, 0.25],
    [-0.6, -0.25],
    [-0.6, 0.25],
  ] as const) {
    b.box(0.14, 1.0, 0.14, F, { x, y: 0.55, z });
    b.box(0.17, 0.12, 0.17, 0x3a2a1a, { x, y: 0.06, z });
  }
  b.box(0.3, 0.75, 0.3, F, { x: 0.9, y: 1.7, rz: -0.5 });
  b.sphere(0.3, F, { x: 1.2, y: 2.05, sx: 1.4, sy: 0.9 }, 8, 6);
  b.sphere(0.09, 0x2b1d14, { x: 1.6, y: 2.0 }, 6, 4);
  for (const z of [-0.14, 0.14]) {
    b.sphere(0.045, DARK, { x: 1.38, y: 2.15, z }, 5, 4);
    b.cone(0.07, 0.25, F, { x: 1.05, y: 2.25, z: z * 2, rx: z * 6 }, 5);
    // Antlers: a beam and two tines.
    b.box(0.07, 0.6, 0.07, 0xd9c49a, { x: 1.1, y: 2.5, z: z * 1.4, rx: z * 2.5 });
    b.box(0.06, 0.3, 0.06, 0xd9c49a, { x: 1.22, y: 2.66, z: z * 2.2, rz: -0.8 });
    b.box(0.06, 0.28, 0.06, 0xd9c49a, { x: 1.0, y: 2.78, z: z * 2.6, rz: 0.6 });
  }
  b.sphere(0.12, 0xffffff, { x: -0.95, y: 1.45 }, 6, 4);
  // A red harness with golden bells.
  b.torus(0.42, 0.06, RED, { x: 0.75, y: 1.45, ry: Math.PI / 2, rz: 0.5 }, Math.PI * 2, 5, 12);
  for (const z of [-0.36, 0, 0.36]) b.sphere(0.07, GOLD, { x: 0.82, y: 1.1, z }, 6, 4);
}

// ---------- people of the North Pole ----------

/** An elf in green with a pointy hat, facing +x, sitting (on a sledge) when `sit`. */
export function elf(b: GeoBuilder, coat = GREEN, sit = false): void {
  const y = sit ? -0.35 : 0;
  if (!sit) for (const z of [-0.12, 0.12]) b.box(0.14, 0.4, 0.14, RED, { y: 0.2, z });
  else for (const z of [-0.12, 0.12]) b.box(0.45, 0.13, 0.14, RED, { x: 0.15, y: 0.08, z });
  b.cyl(0.24, 0.3, 0.55, coat, { y: y + 0.65 }, 8);
  b.cyl(0.31, 0.31, 0.07, DARK, { y: y + 0.5 }, 8);
  b.sphere(0.24, SKIN, { y: y + 1.12 }, 8, 6);
  for (const z of [-0.23, 0.23]) b.cone(0.06, 0.22, SKIN, { y: y + 1.15, z, rx: z > 0 ? -1.4 : 1.4 }, 5);
  for (const z of [-0.08, 0.08]) b.sphere(0.035, DARK, { x: 0.21, y: y + 1.17, z }, 4, 3);
  b.cone(0.25, 0.55, RED, { x: -0.06, y: y + 1.5, rz: 0.35 }, 8);
  b.sphere(0.07, GOLD, { x: -0.18, y: y + 1.76 }, 5, 4);
  b.cyl(0.25, 0.25, 0.08, WHITE, { y: y + 1.27 }, 8);
  for (const z of [-0.3, 0.3]) b.box(0.4, 0.12, 0.12, coat, { x: 0.15, y: y + 0.75, z, rz: -0.6 });
}

/** A long red sledge (toboggan) with a curled front, facing +x. */
export function toboggan(b: GeoBuilder): void {
  b.box(2.2, 0.08, 0.7, 0xb5442f, { y: 0.12 });
  b.torus(0.25, 0.05, 0xb5442f, { x: 1.1, y: 0.35, rx: Math.PI / 2 }, Math.PI, 4, 10);
  b.box(2.0, 0.05, 0.05, GOLD, { y: 0.2, z: 0.33 });
  b.box(2.0, 0.05, 0.05, GOLD, { y: 0.2, z: -0.33 });
}

/** A polar bear in a red and white scarf and a bobble hat, standing, facing +x. */
export function polarBear(b: GeoBuilder): void {
  const W = 0xf4f1ea;
  b.sphere(0.9, W, { y: 1.3, sx: 1.45, sy: 0.95 }, 10, 8);
  for (const [x, z] of [
    [0.75, -0.45],
    [0.75, 0.45],
    [-0.75, -0.45],
    [-0.75, 0.45],
  ] as const)
    b.cyl(0.26, 0.3, 0.9, W, { x, y: 0.45, z }, 8);
  b.sphere(0.55, W, { x: 1.35, y: 1.75 }, 10, 8);
  b.sphere(0.27, W, { x: 1.78, y: 1.62, sx: 1.2 }, 8, 6);
  b.sphere(0.1, DARK, { x: 2.08, y: 1.68 }, 6, 4);
  for (const z of [-0.2, 0.2]) {
    b.sphere(0.06, DARK, { x: 1.72, y: 1.92, z }, 5, 4);
    b.sphere(0.15, W, { x: 1.2, y: 2.22, z: z * 1.7 }, 6, 4);
  }
  // The scarf with its end blowing back, and a bobble hat.
  b.torus(0.48, 0.13, RED, { x: 1.05, y: 1.5, ry: Math.PI / 2, rz: 0.6 }, Math.PI * 2, 6, 14);
  for (let i = 0; i < 3; i++)
    b.box(0.25, 0.1, 0.26, i % 2 ? WHITE : RED, { x: 0.75 - i * 0.24, y: 1.75 - i * 0.05, z: 0.5 });
  b.cyl(0.36, 0.42, 0.3, GREEN, { x: 1.3, y: 2.25 }, 10);
  b.sphere(0.15, WHITE, { x: 1.3, y: 2.5 }, 6, 4);
}

/** A snowman with a scarf and a bobble hat, without its carrot nose (that flies off when it sneezes). */
export function snowmanBody(b: GeoBuilder, scarf = RED): void {
  b.sphere(0.95, WHITE, { y: 0.9 }, 10, 8);
  b.sphere(0.68, WHITE, { y: 2.2 }, 10, 8);
  b.sphere(0.48, WHITE, { y: 3.15 }, 10, 8);
  for (const z of [-0.17, 0.17]) b.sphere(0.06, DARK, { x: 0.42, y: 3.3, z }, 4, 3);
  b.torus(0.18, 0.03, DARK, { x: 0.43, y: 3.0, rz: Math.PI / 2 }, Math.PI, 4, 8);
  for (const y of [2.0, 2.3]) b.sphere(0.07, DARK, { x: 0.66, y, z: 0 }, 4, 3);
  b.cyl(0.42, 0.45, 0.35, scarf, { y: 3.55 }, 10);
  b.sphere(0.16, WHITE, { y: 3.8 }, 6, 4);
  b.torus(0.5, 0.12, scarf, { y: 2.75, rx: Math.PI / 2 }, Math.PI * 2, 5, 12);
  b.box(0.12, 0.6, 0.12, scarf, { x: 0.35, y: 2.45, z: 0.35, rz: 0.2 });
  for (const z of [-1, 1]) b.box(0.06, 0.06, 1.2, 0x6b4a32, { y: 2.3, z: z * 0.95, rx: z * 0.5 });
}

/** The carrot nose alone, pointing +x from its base at the origin. */
export function carrot(b: GeoBuilder): void {
  b.cone(0.1, 0.55, 0xff8a1f, { x: 0.27, rz: -Math.PI / 2 }, 6);
}

// ---------- houses and trees ----------

/** A gingerbread house with white icing, sweets on the roof and lit windows. */
export function gingerbreadHouse(b: GeoBuilder, glow: GeoBuilder, rng: Rng): void {
  const G = 0xb8733a;
  b.box(3.4, 2.4, 3.0, G, { y: 1.2 });
  // The roof: two slopes with thick icing along the eaves.
  for (const s of [-1, 1]) {
    b.box(3.9, 0.22, 2.1, G, { y: 3.05, z: s * 0.82, rx: s * 0.72 });
    b.box(3.95, 0.16, 0.3, WHITE, { y: 2.45, z: s * 1.6, rx: s * 0.72 });
  }
  b.box(4.0, 0.25, 0.3, WHITE, { y: 3.75 });
  for (let i = 0; i < 6; i++)
    b.sphere(0.14, [RED, GREEN, 0xffd23f, 0x2e86de][i % 4]!, { x: -1.5 + i * 0.6, y: 3.9 }, 6, 4);
  // A door and two windows with icing frames, candy-cane posts at the corners.
  b.box(0.06, 1.3, 0.9, 0x6b3a1f, { x: 1.71, y: 0.65 });
  b.box(0.07, 0.12, 1.0, WHITE, { x: 1.72, y: 1.35 });
  for (const z of [-1.0, 1.0]) {
    glow.box(0.05, 0.6, 0.6, 0xffd77a, { x: 1.72, y: 1.55, z });
    b.box(0.07, 0.72, 0.1, WHITE, { x: 1.73, y: 1.55, z });
    b.box(0.07, 0.1, 0.72, WHITE, { x: 1.73, y: 1.55, z });
  }
  for (const z of [-1.55, 1.55]) candyCane(b, { x: 1.75, z, s: 0.8 });
  // Gumdrops along the bottom.
  for (let i = 0; i < 5; i++)
    b.sphere(
      0.16,
      rng.pick([RED, GREEN, 0xffd23f, 0xe84393]),
      { x: 1.75, y: 0.12, z: -1.2 + i * 0.6, sy: 0.7 },
      6,
      4,
    );
}

/** A red and white striped candy cane with its hook, at (x, z), `s` times 2.2 m high. */
export function candyCane(b: GeoBuilder, at: { x: number; z: number; s?: number }): void {
  const s = at.s ?? 1;
  const n = 8;
  const h = 2.2 * s;
  for (let i = 0; i < n; i++)
    b.cyl(0.11 * s, 0.11 * s, h / n, i % 2 ? WHITE : RED, { x: at.x, y: (i + 0.5) * (h / n), z: at.z }, 7);
  b.torus(0.3 * s, 0.11 * s, RED, { x: at.x + 0.3 * s, y: h, z: at.z }, Math.PI, 6, 10);
}

/**
 * Santa's workshop: a long red house with a snowy roof, a big chimney, a
 * wreath on the door and warm light in the windows.
 */
export function workshop(b: GeoBuilder, glow: GeoBuilder): void {
  b.box(5, 3.2, 4, 0xa8302a, { y: 1.6 });
  for (const s of [-1, 1]) {
    b.box(5.6, 0.3, 2.9, 0x3a2a24, { y: 4.0, z: s * 1.15, rx: s * 0.62 });
    b.box(5.65, 0.2, 2.7, WHITE, { y: 4.16, z: s * 1.1, rx: s * 0.62 });
  }
  b.box(0.9, 2.4, 0.9, 0x9a8a7a, { x: -1.4, y: 4.6, z: -0.9 });
  b.box(1.05, 0.22, 1.05, WHITE, { x: -1.4, y: 5.85, z: -0.9 });
  b.box(0.06, 2.0, 1.4, 0x5b3a1f, { x: 2.51, y: 1.0 });
  b.torus(0.4, 0.13, DARK_GREEN, { x: 2.56, y: 1.55, ry: Math.PI / 2 }, Math.PI * 2, 6, 12);
  b.sphere(0.1, RED, { x: 2.6, y: 1.2 }, 5, 4);
  for (const z of [-1.4, 1.4]) {
    glow.box(0.05, 1.0, 0.9, 0xffc861, { x: 2.52, y: 2.0, z });
    b.box(0.07, 1.1, 0.08, WHITE, { x: 2.53, y: 2.0, z });
  }
  for (const x of [-1.2, 0.6]) glow.box(0.9, 1.0, 0.05, 0xffc861, { x, y: 2.0, z: 2.02 });
  for (const x of [-1.2, 0.6]) glow.box(0.9, 1.0, 0.05, 0xffc861, { x, y: 2.0, z: -2.02 });
  // A string of lights along the eaves.
  for (let i = 0; i < 9; i++)
    glow.sphere(0.09, BULBS[i % BULBS.length]!, { x: -2.4 + i * 0.6, y: 3.25, z: 2.2 }, 5, 4);
}

/**
 * A Christmas tree `s` times about 5 m high: tiers of fir with snow, baubles
 * and a golden star. The star goes into `glow`; the string of lights is left
 * to `lights` (the big tree at a station switches its lights on).
 */
export function xmasTree(
  b: GeoBuilder,
  glow: GeoBuilder,
  rng: Rng,
  s = 1,
  lights: GeoBuilder | null = glow,
): void {
  b.cyl(0.25 * s, 0.32 * s, 1 * s, 0x6b4a32, { y: 0.5 * s }, 6);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const r = (2.1 - i * 0.45) * s;
    const y = (1.4 + i * 1.05) * s;
    b.cone(r, 1.8 * s, i % 2 ? DARK_GREEN : 0x24704a, { y, ry: i * 0.4 }, 9);
    b.cone(r * 0.5, 0.6 * s, WHITE, { y: y + 0.62 * s, ry: i * 0.4 }, 9);
    // Baubles round the tier's edge.
    const n = 6 - i;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + i;
      b.sphere(
        0.16 * s,
        rng.pick([RED, GOLD, 0x2e86de, 0xe84393, WHITE]),
        {
          x: Math.cos(a) * r * 0.78,
          y: y - 0.55 * s,
          z: Math.sin(a) * r * 0.78,
        },
        6,
        4,
      );
    }
    if (lights)
      for (let k = 0; k < n + 2; k++) {
        const a = (k / (n + 2)) * Math.PI * 2 + i * 1.7 + 0.3;
        lights.sphere(
          0.1 * s,
          BULBS[(k + i) % BULBS.length]!,
          {
            x: Math.cos(a) * r * 0.62,
            y: y - 0.2 * s,
            z: Math.sin(a) * r * 0.62,
          },
          5,
          4,
        );
      }
  }
  // The star on top.
  const top = (1.4 + tiers * 1.05 + 0.2) * s;
  for (let k = 0; k < 5; k++)
    glow.cone(0.12 * s, 0.45 * s, GOLD, { y: top, rz: (k / 5) * Math.PI * 2, x: 0, z: 0 }, 4);
  glow.sphere(0.2 * s, 0xfff1a0, { y: top }, 6, 4);
}

/** A mug of hot cocoa with a marshmallow, on y = 0. */
export function cocoaMug(b: GeoBuilder, color: number): void {
  b.cyl(0.14, 0.12, 0.3, color, { y: 0.15 }, 10);
  b.cyl(0.125, 0.125, 0.02, 0x5a3220, { y: 0.29 }, 10);
  b.box(0.08, 0.06, 0.08, WHITE, { y: 0.31, x: 0.03 });
  b.torus(0.08, 0.025, color, { x: 0.16, y: 0.15, rx: Math.PI / 2, ry: Math.PI / 2 }, Math.PI * 2, 4, 8);
}

/** A little cocoa stand: a table with a red and white cloth. */
export function cocoaTable(b: GeoBuilder): void {
  b.box(1.6, 0.06, 0.7, 0x8a5a36, { y: 0.9 });
  b.box(1.65, 0.3, 0.75, RED, { y: 0.78 });
  for (let i = 0; i < 4; i++) b.box(0.22, 0.31, 0.76, WHITE, { x: -0.6 + i * 0.4, y: 0.78 });
  for (const x of [-0.7, 0.7])
    for (const z of [-0.28, 0.28]) b.box(0.07, 0.9, 0.07, BROWN, { x, y: 0.45, z });
}

/** A gingerbread man (for what grows in the Christmas world), facing +x. */
export function gingerbreadMan(b: GeoBuilder): void {
  const G = 0xb8733a;
  b.box(0.25, 0.9, 0.7, G, { y: 0.95 });
  b.sphere(0.35, G, { y: 1.65, sx: 0.5 }, 9, 7);
  for (const z of [-0.2, 0.2]) b.box(0.24, 0.65, 0.26, G, { y: 0.32, z, rx: z > 0 ? -0.2 : 0.2 });
  for (const z of [-0.5, 0.5]) b.box(0.24, 0.24, 0.55, G, { y: 1.2, z, rx: z > 0 ? -0.4 : 0.4 });
  for (const z of [-0.12, 0.12]) b.sphere(0.06, WHITE, { x: 0.15, y: 1.75, z }, 5, 4);
  b.torus(0.12, 0.025, WHITE, { x: 0.16, y: 1.58, rz: Math.PI / 2 }, Math.PI, 4, 8);
  for (const y of [0.8, 1.05, 1.3])
    b.sphere(0.07, [RED, GREEN, 0xffd23f][Math.round(y * 4) % 3]!, { x: 0.14, y }, 5, 4);
}
