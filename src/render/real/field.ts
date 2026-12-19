/*
 * The shape of the realistic land (ukážka krajiny, docs/ukazka-krajina.md): one
 * height for every place, rising and falling everywhere, not a plain with hills.
 *
 * Far from the line it is a tile of eroded mountains (data/relief.r16, made by
 * scripts/real-heightmap.mjs) on a slope that rises on the left of the line and
 * falls into a valley on its right, where the side camera stands: the line runs
 * along a mountainside. Near the line its own rules shape it, from short
 * segments of every track, road and valley in the scene (`Seg`):
 *
 *  - a level bed under both tracks, a ditch and a cutting on the left whose
 *    walls are rock where it cuts deep, an embankment on the right;
 *  - a ridge over every tunnel (the cutting before it makes its portal);
 *  - a gorge under every viaduct, running off on both sides;
 *  - a wide level shelf at a station, a level road out to the horizon;
 *  - the big moments' valleys and the peak inside the mountains' loop.
 *
 * The GPU evaluates the same function (glsl.ts) into the terrain's height
 * textures; this TypeScript twin answers "how high is the land here" for
 * everything that stands on it (trees, houses, animals, piers). The land of
 * other worlds stays flat: the realistic land fades to their level over a
 * soft seam, by the same ground field that colours the old ground.
 */
import type { FieldPoint } from '../../core/groundField';
import { worldSlot } from '../../core/groundField';
import type { WorldId } from '../../core/types';

/** The rock over a tunnel or a gallery, `lat` metres across from the line's middle. */
const cover = (y: number, lat: number): number => y + 11 - Math.max(0, lat - 6.5) * 1.0;

/** What a segment does to the land (the numbers are shared with glsl.ts). */
export const enum Kind {
  Open = 0,
  Station = 1,
  Tunnel = 2,
  /** A gallery: covered on the left (the mountain), open on the right (its windows). */
  Gallery = 3,
  /** A viaduct or a bridge: the land stays well below its deck. */
  Struct = 4,
  Road = 5,
  Valley = 6,
  Peak = 7,
  /**
   * Where the line will most likely run beyond the last piece planned yet: a
   * soft, widening corridor, so the land there is shaped before the track
   * comes (p0: half width at a, p1: at b).
   */
  Ahead = 8,
}

/**
 * A straight bit of something that shapes the land. Coordinates are world
 * metres; `ya`, `yb` the height of the formation at its ends.
 *  - track kinds: p0 = steepness of the cutting's wall on the left, p1 = level
 *    room on the right of the line's middle, p2 = on its left (metres);
 *  - road: p0 = half its width;
 *  - valley: p0 = depth, p1/p2 = half width of the rim at a/b, p3/p4 = of the floor;
 *  - peak (a point): p0 = radius, p1 = height above `ya`.
 */
export interface Seg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ya: number;
  yb: number;
  kind: Kind;
  p0: number;
  p1: number;
  p2: number;
  p3: number;
  p4: number;
  owner: number;
  /** Of the desert (else the mountains): which land it is before the ground field knows. */
  desert?: boolean;
}

/** Most segments the GPU takes (the nearest to the camera). */
export const MAX_SEGS = 192;
/** Most ground-field points the GPU takes (as the ground's own shader). */
export const MAX_GF = 128;
/** The relief tile: samples per side and metres between them. */
export const RELIEF_N = 512;
export const RELIEF_STEP = 4;

/** Every world's land in numbers (mountains, desert). */
export interface LandLook {
  /** Height of the slope on the left far out, and how fast it gets there (metres). */
  leftHigh: number;
  leftRise: number;
  /** Depth of the valley on the right, and the far side rising beyond it. */
  rightDeep: number;
  farHigh: number;
  /** Height of the eroded relief from its lowest to its highest (metres). */
  relief: number;
  /** Steps of mesas and terraces (metres; 0 = none). */
  terrace: number;
  /** Offset into the relief tile (so the two worlds do not share a mountain). */
  offX: number;
  offZ: number;
}

export const LAND: Record<'mountains' | 'desert', LandLook> = {
  mountains: {
    leftHigh: 190,
    leftRise: 170,
    rightDeep: 48,
    farHigh: 280,
    relief: 300,
    terrace: 0,
    offX: 0,
    offZ: 0,
  },
  desert: {
    leftHigh: 85,
    leftRise: 70,
    rightDeep: 34,
    farHigh: 150,
    relief: 170,
    terrace: 9,
    offX: 1013,
    offZ: 731,
  },
};

const MOUNTAINS = worldSlot('mountains');
const DESERT = worldSlot('desert');
/** Half the width of the seam where the realistic land meets another world's (metres). */
export const SEAM = 45;

// ---- small helpers, the same in glsl.ts ----

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Polynomial smooth minimum (k: width of the rounding, metres). */
export const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

/** Height of the cutting's wall above the bed, `e` metres past its foot. */
export const wallRise = (e: number, steep: number): number =>
  e <= 0 ? 0 : e < 1.2 ? -0.35 * Math.sin((e / 1.2) * Math.PI) : (e - 1.2) * steep;

/** The valley's walls: depth below its rim at `a` metres from its middle. */
export function valleyDrop(a: number, rim: number, floor: number, depth: number): number {
  if (a >= rim) return (a - rim) * 3;
  if (a <= floor) return -depth;
  const k = (a - floor) / (rim - floor);
  return -depth * (0.5 + 0.5 * Math.cos(Math.PI * Math.pow(k, 2.2)));
}

/** What the land does next to one segment (all of it, for the GPU and for tests). */
export interface Shape {
  /** The land must reach at least this high (soft: embankments, the ridge over a tunnel). */
  lSoft: number;
  /** ...and at most this high (cuttings, gorges, the room under a viaduct). */
  u: number;
  /** ...and at least this high whatever else says (the bed of a track or a road). */
  lHard: number;
  /** Level ground right by a track (for its gravel shoulder). */
  shelf: number;
}

export class LandField {
  /** Everything that shapes the land, by the piece (or thing) that owns it. */
  private readonly byOwner = new Map<number, Seg[]>();
  private all: Seg[] = [];
  private dirty = false;
  /** Bumped whenever a segment comes or goes (the GPU then redraws its heights). */
  version = 0;
  /** The ground field of this frame (which world owns which land, see core/groundField). */
  points: readonly FieldPoint[] = [];
  /** The relief tile, 0..1 (null until loaded: the land is then smooth). */
  relief: Float32Array | null = null;

  /** Where the land changed since `takeChanges` was last asked (bounds of the segments). */
  private changes: { x0: number; z0: number; x1: number; z1: number }[] = [];

  private noteChange(segs: readonly Seg[]): void {
    if (!segs.length) return;
    let x0 = Infinity;
    let z0 = Infinity;
    let x1 = -Infinity;
    let z1 = -Infinity;
    for (const s of segs) {
      const r = s.kind === Kind.Valley ? s.p1 + 40 : s.kind === Kind.Peak ? s.p0 : 40;
      x0 = Math.min(x0, s.ax - r, s.bx - r);
      z0 = Math.min(z0, s.az - r, s.bz - r);
      x1 = Math.max(x1, s.ax + r, s.bx + r);
      z1 = Math.max(z1, s.az + r, s.bz + r);
    }
    this.changes.push({ x0, z0, x1, z1 });
    if (this.changes.length > 64) this.changes.shift();
  }

  takeChanges(): { x0: number; z0: number; x1: number; z1: number }[] {
    return this.changes.splice(0);
  }

  add(owner: number, segs: Seg[]): void {
    if (!segs.length) return;
    this.noteChange(segs);
    const list = this.byOwner.get(owner);
    if (list) list.push(...segs);
    else this.byOwner.set(owner, [...segs]);
    this.dirty = true;
    this.version++;
  }

  remove(owner: number): void {
    const gone = this.byOwner.get(owner);
    if (gone) this.noteChange(gone);
    if (this.byOwner.delete(owner)) {
      this.dirty = true;
      this.version++;
    }
  }

  get segs(): readonly Seg[] {
    if (this.dirty) {
      this.all = [...this.byOwner.values()].flat();
      this.dirty = false;
    }
    return this.all;
  }

  /** The relief tile at (x, z), 0..1, bilinear between its samples (as the GPU's texelFetch twin). */
  reliefAt(x: number, z: number): number {
    const r = this.relief;
    if (!r) return 0.4;
    const px = x / RELIEF_STEP;
    const pz = z / RELIEF_STEP;
    const fx = Math.floor(px);
    const fz = Math.floor(pz);
    const tx = px - fx;
    const tz = pz - fz;
    const m = RELIEF_N - 1;
    const at = (i: number, j: number) => r[(j & m) * RELIEF_N + (i & m)]!;
    const a = at(fx, fz);
    const b = at(fx + 1, fz);
    const c = at(fx, fz + 1);
    const d = at(fx + 1, fz + 1);
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }

  /** How real the land is at (x, z) (0: another world's flat land) and how much of a desert. */
  ownership(x: number, z: number): { real: number; desert: number } {
    // Before the first frame (the first pieces are built at once): the nearest line's world.
    if (!this.points.length) {
      let best = Infinity;
      let desert = 0;
      for (const s of this.segs) {
        if (s.kind > Kind.Struct) continue;
        const d = segGeom(s, x, z).d;
        if (d < best) {
          best = d;
          desert = s.desert ? 1 : 0;
        }
      }
      return best < 1e6 ? { real: 1, desert } : { real: 0, desert: 0 };
    }
    let dM = 1e6;
    let dD = 1e6;
    let dO = 1e6;
    const n = Math.min(this.points.length, MAX_GF);
    for (let i = 0; i < n; i++) {
      const p = this.points[i]!;
      const d = Math.hypot(x - p.x, z - p.z) + p.penalty;
      const slot = worldSlot(p.world);
      if (slot === MOUNTAINS) dM = Math.min(dM, d);
      else if (slot === DESERT) dD = Math.min(dD, d);
      else dO = Math.min(dO, d);
    }
    const dR = Math.min(dM, dD);
    if (dR > 9e5) return { real: 0, desert: 0 };
    return {
      real: clamp(0.5 + (dO - dR) / (2 * SEAM), 0, 1),
      desert: clamp(0.5 + (dM - dD) / 60, 0, 1),
    };
  }

  /** The height of the land at (x, z) (metres), with what made it (tests, and rock under trees). */
  sample(x: number, z: number, near: readonly Seg[] = this.segs): LandSample {
    const own = this.ownership(x, z);
    if (own.real <= 0) return { y: 0, real: 0, desert: own.desert, rock: 0, shelf: 0, free: 0 };
    let lSoft = -1e5;
    let u = 1e5;
    let lHard = -1e5;
    let shelf = 0;
    let biasM = 0;
    let biasD = 0;
    let wsum = 1e-6;
    let dTrack = 1e6;
    for (const s of near) {
      const g = segGeom(s, x, z);
      // As the GPU: nothing reaches further than this.
      if (g.d > 700) continue;
      if (s.kind <= Kind.Struct || s.kind === Kind.Ahead) {
        dTrack = Math.min(dTrack, g.d + (s.kind === Kind.Ahead ? 10 : 0));
        const w = Math.exp(-g.d / 70) * Math.exp(-g.over / 120) * (s.kind === Kind.Ahead ? 0.6 : 1);
        biasM += w * sideBias(LAND.mountains, g.v);
        biasD += w * sideBias(LAND.desert, g.v);
        wsum += w;
      }
      const sh = segShape(s, g);
      lSoft = smax(lSoft, sh.lSoft, 2);
      u = smin(u, sh.u, 3);
      lHard = Math.max(lHard, sh.lHard);
      shelf = Math.max(shelf, sh.shelf);
    }
    const m = LAND.mountains;
    const dz = LAND.desert;
    const freeM =
      own.desert < 1 ? freeLand(this.reliefAt(x + m.offX, z + m.offZ), biasM / wsum, dTrack, m) : 0;
    const freeD =
      own.desert > 0 ? freeLand(this.reliefAt(x + dz.offX, z + dz.offZ), biasD / wsum, dTrack, dz) : 0;
    const free = freeM + (freeD - freeM) * own.desert;
    const h1 = smax(free, lSoft, 2);
    const h2 = smin(h1, u, 3);
    const h3 = Math.max(h2, lHard);
    const k = smoothstep(0.05, 0.95, own.real);
    return {
      y: h3 * k,
      real: own.real,
      desert: own.desert,
      rock: clamp((h1 - h2) / 3, 0, 1),
      shelf,
      free,
    };
  }

  /** The height of the land at (x, z) (metres; 0 on another world's land). */
  heightAt(x: number, z: number): number {
    return this.sample(x, z, this.nearSegs(x, z)).y;
  }

  /** Segments that can matter at (x, z): everything within a few hundred metres. */
  private nearSegs(x: number, z: number): Seg[] {
    return this.segsNear(x, z, 900);
  }

  /** Segments within `r` metres of (x, z) (to sample many places of one small area quickly). */
  segsNear(x: number, z: number, r: number): Seg[] {
    return this.segs.filter((s) => {
      const cx = (s.ax + s.bx) / 2;
      const cz = (s.az + s.bz) / 2;
      const half = Math.hypot(s.bx - s.ax, s.bz - s.az) / 2;
      return Math.hypot(cx - x, cz - z) - half < r;
    });
  }

  /**
   * The segments for the GPU, nearest to (cx, cz) first, relative to (ox, oz),
   * and the ground field: rows 0-2 of `out` (width MAX_SEGS) and row 3 (width MAX_SEGS).
   */
  pack(cx: number, cz: number, ox: number, oz: number, out: Float32Array): { segs: number; gf: number } {
    const near = this.segs
      .map((s) => ({ s, d: segDistance(s, cx, cz) }))
      .filter((e) => e.d < 1600)
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX_SEGS);
    out.fill(0);
    const W = MAX_SEGS * 4;
    near.forEach(({ s }, i) => {
      out.set([s.ax - ox, s.az - oz, s.bx - ox, s.bz - oz], i * 4);
      out.set([s.ya, s.yb, s.kind, s.p0], W + i * 4);
      out.set([s.p1, s.p2, s.p3, s.p4], 2 * W + i * 4);
    });
    const n = Math.min(this.points.length, MAX_GF);
    for (let i = 0; i < n; i++) {
      const p = this.points[i]!;
      out.set([p.x - ox, p.z - oz, worldSlot(p.world), p.penalty], 3 * W + i * 4);
    }
    return { segs: near.length, gf: n };
  }
}

export interface LandSample {
  y: number;
  real: number;
  desert: number;
  /** Rock laid bare where a cutting or a valley cuts into the land (0..1). */
  rock: number;
  shelf: number;
  /** The land as it would be without the line's rules. */
  free: number;
}

/**
 * The slope across the line: up on its left (`v` < 0) towards the mountains, down on its right
 * into the valley and up again on the valley's far side. Zero on the line itself, so the land
 * is continuous across it (and past the ends of a track, where `v` is measured along its line).
 */
export function sideBias(look: LandLook, v: number): number {
  const lat = Math.abs(v);
  return v < 0
    ? look.leftHigh * (1 - Math.exp(-lat / look.leftRise))
    : -look.rightDeep * smoothstep(8, 120, lat) + look.farHigh * smoothstep(220, 900, lat);
}

/** The free land: the eroded relief (quiet near the line) on the side slope, in steps in the desert. */
export function freeLand(relief: number, bias: number, dTrack: number, look: LandLook): number {
  const near = 0.12 + 0.88 * smoothstep(12, 260, dTrack);
  let h = bias + (relief - 0.38) * look.relief * near;
  // The desert's rock lies in layers: the land climbs in ledges and cliffs (no steps by the line).
  if (look.terrace > 0) {
    const st = look.terrace;
    const f = h / st;
    const fl = Math.floor(f);
    const stepped = (fl + smoothstep(0.7, 0.95, f - fl)) * st;
    h += (stepped - h) * smoothstep(8, 30, dTrack);
  }
  return h;
}

interface Geom {
  /** Distance to the segment (metres), and the way from its nearest point to the place. */
  d: number;
  vx: number;
  vz: number;
  /** Signed distance across its line (right positive), and how far past its ends. */
  v: number;
  over: number;
  /** 0..1 along it. */
  t: number;
}

export function segGeom(s: Seg, x: number, z: number): Geom {
  const abx = s.bx - s.ax;
  const abz = s.bz - s.az;
  const len2 = Math.max(abx * abx + abz * abz, 1e-6);
  const len = Math.sqrt(len2);
  const tr = ((x - s.ax) * abx + (z - s.az) * abz) / len2;
  const t = clamp(tr, 0, 1);
  const px = s.ax + abx * t;
  const pz = s.az + abz * t;
  return {
    d: Math.hypot(x - px, z - pz),
    vx: x - px,
    vz: z - pz,
    v: (abx * (z - s.az) - abz * (x - s.ax)) / len,
    over: Math.max(-tr, tr - 1, 0) * len,
    t,
  };
}

function segDistance(s: Seg, x: number, z: number): number {
  return segGeom(s, x, z).d;
}

const FAR = 1e5;
/** The land beside the track lies this far below the formation (under the ballast's toe). */
const BED = 0.32;

/** What one segment asks of the land at the place `g` describes. */
export function segShape(s: Seg, g: Geom): Shape {
  const y = s.ya + (s.yb - s.ya) * g.t;
  const d = g.d;
  const right = g.v >= 0;
  switch (s.kind) {
    case Kind.Open:
    case Kind.Station:
    case Kind.Gallery: {
      const flat = right ? s.p1 : s.p2;
      const e = d - flat;
      // Right: gently up (the side camera stands there), left: the cutting's wall.
      const up = right ? (e <= 0 ? 0 : e < 30 ? e * 0.16 : 4.8 + (e - 30) * 0.6) : wallRise(e, s.p0);
      const fill = Math.max(0, e) * 0.72;
      // A gallery's mountain on its left, a sheer face where it starts (as a tunnel's).
      const covered = s.kind === Kind.Gallery && !right && g.over < 0.01;
      return {
        lSoft: y - BED - fill,
        u: covered ? FAR : y - BED + up,
        lHard: covered ? cover(y, Math.abs(g.v)) : d < flat - 0.5 ? y - BED : -FAR,
        shelf: 1 - smoothstep(flat, flat + 2.5, d),
      };
    }
    case Kind.Tunnel:
      // The mountain over a tunnel: at least this much rock over it, a sheer face at its portals.
      return {
        lSoft: -FAR,
        u: FAR,
        lHard: g.over < 0.01 ? cover(y + s.p3 + (s.p4 - s.p3) * g.t, Math.abs(g.v)) : -FAR,
        shelf: 0,
      };
    case Kind.Struct: {
      const e = d - 7;
      return {
        lSoft: -FAR,
        u: e <= 0 ? y - 3 : y - 3 + e * (right ? 0.5 : 1.2),
        lHard: -FAR,
        shelf: 0,
      };
    }
    case Kind.Road: {
      const e = d - (s.p0 + 1.4);
      return {
        lSoft: y - 0.05 - Math.max(0, e) * 0.8,
        u: y - 0.05 + Math.max(0, e) * 0.55,
        lHard: e < -0.4 ? y - 0.05 : -FAR,
        shelf: 1 - smoothstep(s.p0 + 1.4, s.p0 + 3.5, d),
      };
    }
    case Kind.Valley: {
      const rim = s.p1 + (s.p2 - s.p1) * g.t;
      const floor = s.p3 + (s.p4 - s.p3) * g.t;
      return { lSoft: -FAR, u: y + valleyDrop(d, rim, floor, s.p0), lHard: -FAR, shelf: 0 };
    }
    case Kind.Ahead: {
      // As in the open, but as wide as the line may wander.
      const w = s.p0 + (s.p1 - s.p0) * g.t;
      const e = d - (right ? 6 : 7.6) - w;
      const up = right ? (e <= 0 ? 0 : e < 30 ? e * 0.16 : 4.8 + (e - 30) * 0.6) : Math.max(0, e) * 1.2;
      return { lSoft: -FAR, u: y - BED + up, lHard: -FAR, shelf: 0 };
    }
    case Kind.Peak: {
      // Ridges run down from the top (a mountain, not a cone).
      const ang = Math.atan2(g.vz, g.vx);
      const lobes =
        1 +
        0.3 * Math.sin(3 * ang + s.p2) +
        0.14 * Math.sin(7 * ang + 2 * s.p2) +
        0.06 * Math.sin(13 * ang + s.p2);
      const k = Math.max(0, 1 - d / (s.p0 * lobes));
      return { lSoft: y + s.p1 * Math.pow(k, 1.4), u: FAR, lHard: -FAR, shelf: 0 };
    }
  }
}

/** Segments owned by this are the guessed line ahead (see `aheadSegments`). */
export const AHEAD_OWNER = -7;

/**
 * Where the line will run beyond the end of a piece: it bends back towards
 * +x as the track plan does (see trackPlan's RESTORE), and may wander more the
 * further it goes, so the corridor widens.
 */
export function aheadSegments(end: { x: number; z: number; ang: number }, y = 0): Seg[] {
  const segs: Seg[] = [];
  let x = end.x;
  let z = end.z;
  let a = end.ang;
  const STEP = 38;
  for (let k = 0; k < 22; k++) {
    const nx = x + Math.cos(a) * STEP;
    const nz = z + Math.sin(a) * STEP;
    segs.push({
      ax: x,
      az: z,
      bx: nx,
      bz: nz,
      ya: y,
      yb: y,
      kind: Kind.Ahead,
      p0: 2 + k * STEP * 0.07,
      p1: 2 + (k + 1) * STEP * 0.07,
      p2: 0,
      p3: 0,
      p4: 0,
      owner: AHEAD_OWNER,
    });
    x = nx;
    z = nz;
    a -= a * 0.12;
  }
  return segs;
}

/** The world a place's land belongs to by the ground field, when it is a realistic one. */
export function realWorldAt(field: LandField, x: number, z: number): WorldId | null {
  const o = field.ownership(x, z);
  if (o.real < 0.5) return null;
  return o.desert > 0.5 ? 'desert' : 'mountains';
}
