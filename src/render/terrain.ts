/*
 * The land's relief: valleys below the ground and hills above it.
 *
 * The ground is an endless flat plane at y = 0 that follows the train. A
 * valley (a gorge, a canyon) is cut into it: its own mesh goes down below the
 * plane, and an invisible cap over its rim marks those pixels in the stencil
 * buffer, so the ground plane leaves them out (`cutGround`). Seen from below
 * (a film camera down by the river) the plane is invisible anyway.
 *
 * Hills, ridges and peaks rise above the plane: each is a small heightfield
 * on a polar grid that comes down to the ground at its edge, so it meets any
 * world's ground (and its neighbours') at the same level.
 */
import {
  AlwaysStencilFunc,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type Material,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  ReplaceStencilOp,
} from 'three';
import type { GeoBuilder } from './kit';

/** Writes 1 into the stencil buffer over a valley, without colour or depth (drawn first). */
export const HOLE_MAT = new MeshBasicMaterial({
  side: DoubleSide,
  colorWrite: false,
  depthWrite: false,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: AlwaysStencilFunc,
  stencilZPass: ReplaceStencilOp,
});
/** Holes are drawn before everything else (opaque objects are sorted by render order first). */
export const HOLE_ORDER = -10;

/** The ground plane leaves out every pixel a valley's cap has marked. */
export function cutGround(material: Material): void {
  material.stencilWrite = true;
  material.stencilWriteMask = 0x00;
  material.stencilRef = 1;
  material.stencilFunc = NotEqualStencilFunc;
}

/** An invisible cap over a valley's rim (triangles at the ground's level), owned by its piece. */
export function holeMesh(positions: number[]): Mesh {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.computeBoundingSphere();
  const m = new Mesh(g, HOLE_MAT);
  m.renderOrder = HOLE_ORDER;
  m.name = 'hole';
  return m;
}

/** A cheap repeatable hash of two integers in [0, 1). */
export function hash2(i: number, j: number, seed = 0): number {
  let h = (i * 374761393 + j * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Colour of the land by height and steepness (grass, rock, snow...), per world. */
export type LandPaint = (y: number, steep: number, x: number, z: number) => number;

/** Mix two sRGB hex colours. */
export function mixHex(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const ch = (s: number) => {
    const x = (a >> s) & 255;
    const y = (b >> s) & 255;
    return Math.round(x + (y - x) * k) << s;
  };
  return ch(16) | ch(8) | ch(0);
}

// ---------- valleys ----------

export interface ValleySpec {
  /** Its middle line, from one end to the other (x, z). */
  line: readonly (readonly [number, number])[];
  /** Half its width at the rim and of its flat floor, at each point of the line. */
  rim: readonly number[];
  floor: readonly number[];
  /** Its floor this far below the ground (metres). */
  depth: number;
  /** Which ends are closed by a wall (a valley head); an open end runs out beyond the horizon. */
  closed: readonly [boolean, boolean];
  /** How steep its walls are: 1 a smooth slope, more a rock wall with a gentler foot. */
  steep?: number;
  /** Seed of the walls' roughness. */
  seed: number;
}

/**
 * A valley cut into the ground. It knows its own ground level anywhere
 * (`heightAt`), so piers, trees and cows can stand in it, and builds its walls,
 * its floor and the cap that cuts the ground plane over it.
 */
export class Valley {
  private readonly cum: number[] = [0];

  constructor(readonly spec: ValleySpec) {
    const l = spec.line;
    for (let i = 1; i < l.length; i++)
      this.cum.push(this.cum[i - 1]! + Math.hypot(l[i]![0] - l[i - 1]![0], l[i]![1] - l[i - 1]![1]));
  }

  /** Length of its middle line. */
  get length(): number {
    return this.cum[this.cum.length - 1]!;
  }

  /** Where (x, z) is: how far along the line, how far from it (signed: right of the line positive) and the half widths there. */
  locate(x: number, z: number): { along: number; u: number; rim: number; floor: number; end: -1 | 0 | 1 } {
    const l = this.spec.line;
    let best = Infinity;
    let out = { along: 0, u: 0, rim: this.spec.rim[0]!, floor: this.spec.floor[0]!, end: 0 as -1 | 0 | 1 };
    for (let i = 0; i < l.length - 1; i++) {
      const [ax, az] = l[i]!;
      const [bx, bz] = l[i + 1]!;
      const dx = bx - ax;
      const dz = bz - az;
      const len2 = dx * dx + dz * dz || 1;
      const tRaw = ((x - ax) * dx + (z - az) * dz) / len2;
      const t = Math.max(0, Math.min(1, tRaw));
      const px = ax + dx * t;
      const pz = az + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best) {
        best = d;
        const len = Math.sqrt(len2);
        const side = Math.sign(-(x - ax) * dz + (z - az) * dx) || 1;
        const end: -1 | 0 | 1 = i === 0 && tRaw < 0 ? -1 : i === l.length - 2 && tRaw > 1 ? 1 : 0;
        out = {
          along: this.cum[i]! + len * t,
          u: d * -side,
          rim: this.spec.rim[i]! + (this.spec.rim[i + 1]! - this.spec.rim[i]!) * t,
          floor: this.spec.floor[i]! + (this.spec.floor[i + 1]! - this.spec.floor[i]!) * t,
          end,
        };
      }
    }
    return out;
  }

  /** The wall's profile: depth below the ground at `u` metres from the middle (0 at the rim and beyond). */
  profile(u: number, rim: number, floor: number): number {
    const a = Math.abs(u);
    if (a >= rim) return 0;
    if (a <= floor) return -this.spec.depth;
    const k = (a - floor) / (rim - floor);
    const steep = this.spec.steep ?? 1;
    // A gentle foot, then steeper up to the rim (a rock wall when steep).
    const f = Math.pow(k, steep);
    return -this.spec.depth * (0.5 + 0.5 * Math.cos(Math.PI * f));
  }

  /** The ground level at (x, z): below zero in the valley, zero outside it. */
  heightAt(x: number, z: number): number {
    const q = this.locate(x, z);
    if (q.end !== 0 && !this.spec.closed[q.end < 0 ? 0 : 1]) return q.end ? 0 : 0;
    return this.profile(q.u, q.rim, q.floor);
  }

  /** Is (x, z) inside the rim? */
  inside(x: number, z: number, margin = 0): boolean {
    const q = this.locate(x, z);
    if (q.end !== 0 && !this.spec.closed[q.end < 0 ? 0 : 1]) return false;
    return Math.abs(q.u) < q.rim + margin;
  }

  /**
   * Its walls and floor into `b`, painted by `paint`, and the cap over its
   * rim (returned: it goes into the scene on its own, see `holeMesh`).
   */
  build(b: GeoBuilder, paint: LandPaint, across = 10): Mesh {
    const { line, rim, floor, seed, closed } = this.spec;
    const n = line.length;
    const m = across / 2;
    type P = [number, number, number];
    const dirAt = (i: number): [number, number] => {
      const a = line[Math.max(0, i - 1)]!;
      const c = line[Math.min(n - 1, i + 1)]!;
      const dx = c[0] - a[0];
      const dz = c[1] - a[1];
      const l = Math.hypot(dx, dz) || 1;
      return [dx / l, dz / l];
    };
    /** Points from the middle (cx, cz) out to the rim along (nx, nz). */
    const half = (cx: number, cz: number, nx: number, nz: number, r: number, f: number, key: number): P[] => {
      const pts: P[] = [];
      for (let k = 0; k <= m; k++) {
        const u = (r * k) / m;
        const rough = k === m ? 0 : (hash2(key, k, seed) - 0.5) * this.spec.depth * 0.08;
        const y = k === m ? 0 : Math.min(-0.15, this.profile(u, r, f) + rough);
        pts.push([cx + nx * u, y, cz + nz * u]);
      }
      return pts;
    };
    const pos: number[] = [];
    const cols: number[] = [];
    const cap: number[] = [];
    const tri = (a: P, bb: P, c: P) => {
      const ux = bb[0] - a[0];
      const uy = bb[1] - a[1];
      const uz = bb[2] - a[2];
      const vx = c[0] - a[0];
      const vy = c[1] - a[1];
      const vz = c[2] - a[2];
      const nxx = uy * vz - uz * vy;
      const nyy = uz * vx - ux * vz;
      const nzz = ux * vy - uy * vx;
      // Every face looks up (out of the ground).
      if (nyy >= 0) pos.push(...a, ...bb, ...c);
      else pos.push(...a, ...c, ...bb);
      const steep = 1 - Math.abs(nyy) / (Math.hypot(nxx, nyy, nzz) || 1);
      const col = paint(
        (a[1] + bb[1] + c[1]) / 3,
        steep,
        (a[0] + bb[0] + c[0]) / 3,
        (a[2] + bb[2] + c[2]) / 3,
      );
      cols.push(col, col, col);
    };
    const capTri = (a: P, bb: P, c: P) => cap.push(a[0], 0.03, a[2], bb[0], 0.03, bb[2], c[0], 0.03, c[2]);
    /** Faces between two rows of points that run side by side. */
    const band = (r0: P[], r1: P[]) => {
      for (let k = 0; k < r0.length - 1; k++) {
        tri(r0[k]!, r0[k + 1]!, r1[k]!);
        tri(r0[k + 1]!, r1[k + 1]!, r1[k]!);
      }
    };
    // Each point of the line: its left half and its right half.
    const lefts: P[][] = [];
    const rights: P[][] = [];
    for (let i = 0; i < n; i++) {
      const [dx, dz] = dirAt(i);
      const [cx, cz] = line[i]!;
      rights.push(half(cx, cz, -dz, dx, rim[i]!, floor[i]!, i * 2));
      lefts.push(half(cx, cz, dz, -dx, rim[i]!, floor[i]!, i * 2 + 1));
    }
    for (let i = 0; i < n - 1; i++) {
      band(rights[i]!, rights[i + 1]!);
      band(lefts[i]!, lefts[i + 1]!);
      const [cx0, cz0] = line[i]!;
      const [cx1, cz1] = line[i + 1]!;
      const c0: P = [cx0, 0, cz0];
      const c1: P = [cx1, 0, cz1];
      for (const side of [rights, lefts]) {
        capTri(c0, side[i]![m]!, c1);
        capTri(side[i]![m]!, side[i + 1]![m]!, c1);
      }
    }
    // A closed end: the wall turns round it in a half circle, a fan of half sections.
    for (const e of [0, 1] as const) {
      if (!closed[e]) continue;
      const i = e === 0 ? 0 : n - 1;
      const [dx, dz] = dirAt(i);
      const ox = e === 0 ? -dx : dx;
      const oz = e === 0 ? -dz : dz;
      const [cx, cz] = line[i]!;
      const steps = 8;
      let prev = rights[i]!;
      for (let k = 1; k <= steps; k++) {
        const a = (Math.PI * k) / steps;
        const nx = -dz * Math.cos(a) + ox * Math.sin(a);
        const nz = dx * Math.cos(a) + oz * Math.sin(a);
        const next = k === steps ? lefts[i]! : half(cx, cz, nx, nz, rim[i]!, floor[i]!, 9000 + i * 31 + k);
        band(prev, next);
        capTri([cx, 0, cz], prev[m]!, next[m]!);
        prev = next;
      }
    }
    b.painted(pos, cols);
    return holeMesh(cap);
  }

  /** The ground it takes, as discs along its line (x, z, radius) for the ground plan. */
  discs(step = 10): [number, number, number][] {
    const out: [number, number, number][] = [];
    const l = this.spec.line;
    for (let i = 0; i < l.length - 1; i++) {
      const [ax, az] = l[i]!;
      const [bx, bz] = l[i + 1]!;
      const len = Math.hypot(bx - ax, bz - az);
      const k = Math.max(1, Math.ceil(len / step));
      for (let j = 0; j < k; j++) {
        const t = j / k;
        const r = this.spec.rim[i]! + (this.spec.rim[i + 1]! - this.spec.rim[i]!) * t;
        out.push([ax + (bx - ax) * t, az + (bz - az) * t, r]);
      }
    }
    const last = l[l.length - 1]!;
    out.push([last[0], last[1], this.spec.rim[l.length - 1]!]);
    return out;
  }
}

// ---------- hills ----------

export interface HillSpec {
  x: number;
  z: number;
  /** Radius of its foot (where it meets the ground). */
  radius: number;
  /** Its height above the ground at (x, z) before it comes down to the edge; 0 or less: no hill there. */
  height: (x: number, z: number) => number;
  /** Rings and sectors of its polar grid (finer near the line, coarser far off). */
  rings: number;
  sectors: number;
}

/**
 * A hill (a ridge, a peak) on a polar grid: its height from `height`, brought
 * down to just under the ground at its edge, painted by `paint`.
 */
export function buildHill(b: GeoBuilder, h: HillSpec, paint: LandPaint): void {
  const { x, z, radius, rings, sectors } = h;
  const grid: [number, number, number][][] = [];
  for (let r = 0; r <= rings; r++) {
    const row: [number, number, number][] = [];
    const rr = (radius * r) / rings;
    for (let k = 0; k < (r === 0 ? 1 : sectors); k++) {
      const a = (Math.PI * 2 * k) / sectors + (r % 2) * (Math.PI / sectors);
      const px = x + Math.cos(a) * rr;
      const pz = z + Math.sin(a) * rr;
      // The foot sinks a little under the ground, so the two never flicker over each other.
      const y = r === rings ? -0.4 : Math.max(-0.4, h.height(px, pz));
      row.push([px, y, pz]);
    }
    grid.push(row);
  }
  const pos: number[] = [];
  const cols: number[] = [];
  const tri = (a: [number, number, number], c: [number, number, number], d: [number, number, number]) => {
    if (a[1] <= 0 && c[1] <= 0 && d[1] <= 0) return;
    const ux = c[0] - a[0];
    const uy = c[1] - a[1];
    const uz = c[2] - a[2];
    const vx = d[0] - a[0];
    const vy = d[1] - a[1];
    const vz = d[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (ny >= 0) pos.push(...a, ...c, ...d);
    else pos.push(...a, ...d, ...c);
    const steep = 1 - Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
    const col = paint(Math.max(a[1], c[1], d[1]), steep, (a[0] + c[0] + d[0]) / 3, (a[2] + c[2] + d[2]) / 3);
    cols.push(col, col, col);
  };
  // The centre fan.
  const c0 = grid[0]![0]!;
  for (let k = 0; k < sectors; k++) tri(c0, grid[1]![(k + 1) % sectors]!, grid[1]![k]!);
  for (let r = 1; r < rings; r++) {
    const inner = grid[r]!;
    const outer = grid[r + 1]!;
    // Odd rings are turned half a sector, so the faces are triangles of similar size.
    const shift = r % 2;
    for (let k = 0; k < sectors; k++) {
      const i0 = inner[k]!;
      const i1 = inner[(k + 1) % sectors]!;
      const o0 = outer[(k + shift) % sectors]!;
      const o1 = outer[(k + 1 + shift) % sectors]!;
      tri(i0, i1, o0);
      tri(i1, o1, o0);
    }
  }
  b.painted(pos, cols);
}
