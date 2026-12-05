import { Group, Matrix4, Mesh, SphereGeometry } from 'three';
import { GeoBuilder, placementMatrix } from './kit';
import { MAT } from './materials';
import type { Rng } from '../core/rng';
import type { TravellerLook } from '../core/passengers';

export interface At {
  x: number;
  z: number;
  y?: number;
  ry?: number;
  s?: number;
}

/** Run `fn` with all geometry placed relative to `at`. */
export function placed(b: GeoBuilder, at: At, fn: (b: GeoBuilder) => void): void {
  const prev = b.base;
  const m = placementMatrix({
    x: at.x,
    y: at.y ?? 0,
    z: at.z,
    ry: at.ry ?? 0,
    sx: at.s ?? 1,
    sy: at.s ?? 1,
    sz: at.s ?? 1,
  });
  b.base = prev ? new Matrix4().multiplyMatrices(prev, m) : m;
  fn(b);
  b.base = prev;
}

/** Build a stand-alone object (for tappables): scenery mesh plus optional glow mesh. */
export function makeObject(fn: (b: GeoBuilder, glow: GeoBuilder) => void, castShadow = true): Group {
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  fn(b, glow);
  const g = new Group();
  const geo = b.build();
  if (geo) {
    const m = new Mesh(geo, MAT.scenery);
    m.castShadow = castShadow;
    g.add(m);
  }
  const gg = glow.build();
  if (gg) g.add(new Mesh(gg, MAT.glow));
  return g;
}

// ---------- plants ----------

export function broadTree(b: GeoBuilder, rng: Rng, color: number): void {
  const h = rng.range(1.2, 1.8);
  b.cyl(0.18, 0.26, h, 0x7a5236, { y: h / 2 }, 5);
  const n = rng.int(2, 3);
  for (let i = 0; i < n; i++) {
    const r = rng.range(1.1, 1.6) * (i === 0 ? 1.15 : 0.85);
    b.ico(r, i % 2 ? color : shadeHex(color, 1.12), {
      x: rng.range(-0.5, 0.5),
      y: h + r * 0.75 + i * 0.6,
      z: rng.range(-0.5, 0.5),
      ry: rng.next() * 3,
    });
  }
}

export function firTree(b: GeoBuilder, rng: Rng, color: number, snow: boolean): void {
  b.cyl(0.16, 0.22, 1, 0x6b4a32, { y: 0.5 }, 5);
  const tiers = 3;
  for (let i = 0; i < tiers; i++) {
    const r = 1.6 - i * 0.42;
    const y = 1.3 + i * 1.15;
    b.cone(r, 1.9, color, { y, ry: i * 0.5 }, 7);
    if (snow) b.cone(r * 0.55, 0.75, 0xf7fafc, { y: y + 0.6, ry: i * 0.5 }, 7);
  }
  void rng;
}

export function palm(b: GeoBuilder, rng: Rng): void {
  const lean = rng.range(0.05, 0.25);
  let x = 0;
  let y = 0;
  for (let i = 0; i < 5; i++) {
    const seg = 1.1;
    b.cyl(
      0.17 - i * 0.015,
      0.21 - i * 0.015,
      seg,
      i % 2 ? 0x9a6b3f : 0x8a5d35,
      { x, y: y + seg / 2, z: 0, rz: -lean * (i / 4) },
      6,
    );
    x += Math.sin(lean * (i / 4)) * seg;
    y += seg * 0.98;
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng.next() * 0.3;
    b.box(2.6, 0.06, 0.55, i % 2 ? 0x3f9a4a : 0x4fae52, {
      x: x + Math.cos(a) * 1.1,
      y: y - 0.25,
      z: Math.sin(a) * 1.1,
      ry: -a,
      rz: -0.35,
    });
  }
  b.sphere(0.2, 0x6b4a2a, { x: x + 0.2, y: y - 0.3, z: 0.1 }, 5, 4);
  b.sphere(0.2, 0x6b4a2a, { x: x - 0.1, y: y - 0.35, z: -0.2 }, 5, 4);
}

export function bush(b: GeoBuilder, rng: Rng, color: number): void {
  const r = rng.range(0.5, 0.9);
  b.ico(r, color, { y: r * 0.6, sy: 0.75, ry: rng.next() * 3 });
}

export function flowers(b: GeoBuilder, rng: Rng): void {
  const cols = [0xff5d73, 0xffd23f, 0xffffff, 0xb57bff, 0xff9a3c];
  b.ico(0.7, 0x4f9a3f, { y: 0.05, sy: 0.25 });
  for (let i = 0; i < 9; i++) {
    const x = rng.range(-1.3, 1.3);
    const z = rng.range(-1.3, 1.3);
    b.box(0.04, 0.22, 0.04, 0x3f7a35, { x, y: 0.11, z });
    b.ico(0.11, rng.pick(cols), { x, y: 0.26, z });
  }
}

export function rock(b: GeoBuilder, rng: Rng, color: number): void {
  const r = rng.range(0.5, 1.4);
  b.dodeca(r, color, { y: r * 0.45, sy: rng.range(0.5, 0.8), ry: rng.next() * 3 });
}

export function mountain(b: GeoBuilder, rng: Rng, color: number, cap: number): void {
  const h = rng.range(24, 46);
  const r = rng.range(16, 26);
  b.cone(r, h, color, { y: h / 2 - 0.5, ry: rng.next() * 3 }, 6);
  b.cone(r * 0.34, h * 0.34, cap, { y: h * 0.83 - 0.5 }, 6);
}

// ---------- buildings ----------

export function farmhouse(b: GeoBuilder, wall: number, roof: number): void {
  b.box(5, 3, 4, wall, { y: 1.5 });
  b.cone(3.9, 2.4, roof, { y: 4.2, ry: Math.PI / 4, sz: 0.78 }, 4);
  b.box(0.9, 1.7, 0.1, 0x6b4a32, { y: 0.85, z: 2.02 });
  for (const x of [-1.6, 1.6]) b.box(0.8, 0.8, 0.1, 0x3d6b8f, { x, y: 1.9, z: 2.02 });
  b.box(0.5, 1.4, 0.5, 0x9a4b3a, { x: 1.4, y: 4.6, z: -0.6 });
}

export function chalet(b: GeoBuilder): void {
  b.box(4.2, 2.6, 3.6, 0x9a6a42, { y: 1.3 });
  b.box(4.25, 0.25, 3.65, 0x7a5236, { y: 1.3 });
  b.cone(3.6, 2.2, 0xf7fafc, { y: 3.7, ry: Math.PI / 4, sz: 0.82 }, 4);
  b.box(0.8, 1.5, 0.1, 0x5a3a24, { y: 0.75, z: 1.82 });
  for (const x of [-1.3, 1.3]) b.box(0.7, 0.7, 0.1, 0xffd77a, { x, y: 1.8, z: 1.82 });
  b.box(0.45, 1.2, 0.45, 0x7f8790, { x: -1.2, y: 4.2, z: -0.5 });
}

// ---------- animals and figures ----------

export function cow(b: GeoBuilder): void {
  const W = 0xf6f4ef;
  const K = 0x2a2a2e;
  b.box(1.9, 0.95, 0.95, W, { y: 1.05 });
  b.box(0.7, 0.55, 0.97, K, { x: 0.15, y: 1.2 });
  b.box(0.45, 0.4, 0.97, K, { x: -0.6, y: 0.95 });
  b.box(0.62, 0.6, 0.6, W, { x: 1.15, y: 1.38 });
  b.box(0.3, 0.3, 0.5, 0xf2b8b0, { x: 1.5, y: 1.25 });
  for (const z of [-0.22, 0.22]) {
    b.box(0.08, 0.25, 0.08, 0xe9dcc0, { x: 1.1, y: 1.78, z, rx: z > 0 ? 0.4 : -0.4 });
    b.box(0.06, 0.08, 0.06, K, { x: 1.46, y: 1.48, z: z * 0.9 });
  }
  for (const [x, z] of [
    [-0.7, -0.3],
    [-0.7, 0.3],
    [0.7, -0.3],
    [0.7, 0.3],
  ] as const)
    b.box(0.2, 0.62, 0.2, W, { x, y: 0.31, z });
  b.box(0.3, 0.2, 0.4, 0xf2b8b0, { x: 0.2, y: 0.52 });
  b.box(0.06, 0.7, 0.06, W, { x: -0.98, y: 0.85, rz: 0.2 });
}

export function duck(b: GeoBuilder, scale = 1): void {
  const Y = 0xffd23f;
  b.sphere(0.45 * scale, Y, { y: 0.32 * scale, sx: 1.35, sy: 0.8 }, 8, 6);
  b.sphere(0.28 * scale, Y, { x: 0.45 * scale, y: 0.78 * scale }, 8, 6);
  b.cone(0.11 * scale, 0.32 * scale, 0xff8a1f, { x: 0.82 * scale, y: 0.76 * scale, rz: -Math.PI / 2 }, 5);
  for (const z of [-0.14, 0.14])
    b.sphere(0.04 * scale, 0x1a1a1a, { x: 0.65 * scale, y: 0.86 * scale, z: z * scale }, 4, 3);
  b.cone(0.18 * scale, 0.3 * scale, Y, { x: -0.62 * scale, y: 0.5 * scale, rz: 0.9 }, 4);
}

export function snowman(b: GeoBuilder): void {
  const W = 0xf9fbfd;
  b.sphere(0.95, W, { y: 0.9 }, 10, 8);
  b.sphere(0.68, W, { y: 2.2 }, 10, 8);
  b.sphere(0.48, W, { y: 3.15 }, 10, 8);
  b.cone(0.1, 0.55, 0xff8a1f, { x: 0.62, y: 3.12, rz: -Math.PI / 2 }, 6);
  for (const z of [-0.17, 0.17]) b.sphere(0.06, 0x1a1a1a, { x: 0.42, y: 3.3, z }, 4, 3);
  for (const y of [2.0, 2.3, 2.6]) b.sphere(0.07, 0x1a1a1a, { x: 0.66, y: y - 0.1 }, 4, 3);
  b.cyl(0.36, 0.36, 0.55, 0x22262d, { y: 3.78 }, 10);
  b.cyl(0.55, 0.55, 0.06, 0x22262d, { y: 3.52 }, 10);
  b.torus(0.5, 0.12, 0xd8342b, { y: 2.75, rx: Math.PI / 2 }, Math.PI * 2, 5, 12);
  b.box(0.12, 0.6, 0.12, 0xd8342b, { x: 0.35, y: 2.45, z: 0.35, rz: 0.2 });
  for (const z of [-1, 1]) b.box(0.06, 0.06, 1.2, 0x6b4a32, { y: 2.3, z: z * 0.95, rx: z * 0.5 });
}

export function person(b: GeoBuilder, rng: Rng): void {
  const shirts = [0xd8342b, 0x2e86de, 0x2ea84f, 0xf39c12, 0x8e44ad, 0x16a085, 0xe84393];
  const skins = [0xf1c6a5, 0xd9a47c, 0xa8724f, 0x7a4e32];
  const hair = [0x2b1d14, 0x6b4a2a, 0xd9b46c, 0x1a1a1a, 0xa0522d];
  const shirt = rng.pick(shirts);
  b.box(0.22, 0.75, 0.22, 0x2d3a4f, { x: 0, y: 0.38, z: -0.13 });
  b.box(0.22, 0.75, 0.22, 0x2d3a4f, { x: 0, y: 0.38, z: 0.13 });
  b.box(0.42, 0.75, 0.6, shirt, { y: 1.12 });
  b.box(0.16, 0.68, 0.16, shirt, { y: 1.12, z: -0.4 });
  b.box(0.16, 0.68, 0.16, shirt, { y: 1.12, z: 0.4 });
  b.sphere(0.24, rng.pick(skins), { y: 1.72 }, 8, 6);
  b.sphere(0.25, rng.pick(hair), { x: -0.04, y: 1.8, sy: 0.7 }, 8, 6);
}

/**
 * A traveller: a passenger with a hat and a backpack, so the child can tell
 * them apart on the platform. The right arm is its own mesh (`arm`, pivoting
 * at the shoulder) so the traveller can wave.
 */
export function makeTraveller(look: TravellerLook): { obj: Group; arm: Group } {
  const obj = makeObject((b) => {
    b.box(0.22, 0.75, 0.22, look.trousers, { x: 0, y: 0.38, z: -0.13 });
    b.box(0.22, 0.75, 0.22, look.trousers, { x: 0, y: 0.38, z: 0.13 });
    b.box(0.42, 0.75, 0.6, look.shirt, { y: 1.12 });
    b.box(0.16, 0.68, 0.16, look.shirt, { y: 1.12, z: -0.4 });
    b.sphere(0.24, look.skin, { y: 1.72 }, 8, 6);
    b.sphere(0.25, look.hair, { x: -0.04, y: 1.8, sy: 0.7 }, 8, 6);
    // A hat with a brim, and a backpack.
    b.cyl(0.38, 0.38, 0.05, look.hat, { y: 1.9 }, 10);
    b.cyl(0.2, 0.24, 0.24, look.hat, { y: 2.02 }, 10);
    b.box(0.26, 0.58, 0.46, look.bag, { x: -0.33, y: 1.12 });
    b.box(0.08, 0.22, 0.32, look.bag, { x: -0.48, y: 0.98 });
  });
  const ab = new GeoBuilder();
  ab.box(0.16, 0.68, 0.16, look.shirt, { y: -0.3 });
  ab.sphere(0.1, look.skin, { y: -0.66 }, 6, 4);
  const arm = new Group();
  arm.add(new Mesh(ab.build()!, MAT.scenery));
  arm.position.set(0, 1.44, 0.4);
  obj.add(arm);
  return { obj, arm };
}

/**
 * Things the child puts on their own station (the workshop), each about a
 * metre or two across, standing at the origin and facing +x (the game turns
 * them to face the track).
 */
export function stationItem(
  b: GeoBuilder,
  glow: GeoBuilder,
  item: 'bench' | 'flowers' | 'lamp' | 'tree' | 'cat' | 'dog',
): void {
  switch (item) {
    case 'bench':
      // Long along the platform (z), the backrest behind (−x).
      b.box(0.6, 0.12, 2.2, 0x8a5a36, { y: 0.5 });
      b.box(0.1, 0.5, 2.2, 0x8a5a36, { x: -0.25, y: 0.85 });
      for (const z of [-0.9, 0.9]) b.box(0.5, 0.5, 0.1, 0x3a3f46, { y: 0.25, z });
      break;
    case 'flowers': {
      b.box(0.6, 0.5, 1.4, 0x8a5a36, { y: 0.25 });
      b.box(0.5, 0.06, 1.3, 0x4a3426, { y: 0.5 });
      const colours = [0xff5aa8, 0xffd23f, 0xe53935, 0x8e24aa, 0xff8a3d];
      colours.forEach((c, i) => {
        const z = -0.5 + i * 0.25;
        b.cyl(0.03, 0.03, 0.35, 0x2f7a35, { y: 0.68, z }, 4);
        b.sphere(0.14, c, { y: 0.9, z }, 6, 4);
      });
      break;
    }
    case 'lamp':
      b.cyl(0.07, 0.1, 2.4, 0x2b2f36, { y: 1.2 }, 6);
      b.cyl(0.22, 0.12, 0.25, 0x2b2f36, { y: 2.55 }, 8);
      glow.sphere(0.2, 0xffe08a, { y: 2.35 }, 8, 6);
      break;
    case 'tree':
      b.cyl(0.35, 0.28, 0.5, 0xc0703f, { y: 0.25 }, 8);
      b.cyl(0.07, 0.09, 1.1, 0x7a5236, { y: 0.95 }, 5);
      b.ico(0.6, 0x3fae4a, { y: 1.85 }, 0);
      break;
    case 'cat':
      b.sphere(0.28, 0xf39c12, { y: 0.3, sx: 1.4, sy: 0.9, sz: 0.9 }, 8, 6);
      b.sphere(0.2, 0xf39c12, { x: 0.38, y: 0.55 }, 8, 6);
      for (const z of [-0.1, 0.1]) b.cone(0.07, 0.16, 0xf39c12, { x: 0.38, y: 0.76, z }, 4);
      b.cyl(0.04, 0.04, 0.5, 0xf39c12, { x: -0.45, y: 0.5, rz: 0.6 }, 4);
      for (const z of [-0.07, 0.07]) b.sphere(0.03, 0x151a22, { x: 0.56, y: 0.58, z }, 4, 3);
      break;
    default:
      // A dog: brown and white, sitting up.
      b.sphere(0.3, 0x8d6e63, { y: 0.4, sx: 1.1, sy: 1.2, sz: 0.9 }, 8, 6);
      b.sphere(0.24, 0x8d6e63, { x: 0.25, y: 0.85 }, 8, 6);
      b.sphere(0.12, 0xf5f5f5, { x: 0.45, y: 0.8, sx: 1.3 }, 6, 4);
      for (const z of [-0.18, 0.18]) b.box(0.14, 0.24, 0.06, 0x5d4037, { x: 0.2, y: 0.85, z });
      b.sphere(0.05, 0x151a22, { x: 0.6, y: 0.82 }, 4, 3);
      for (const z of [-0.08, 0.08]) b.sphere(0.03, 0x151a22, { x: 0.43, y: 0.93, z }, 4, 3);
      b.cyl(0.04, 0.04, 0.35, 0x8d6e63, { x: -0.35, y: 0.45, rz: 1.0 }, 4);
      break;
  }
}

export function boat(b: GeoBuilder, hull: number, sail: number): void {
  b.box(3, 0.6, 1.3, hull, { y: 0.3 });
  b.box(0.9, 0.62, 0.9, hull, { x: 1.6, y: 0.3, ry: Math.PI / 4, sz: 0.7 });
  b.box(3.05, 0.12, 1.35, 0xf7f9fb, { y: 0.62 });
  b.cyl(0.05, 0.06, 3.2, 0x8d949c, { x: -0.1, y: 2.2 }, 5);
  b.cone(1.15, 2.7, sail, { x: 0.45, y: 2.25, sz: 0.12 }, 3);
}

export function lighthouseBody(b: GeoBuilder, glow: GeoBuilder): void {
  b.cyl(2.2, 2.6, 1, 0x9a958c, { y: 0.5 }, 10);
  for (let i = 0; i < 4; i++) {
    b.cyl(1.25 - i * 0.14, 1.39 - i * 0.14, 2.2, i % 2 ? 0xd8342b : 0xf7f9fb, { y: 2.1 + i * 2.2 }, 10);
  }
  b.cyl(1.25, 1.25, 0.2, 0x2b2f36, { y: 10.1 }, 12);
  b.cyl(0.95, 0.95, 0.08, 0x2b2f36, { y: 11.8 }, 12);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.box(0.06, 1.6, 0.06, 0x2b2f36, { x: Math.cos(a) * 0.8, y: 11, z: Math.sin(a) * 0.8 });
  }
  b.cone(1.05, 1.1, 0xd8342b, { y: 12.4 }, 10);
  glow.sphere(0.6, 0xfff1b0, { y: 11 }, 10, 8);
}

export function streetLamp(b: GeoBuilder, glow: GeoBuilder): void {
  b.cyl(0.08, 0.12, 4.2, 0x3a3f46, { y: 2.1 }, 6);
  b.box(0.9, 0.08, 0.08, 0x3a3f46, { x: 0.4, y: 4.15 });
  glow.sphere(0.24, 0xffe08a, { x: 0.82, y: 4.0 }, 8, 6);
}

export function car(b: GeoBuilder, glow: GeoBuilder, color: number): void {
  b.box(3.2, 0.7, 1.5, color, { y: 0.55 });
  b.box(1.8, 0.6, 1.4, color, { x: -0.2, y: 1.15 });
  b.box(1.82, 0.42, 1.42, 0x2b3d55, { x: -0.2, y: 1.15 });
  for (const [x, z] of [
    [-1.05, -0.72],
    [-1.05, 0.72],
    [1.05, -0.72],
    [1.05, 0.72],
  ] as const)
    b.cyl(0.32, 0.32, 0.22, 0x1d1f24, { x, y: 0.32, z, rx: Math.PI / 2 }, 8);
  for (const z of [-0.5, 0.5]) {
    glow.box(0.06, 0.2, 0.3, 0xfff6c8, { x: 1.62, y: 0.6, z });
    glow.box(0.06, 0.18, 0.28, 0xff3b30, { x: -1.62, y: 0.6, z });
  }
}

/** City block with a grid of lit windows. */
export function building(b: GeoBuilder, glow: GeoBuilder, rng: Rng, w: number, d: number, h: number): void {
  const walls = [0x4a5568, 0x5b6a85, 0x3f4a5e, 0x6b5b73, 0x55606e];
  const wall = rng.pick(walls);
  b.box(w, h, d, wall, { y: h / 2 });
  b.box(w + 0.3, 0.35, d + 0.3, 0x2b313b, { y: h + 0.17 });
  if (rng.chance(0.5)) b.cyl(0.7, 0.7, 1.4, 0x6b5240, { x: w * 0.2, y: h + 1, z: -d * 0.2 }, 8);
  if (rng.chance(0.4)) {
    b.box(0.08, 3, 0.08, 0x8d949c, { x: -w * 0.25, y: h + 1.5 });
    glow.sphere(0.14, 0xff3b30, { x: -w * 0.25, y: h + 3.05 }, 5, 4);
  }
  const lit = [0xffd77a, 0xffe7a8, 0xfff1c9, 0xffc861];
  const cols = Math.max(2, Math.floor(w / 1.5));
  const rows = Math.max(2, Math.floor((h - 1) / 2.2));
  for (const face of [0, 1, 2, 3]) {
    const along = face % 2 === 0 ? w : d;
    const n = face % 2 === 0 ? cols : Math.max(2, Math.floor(d / 1.5));
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < n; c++) {
        if (!rng.chance(0.62)) continue;
        const u = ((c + 0.5) / n - 0.5) * along * 0.86;
        const y = 1.6 + r * 2.2;
        const col = rng.pick(lit);
        if (face === 0) glow.box(0.7, 0.9, 0.06, col, { x: u, y, z: d / 2 + 0.02 });
        if (face === 2) glow.box(0.7, 0.9, 0.06, col, { x: u, y, z: -d / 2 - 0.02 });
        if (face === 1) glow.box(0.06, 0.9, 0.7, col, { x: w / 2 + 0.02, y, z: u });
        if (face === 3) glow.box(0.06, 0.9, 0.7, col, { x: -w / 2 - 0.02, y, z: u });
      }
  }
}

export function fence(b: GeoBuilder, length: number): void {
  const n = Math.max(2, Math.round(length / 2));
  for (let i = 0; i <= n; i++) b.box(0.12, 1, 0.12, 0x8a6a48, { x: -length / 2 + (length * i) / n, y: 0.5 });
  for (const y of [0.45, 0.85]) b.box(length, 0.08, 0.06, 0x9a7a58, { y });
}

export function beachUmbrella(b: GeoBuilder, rng: Rng): void {
  b.cyl(0.04, 0.04, 2.3, 0xeeeeee, { y: 1.15 }, 5);
  const c = rng.pick([0xd8342b, 0x2e86de, 0xffd23f, 0x2ea84f]);
  b.cone(1.3, 0.55, c, { y: 2.3 }, 8);
  b.box(1.7, 0.08, 0.6, 0xf7f9fb, { x: 1.2, y: 0.25, rz: 0.1 });
}

function shadeHex(hex: number, f: number): number {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const bl = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | bl;
}

// ---------- meadow extras ----------

export function sheep(b: GeoBuilder): void {
  b.ico(0.75, 0xf4f1ea, { y: 0.95, sx: 1.3, sz: 0.95 }, 1);
  b.box(0.42, 0.48, 0.4, 0x2b2b30, { x: 0.85, y: 1.15 });
  for (const z of [-0.2, 0.2]) b.box(0.18, 0.08, 0.12, 0x2b2b30, { x: 0.8, y: 1.32, z: z * 1.4 });
  for (const [x, z] of [
    [-0.45, -0.25],
    [-0.45, 0.25],
    [0.45, -0.25],
    [0.45, 0.25],
  ] as const)
    b.box(0.14, 0.55, 0.14, 0x2b2b30, { x, y: 0.28, z });
}

/** Windmill tower; the blades are a separate object so they can turn. */
export function windmillTower(b: GeoBuilder): void {
  b.cyl(1.4, 2.2, 7, 0xf2e6d0, { y: 3.5 }, 8);
  b.cone(1.9, 2.2, 0x8a4b2a, { y: 8.1 }, 8);
  b.box(0.9, 1.5, 0.1, 0x6b4a32, { y: 0.75, z: 2.0 });
  b.box(0.6, 0.6, 0.1, 0x3d6b8f, { y: 4.5, z: 1.72 });
}

export function windmillBlades(b: GeoBuilder): void {
  b.cyl(0.25, 0.25, 0.6, 0x5a3a24, { rx: Math.PI / 2 }, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.box(0.25, 4.6, 0.08, 0x6b4a32, { x: Math.sin(a) * 2.4, y: Math.cos(a) * 2.4, z: 0.3, rz: -a });
    b.box(0.9, 3.4, 0.05, 0xf7f3ea, {
      x: Math.sin(a) * 2.7 + Math.cos(a) * 0.5,
      y: Math.cos(a) * 2.7 - Math.sin(a) * 0.5,
      z: 0.33,
      rz: -a,
    });
  }
}

export function balloon(b: GeoBuilder, rng: Rng): void {
  const cols = [0xd8342b, 0xffd23f, 0x2e86de, 0x2ea84f, 0xff8a1f, 0x8e44ad];
  const c1 = rng.pick(cols);
  const c2 = rng.pick(cols.filter((c) => c !== c1));
  for (let i = 0; i < 8; i++) {
    b.addAt(new SphereGeometry(2.6, 2, 10, (i / 8) * Math.PI * 2, Math.PI / 4), i % 2 ? c1 : c2, {
      y: 6,
      sy: 1.2,
    });
  }
  b.cone(1.2, 1.6, c1, { y: 2.9, rx: Math.PI });
  b.box(1.2, 0.9, 1.2, 0x8a6a48, { y: 0.45 });
  for (const [x, z] of [
    [-0.5, -0.5],
    [0.5, -0.5],
    [-0.5, 0.5],
    [0.5, 0.5],
  ] as const)
    b.box(0.04, 1.6, 0.04, 0x5a3a24, { x, y: 1.7, z });
}

// ---------- mountains extras ----------

export function deer(b: GeoBuilder): void {
  const B = 0x9a6a42;
  b.box(1.5, 0.75, 0.6, B, { y: 1.25 });
  b.box(0.4, 0.8, 0.35, B, { x: 0.75, y: 1.75, rz: -0.4 });
  b.box(0.55, 0.35, 0.35, B, { x: 1.0, y: 2.1 });
  b.box(0.3, 0.2, 0.3, 0xf4efe6, { x: -0.8, y: 1.35 });
  for (const z of [-0.15, 0.15]) {
    b.box(0.05, 0.6, 0.05, 0x6b4a32, { x: 0.95, y: 2.55, z: z * 2, rx: z * 2 });
    b.box(0.05, 0.3, 0.05, 0x6b4a32, { x: 1.05, y: 2.65, z: z * 3, rz: -0.6 });
  }
  for (const [x, z] of [
    [-0.55, -0.2],
    [-0.55, 0.2],
    [0.55, -0.2],
    [0.55, 0.2],
  ] as const)
    b.box(0.12, 0.9, 0.12, B, { x, y: 0.45, z });
}

// ---------- sea extras ----------

export function seagull(b: GeoBuilder): void {
  b.sphere(0.25, 0xf7f9fb, { sx: 1.6 }, 6, 4);
  b.sphere(0.15, 0xf7f9fb, { x: 0.35, y: 0.12 }, 6, 4);
  b.cone(0.05, 0.18, 0xffb02e, { x: 0.52, y: 0.1, rz: -Math.PI / 2 }, 4);
  for (const z of [-1, 1]) b.box(0.35, 0.04, 0.8, 0x9aa3ad, { z: z * 0.45, rx: z * 0.25 });
}

export function crab(b: GeoBuilder): void {
  const R = 0xe0472b;
  b.sphere(0.45, R, { y: 0.3, sy: 0.55 }, 8, 5);
  for (const z of [-1, 1]) {
    b.box(0.08, 0.3, 0.08, R, { x: 0.25, y: 0.5, z: z * 0.15 });
    b.sphere(0.07, 0x1a1a1a, { x: 0.25, y: 0.67, z: z * 0.15 }, 4, 3);
    b.sphere(0.17, R, { x: 0.55, y: 0.35, z: z * 0.4, sz: 0.7 }, 6, 4);
    for (let i = 0; i < 3; i++)
      b.box(0.06, 0.06, 0.4, R, { x: -0.2 + i * 0.18, y: 0.15, z: z * 0.5, rx: z * 0.5 });
  }
}

// ---------- city extras ----------

export function fireworkLauncher(b: GeoBuilder, glow: GeoBuilder): void {
  b.box(1.4, 0.5, 1.4, 0x3a3f46, { y: 0.25 });
  for (let i = 0; i < 4; i++)
    b.cyl(
      0.14,
      0.14,
      0.9,
      [0xd8342b, 0xffd23f, 0x2e86de, 0x2ea84f][i]!,
      { x: (i % 2) * 0.5 - 0.25, y: 0.9, z: Math.floor(i / 2) * 0.5 - 0.25 },
      6,
    );
  glow.sphere(0.08, 0xffe08a, { y: 1.4 }, 4, 3);
}

// ---------- desert ----------

export function cactus(b: GeoBuilder, rng: Rng): void {
  const G = 0x3f8f45;
  const h = rng.range(2.4, 3.6);
  b.cyl(0.32, 0.36, h, G, { y: h / 2 }, 8);
  b.sphere(0.32, G, { y: h }, 8, 5);
  for (const side of [-1, 1]) {
    if (!rng.chance(0.8)) continue;
    const y = rng.range(1.0, h - 0.8);
    b.cyl(0.2, 0.2, 0.7, G, { x: side * 0.5, y, rz: Math.PI / 2 }, 7);
    b.cyl(0.2, 0.2, 1.1, G, { x: side * 0.85, y: y + 0.45 }, 7);
    b.sphere(0.2, G, { x: side * 0.85, y: y + 1 }, 7, 4);
  }
  b.sphere(0.12, 0xff5d73, { y: h + 0.3 }, 5, 4);
}

export function camel(b: GeoBuilder): void {
  const C = 0xc8955a;
  b.box(1.7, 0.75, 0.7, C, { y: 1.75 });
  b.sphere(0.45, C, { x: -0.3, y: 2.25, sy: 0.9 }, 7, 5);
  b.sphere(0.4, C, { x: 0.35, y: 2.2, sy: 0.85 }, 7, 5);
  b.box(0.3, 1.0, 0.3, C, { x: 1.0, y: 2.3, rz: -0.35 });
  b.box(0.6, 0.32, 0.32, C, { x: 1.35, y: 2.8 });
  b.box(0.08, 0.12, 0.08, 0x2b1d14, { x: 1.3, y: 3.02, z: 0.12 });
  b.box(0.08, 0.12, 0.08, 0x2b1d14, { x: 1.3, y: 3.02, z: -0.12 });
  for (const [x, z] of [
    [-0.6, -0.22],
    [-0.6, 0.22],
    [0.6, -0.22],
    [0.6, 0.22],
  ] as const)
    b.box(0.16, 1.4, 0.16, C, { x, y: 0.7, z });
  b.box(0.9, 0.1, 0.78, 0xd8342b, { x: 0, y: 2.15 });
}

export function pyramid(b: GeoBuilder, size: number): void {
  b.cone(size, size * 0.95, 0xe3c27e, { y: (size * 0.95) / 2, ry: Math.PI / 4 }, 4);
  b.cone(size * 0.18, size * 0.18, 0xffe9a8, { y: size * 0.86, ry: Math.PI / 4 }, 4);
}

export function dune(b: GeoBuilder, rng: Rng, color: number): void {
  const r = rng.range(6, 14);
  b.sphere(r, color, { y: -r * 0.72, sx: rng.range(1.2, 1.8), ry: rng.next() * 3 }, 9, 6);
}

export function mesa(b: GeoBuilder, rng: Rng): void {
  const h = rng.range(8, 16);
  const r = rng.range(5, 9);
  b.cyl(r * 0.8, r, h, 0xc0703f, { y: h / 2, ry: rng.next() }, 7);
  b.cyl(r * 0.82, r * 0.8, 0.8, 0xd98a52, { y: h + 0.4, ry: rng.next() }, 7);
}

// ---------- jungle ----------

export function jungleTree(b: GeoBuilder, rng: Rng): void {
  const h = rng.range(6, 11);
  b.cyl(0.32, 0.5, h, 0x6b4a2a, { y: h / 2 }, 6);
  const greens = [0x2f7a35, 0x3f9a3f, 0x24692d, 0x4fae4a];
  for (let i = 0; i < 4; i++) {
    const a = rng.next() * Math.PI * 2;
    const r = rng.range(2.2, 3.4);
    b.ico(r, rng.pick(greens), {
      x: Math.cos(a) * 1.4,
      y: h + rng.range(-0.5, 1),
      z: Math.sin(a) * 1.4,
      sy: 0.6,
    });
  }
  if (rng.chance(0.6))
    for (let i = 0; i < 3; i++)
      b.box(0.06, rng.range(2, 4), 0.06, 0x3f8a3a, { x: rng.range(-2, 2), y: h - 1.5, z: rng.range(-2, 2) });
}

export function fern(b: GeoBuilder, rng: Rng): void {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng.next() * 0.4;
    b.box(1.6, 0.05, 0.4, i % 2 ? 0x3f9a3f : 0x2f8a35, {
      x: Math.cos(a) * 0.7,
      y: 0.45,
      z: Math.sin(a) * 0.7,
      ry: -a,
      rz: 0.45,
    });
  }
}

export function parrot(b: GeoBuilder): void {
  b.sphere(0.32, 0xd8342b, { y: 0.4, sy: 1.3 }, 7, 5);
  b.sphere(0.22, 0xd8342b, { x: 0.12, y: 0.85 }, 7, 5);
  b.cone(0.08, 0.2, 0xffd23f, { x: 0.33, y: 0.8, rz: -2 }, 4);
  for (const z of [-1, 1]) b.box(0.35, 0.55, 0.06, 0x2e86de, { y: 0.45, z: z * 0.3, rx: z * 0.2 });
  b.box(0.12, 0.6, 0.06, 0xffd23f, { x: -0.15, y: -0.05, rz: 0.3 });
}

export function monkey(b: GeoBuilder): void {
  const M = 0x7a4e32;
  b.sphere(0.5, M, { y: 0.9, sy: 1.15 }, 8, 6);
  b.sphere(0.36, M, { y: 1.65 }, 8, 6);
  b.sphere(0.24, 0xe0b48a, { x: 0.22, y: 1.6, sx: 0.7 }, 7, 5);
  for (const z of [-1, 1]) {
    b.sphere(0.12, 0xe0b48a, { y: 1.75, z: z * 0.36 }, 5, 4);
    b.box(0.14, 0.75, 0.14, M, { y: 0.95, z: z * 0.55, rx: z * -0.5 });
    b.box(0.16, 0.6, 0.16, M, { y: 0.3, z: z * 0.22 });
  }
  b.box(0.08, 0.9, 0.08, M, { x: -0.5, y: 1.0, rz: 0.8 });
}

// ---------- harbour ----------

export function container(
  b: GeoBuilder,
  color: number,
  p: { x?: number; y?: number; z?: number; ry?: number } = {},
): void {
  b.box(6, 2.5, 2.4, color, { ...p, y: (p.y ?? 0) + 1.25 });
  for (let i = -2; i <= 2; i++)
    b.box(0.08, 2.3, 2.46, shadeHex(color, 0.8), { ...p, x: (p.x ?? 0) + i * 1.1, y: (p.y ?? 0) + 1.25 });
}

export function gantryCrane(b: GeoBuilder): void {
  const Y = 0xf39c12;
  for (const z of [-5, 5]) for (const x of [-3, 3]) b.box(0.6, 18, 0.6, Y, { x, y: 9, z });
  for (const z of [-5, 5]) b.box(7, 0.8, 0.8, Y, { y: 17.6, z });
  b.box(0.9, 0.9, 30, Y, { x: -3, y: 18.4, z: 6 });
  b.box(0.9, 0.9, 30, Y, { x: 3, y: 18.4, z: 6 });
  b.box(4, 3, 3, 0x3a3f46, { y: 16, z: -6 });
}

export function ship(b: GeoBuilder, rng: Rng): void {
  const hull = rng.pick([0xd8342b, 0x2459a8, 0x2b2f36]);
  b.box(40, 5, 9, hull, { y: 1.5 });
  b.box(6, 5.2, 9.2, hull, { x: 21, y: 1.6, ry: Math.PI / 4, sz: 0.62 });
  b.box(40.2, 0.6, 9.2, 0xf7f9fb, { y: 4.1 });
  b.box(6, 7, 8, 0xf7f9fb, { x: -15, y: 7.5 });
  b.box(6.2, 0.9, 8.2, 0x2b3d55, { x: -15, y: 9.5 });
  b.box(1.5, 3, 1.5, 0xd8342b, { x: -16, y: 12.5 });
  const cols = [0xd8342b, 0x2e86de, 0xffd23f, 0x2ea84f, 0xf39c12, 0x8e44ad];
  for (let x = -9; x <= 15; x += 6.3)
    for (let z = -1; z <= 1; z++)
      for (let y = 0; y < rng.int(1, 3); y++)
        b.box(6, 2.4, 2.8, rng.pick(cols), { x, y: 5.6 + y * 2.45, z: z * 2.9 });
}

export function tug(b: GeoBuilder): void {
  b.box(5, 1.4, 2.4, 0xd8342b, { y: 0.4 });
  b.box(1.6, 1.5, 2.45, 0xd8342b, { x: 2.6, y: 0.4, ry: Math.PI / 4, sz: 0.6 });
  b.box(2.2, 1.6, 1.8, 0xf7f9fb, { x: -0.4, y: 1.9 });
  b.box(2.3, 0.4, 1.9, 0x2b3d55, { x: -0.4, y: 2.3 });
  b.cyl(0.3, 0.3, 1.4, 0x2b2f36, { x: -1.2, y: 3.2 }, 8);
  for (const z of [-1.25, 1.25]) b.box(4.5, 0.3, 0.3, 0x1d1f24, { y: 0.4, z });
}

export function warehouse(b: GeoBuilder, color: number): void {
  b.box(16, 7, 10, color, { y: 3.5 });
  b.box(16.4, 0.5, 10.4, shadeHex(color, 0.7), { y: 7.2 });
  for (const x of [-5, 0, 5]) b.box(3.5, 4.5, 0.1, 0x5a6270, { x, y: 2.25, z: 5.02 });
}

export function bollard(b: GeoBuilder): void {
  b.cyl(0.25, 0.3, 0.7, 0x2b2f36, { y: 0.35 }, 7);
  b.cyl(0.35, 0.35, 0.12, 0x2b2f36, { y: 0.72 }, 7);
}

// ---------- rainbow world ----------

export function frog(b: GeoBuilder): void {
  const G = 0x4fae3a;
  b.sphere(0.45, G, { y: 0.35, sx: 1.2, sy: 0.7 }, 8, 5);
  for (const z of [-0.18, 0.18]) {
    b.sphere(0.13, G, { x: 0.3, y: 0.62, z }, 6, 4);
    b.sphere(0.07, 0x1a1a1a, { x: 0.38, y: 0.66, z }, 4, 3);
    b.box(0.5, 0.12, 0.18, G, { x: -0.25, y: 0.1, z: z * 2.2 });
  }
  b.box(0.04, 0.04, 0.3, 0x2b5a20, { x: 0.52, y: 0.4 });
}

export function umbrellaPerson(b: GeoBuilder, rng: Rng): void {
  person(b, rng);
  const c = rng.pick([0xd8342b, 0xffd23f, 0x2e86de, 0xff5d73, 0x2ea84f]);
  b.cyl(0.03, 0.03, 1.4, 0x2b2f36, { y: 2.2, z: 0.25 }, 4);
  b.cone(1.0, 0.45, c, { y: 2.95, z: 0.25 }, 8);
}

export function mushroom(b: GeoBuilder, rng: Rng): void {
  const s = rng.range(0.6, 1.3);
  b.cyl(0.15 * s, 0.2 * s, 0.6 * s, 0xf4efe6, { y: 0.3 * s }, 6);
  b.sphere(0.4 * s, rng.pick([0xd8342b, 0xe67e22]), { y: 0.62 * s, sy: 0.55 }, 8, 5);
  b.sphere(0.06 * s, 0xffffff, { x: 0.2 * s, y: 0.78 * s }, 4, 3);
}

export function puddle(b: GeoBuilder, rng: Rng): void {
  b.cyl(rng.range(0.8, 1.8), rng.range(0.8, 1.8), 0.03, 0x6f9fc8, { y: 0.03, sz: rng.range(0.5, 0.9) }, 10);
}

export function hillMound(b: GeoBuilder, rng: Rng, color: number): void {
  const r = rng.range(8, 16);
  b.sphere(r, color, { y: -r * 0.6, sx: rng.range(1.2, 2), ry: rng.next() * 3 }, 10, 6);
}
