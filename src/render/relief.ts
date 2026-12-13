/*
 * The land is not flat: every piece of track raises hills, ridges and peaks
 * on its own world's land beside the line, each world in its own way (gentle
 * green hills by the meadows, high snowy peaks in the mountains...).
 *
 * The line keeps a level corridor: next to any track the land stays at the
 * ground's level and rises only gently further out (the cameras that back
 * away from the train stay above it), it slopes down to nothing round roads,
 * rivers, valleys and everything else that already stands, and to nothing at
 * its world's border, so the land of two worlds always meets at one level.
 * Far hills are coarser than near ones.
 */
import { SECOND_SIDE, TRACK_GAP } from '../core/doubleTrack';
import type { Piece } from '../core/path';
import type { Rng } from '../core/rng';
import type { SiteMap } from '../core/site';
import type { WorldId } from '../core/types';
import type { GeoBuilder } from './kit';
import * as P from './props';
import { buildHill, hash2, mixHex, type LandPaint } from './terrain';

interface ReliefStyle {
  /** Hills per piece, their distance from the line, foot radius and height. */
  count: number;
  near: number;
  far: number;
  radius: [number, number];
  height: [number, number];
  /** Shape: smooth domes, sharp ridged peaks, flat-topped mesas, stepped terraces (one picked per hill). */
  shape: 'dome' | 'peak' | 'mesa' | 'terrace' | readonly ('dome' | 'mesa')[];
  /** Only on the side away from the water or the avenue (the sea, the harbour, the city). */
  inland?: boolean;
  /** Share of them on the left, beyond the second track, where the land may rise steeply near the line. */
  left: number;
  paint: LandPaint;
  /** Something growing on their slopes. */
  trees?: (b: GeoBuilder, rng: Rng, x: number, z: number, y: number, h: number) => void;
}

const GRASS = 0x5f9e45;
const GRASS_LIGHT = 0x76b252;
const GRASS_DARK = 0x4a8a3a;
const ROCK = 0x7f8792;
const ROCK_DARK = 0x626a75;
const SNOW = 0xf2f6fb;
const SNOW_SHADE = 0xdde5ee;

export const RELIEF: Partial<Record<WorldId, ReliefStyle>> = {
  meadow: {
    count: 9,
    near: 38,
    far: 140,
    radius: [34, 58],
    height: [9, 22],
    shape: 'dome',
    left: 0.6,
    paint: (y, steep, x, z) => {
      const n = hash2(Math.floor(x / 5), Math.floor(z / 5), 21);
      if (steep > 0.7) return mixHex(GRASS_DARK, 0x8c8676, 0.5);
      return mixHex(GRASS, y > 10 ? GRASS_LIGHT : GRASS_DARK, 0.25 + n * 0.5);
    },
    trees: (b, rng, x, z, y, h) => {
      if (y > h * 0.75 || !rng.chance(0.55)) return;
      P.placed(b, { x, z, y: y - 0.3, s: rng.range(0.9, 1.4) }, (bb) =>
        P.broadTree(bb, rng, rng.pick([0x3f9a4a, 0x2f8a3e, 0x4a9e3f])),
      );
    },
  },
  mountains: {
    count: 10,
    near: 44,
    far: 130,
    radius: [36, 66],
    height: [34, 78],
    shape: 'peak',
    left: 0.72,
    paint: (y, steep, x, z) => {
      const n = hash2(Math.floor(x / 4), Math.floor(z / 4), 23);
      if (y > 34 || (steep < 0.45 && y > 5) || steep < 0.25) return mixHex(SNOW, SNOW_SHADE, n);
      return mixHex(ROCK, ROCK_DARK, n);
    },
    trees: (b, rng, x, z, y) => {
      if (y > 14 || !rng.chance(0.6)) return;
      P.placed(b, { x, z, y: y - 0.3, s: rng.range(0.8, 1.3) }, (bb) => P.firTree(bb, rng, 0x2f6b4a, true));
    },
  },
};

const SAND = 0xe2bf7c;
const SAND_DARK = 0xd1a964;
const MESA = [0xb5532e, 0xc4683a, 0xd47f45, 0xa94a2a];
const JUNGLE = 0x3d7a34;
const JUNGLE_DARK = 0x2f6329;

Object.assign(RELIEF, {
  sea: {
    count: 5,
    near: 48,
    far: 150,
    radius: [34, 56],
    height: [10, 26],
    shape: 'dome',
    inland: true,
    left: 0.5,
    paint: (y: number, steep: number, x: number, z: number) => {
      const n = hash2(Math.floor(x / 5), Math.floor(z / 5), 25);
      if (steep > 0.65) return mixHex(0x9c8a70, 0x85765f, n);
      return mixHex(0xb7b06a, 0x98a35a, 0.3 + n * 0.5 + (y > 14 ? 0.2 : 0));
    },
    trees: (b: GeoBuilder, rng: Rng, x: number, z: number, y: number, h: number) => {
      if (y > h * 0.7 || !rng.chance(0.35)) return;
      P.placed(b, { x, z, y: y - 0.3, s: rng.range(0.9, 1.2) }, (bb) => P.palm(bb, rng));
    },
  },
  city: {
    count: 5,
    near: 52,
    far: 150,
    radius: [36, 60],
    height: [12, 26],
    shape: 'terrace',
    inland: true,
    left: 0.5,
    paint: (_y: number, steep: number, x: number, z: number) => {
      const n = hash2(Math.floor(x / 4), Math.floor(z / 4), 27);
      if (steep > 0.5) return mixHex(0x5a5650, 0x4b4843, n);
      return mixHex(0x2f4a33, 0x3a5a3c, n);
    },
    trees: (b: GeoBuilder, rng: Rng, x: number, z: number, y: number) => {
      if (!rng.chance(0.45)) return;
      P.placed(b, { x, z, y: y - 0.2, s: rng.range(0.7, 1) }, (bb) => P.broadTree(bb, rng, 0x2c5a3a));
    },
  },
  desert: {
    count: 6,
    near: 46,
    far: 160,
    radius: [26, 52],
    height: [14, 32],
    shape: ['mesa', 'mesa', 'dome'],
    left: 0.55,
    paint: (y: number, steep: number, x: number, z: number) => {
      if (steep < 0.35) return mixHex(SAND, SAND_DARK, hash2(Math.floor(x / 6), Math.floor(z / 6), 29));
      const band = Math.floor((y + hash2(Math.floor(x / 9), Math.floor(z / 9), 6) * 1.4) / 2.8);
      return MESA[((band % MESA.length) + MESA.length) % MESA.length]!;
    },
  },
  jungle: {
    count: 7,
    near: 40,
    far: 130,
    radius: [28, 50],
    height: [14, 32],
    shape: 'dome',
    left: 0.6,
    paint: (_y: number, steep: number, x: number, z: number) => {
      const n = hash2(Math.floor(x / 4), Math.floor(z / 4), 31);
      if (steep > 0.72) return mixHex(0x5d665a, 0x4b5449, n);
      return mixHex(JUNGLE, JUNGLE_DARK, n);
    },
    trees: (b: GeoBuilder, rng: Rng, x: number, z: number, y: number) => {
      P.placed(b, { x, z, y: y - 0.4, s: rng.range(0.9, 1.4) }, (bb) => P.jungleTree(bb, rng));
    },
  },
  harbor: {
    count: 4,
    near: 70,
    far: 170,
    radius: [36, 60],
    height: [12, 30],
    shape: 'dome',
    inland: true,
    left: 0.5,
    paint: (y: number, steep: number, x: number, z: number) => {
      const n = hash2(Math.floor(x / 5), Math.floor(z / 5), 33);
      if (steep > 0.6) return mixHex(0x7f8288, 0x6c6f75, n);
      return mixHex(0x6f9a55, 0x5d8a48, n + (y > 16 ? 0.3 : 0));
    },
    trees: (b: GeoBuilder, rng: Rng, x: number, z: number, y: number, h: number) => {
      if (y > h * 0.8 || !rng.chance(0.5)) return;
      P.placed(b, { x, z, y: y - 0.3, s: rng.range(0.8, 1.2) }, (bb) => P.firTree(bb, rng, 0x2f6b4a, false));
    },
  },
  rainbow: {
    count: 9,
    near: 34,
    far: 130,
    radius: [28, 48],
    height: [6, 15],
    shape: 'dome',
    left: 0.5,
    paint: (y: number, _steep: number, x: number, z: number) => {
      const n = hash2(Math.floor(x / 5), Math.floor(z / 5), 35);
      return mixHex(0x6ea653, 0x5a944a, 0.2 + n * 0.6 - (y > 9 ? 0.15 : 0));
    },
    trees: (b: GeoBuilder, rng: Rng, x: number, z: number, y: number, h: number) => {
      if (y > h * 0.7 || !rng.chance(0.4)) return;
      P.placed(b, { x, z, y: y - 0.3, s: rng.range(0.8, 1.2) }, (bb) => P.broadTree(bb, rng, 0x4a8a3a));
    },
  },
} satisfies Partial<Record<WorldId, ReliefStyle>>);

/**
 * How high the land may rise beside a track, `d` metres from it: level next
 * to it, then gently on its right (where the side view and the crossing's
 * camera back away from the train, and must stay above the land), and more
 * steeply on its left beyond the second track (`d` measured from that track).
 */
export function lineEnvelope(d: number, left = false): number {
  if (left) return d <= 16 ? 0 : d <= 90 ? (d - 16) * 0.62 : 46 + (d - 90) * 0.8;
  return d <= 24 ? 0 : d <= 110 ? (d - 24) * 0.26 : 22.4 + (d - 110) * 0.7;
}
/** Beyond this the land is far enough from a track to rise freely. */
const FAR = 110;

export interface ReliefCtx {
  piece: Piece;
  b: GeoBuilder;
  rng: Rng;
  site: SiteMap;
  owner: number;
  /** Every track in the scene (this piece's too). */
  tracks: () => Piece[];
  /** Distance from (x, z) to a branch that may still be laid off the end of this piece (see pieceView). */
  branchGap: (x: number, z: number) => number;
}

/** Hills built on a piece (tests). */
export interface HillRecord {
  x: number;
  z: number;
  radius: number;
  top: number;
}

/** Raise the hills of a piece (a few per step). */
export function* buildRelief(ctx: ReliefCtx, out: HillRecord[] = []): Generator<void, void, void> {
  const style = RELIEF[ctx.piece.spec.world];
  if (!style) return;
  const { piece, rng, site } = ctx;
  const L = piece.path.length;
  const tracks = ctx.tracks();
  for (let i = 0; i < style.count; i++) {
    const s = rng.range(L * 0.12, L * 0.88);
    const side = style.inland ? (-piece.spec.side as 1 | -1) : rng.chance(style.left) ? -1 : 1;
    const kind = typeof style.shape === 'string' ? style.shape : rng.pick(style.shape);
    const d = rng.range(style.near, style.far);
    const p = piece.path.pointAt(s);
    const h = piece.path.headingAt(s);
    // Measured from the edge of the line on the second track's side, as scenery is.
    const lat = side < 0 ? d + 4 : d;
    const x = p.x - Math.sin(h) * lat * side;
    const z = p.z + Math.cos(h) * lat * side;
    const radius = rng.range(style.radius[0], style.radius[1]);
    const top = rng.range(style.height[0], style.height[1]);
    if (ctx.branchGap(x, z) < piece.path.distanceXZ(x, z, 8) + 8) continue;
    // What stands round it already: the hill slopes down to nothing there.
    const keep = site.near(x, z, radius + 6).filter((q) => q.kind !== 'relief' || q.owner !== ctx.owner);
    const near = tracks.filter((t) => {
      const [cx, cz, cr] = t.path.bounds;
      return Math.hypot(cx - x, cz - z) - cr < radius + FAR + 60;
    });
    const phase = rng.next() * 6;
    const ridges = rng.int(2, 4);
    const world = piece.spec.world;
    const height = (hx: number, hz: number): number => {
      const dx = hx - x;
      const dz = hz - z;
      const r = Math.hypot(dx, dz) / radius;
      if (r >= 1) return 0;
      const ang = Math.atan2(dz, dx);
      const lobe = 1 + 0.16 * Math.sin(ang * ridges + phase);
      const rough =
        (hash2(Math.round(hx / 4), Math.round(hz / 4), ctx.owner) - 0.5) * (kind === 'peak' ? 3 : 1);
      const dome = 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, r * lobe * 0.95));
      const shape =
        kind === 'peak'
          ? Math.pow(1 - r, 1.5) * lobe
          : kind === 'mesa'
            ? r * lobe < 0.55
              ? 1
              : Math.max(0, 1 - (r * lobe - 0.55) / 0.22)
            : kind === 'terrace'
              ? Math.round(dome * 5) / 5
              : dome;
      let y = top * (kind === 'dome' && typeof style.shape !== 'string' ? 0.3 : 1) * shape + rough * (1 - r);
      // On this world's land only: nearer this piece's track than any other world's...
      const own = piece.path.distanceXZ(hx, hz, 8);
      if (ctx.branchGap(hx, hz) < own + 4) return 0;
      // ...level by every track, and rising gently away from it.
      for (const t of near) {
        const q = t.path.nearest(hx, hz);
        if (t.spec.world !== world && q.d < own + 4) return 0;
        // Off the end of a track, as on its right: gently.
        const left = !q.beyond && q.lateral * SECOND_SIDE > 0;
        y = Math.min(y, lineEnvelope(left ? Math.max(0, Math.abs(q.lateral) - TRACK_GAP) : q.d, left));
        if (y <= 0) return 0;
      }
      // Down to nothing round what stands there.
      for (const q of keep) {
        const e = Math.hypot(hx - q.x, hz - q.z) - q.r;
        y = Math.min(y, Math.max(0, e - 2) * 0.6);
        if (y <= 0) return 0;
      }
      return y;
    };
    // Coarser far off.
    const far = d > 110;
    const rings = far ? 6 : 9;
    const sectors = far ? 12 : 18;
    // How high it really gets once levelled; a hill that hardly rises is left out.
    let peak = 0;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      peak = Math.max(peak, height(x + Math.cos(a) * radius * 0.25, z + Math.sin(a) * radius * 0.25));
    }
    peak = Math.max(peak, height(x, z));
    if (peak < 3) continue;
    buildHill(ctx.b, { x, z, radius, rings, sectors, height }, style.paint);
    out.push({ x, z, radius, top: peak });
    yield;
    // It takes the ground where it rises (nothing else is put there, no road or track crosses it).
    for (let rr = 0; rr <= radius; rr += 12) {
      const n = rr === 0 ? 1 : Math.ceil((Math.PI * 2 * rr) / 12);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const qx = x + Math.cos(a) * rr;
        const qz = z + Math.sin(a) * rr;
        if (height(qx, qz) <= 1) continue;
        // Never over what stands there already (the hill keeps clear of it).
        const r = site.free(qx, qz, 7) ? 7 : site.free(qx, qz, 4) ? 4 : 0;
        if (r) site.add(ctx.owner, 'relief', qx, qz, r);
      }
    }
    // Trees on its gentler slopes.
    if (style.trees)
      for (let k = 0; k < 10; k++) {
        const a = rng.next() * Math.PI * 2;
        const rr = radius * rng.range(0.25, 0.8);
        const tx = x + Math.cos(a) * rr;
        const tz = z + Math.sin(a) * rr;
        const ty = height(tx, tz);
        if (ty < 1) continue;
        style.trees(ctx.b, rng, tx, tz, ty, peak);
      }
    yield;
  }
}
