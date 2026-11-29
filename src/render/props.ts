import { Group, Matrix4, Mesh } from 'three';
import { GeoBuilder, placementMatrix } from './kit';
import { MAT } from './materials';
import type { Rng } from '../core/rng';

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
