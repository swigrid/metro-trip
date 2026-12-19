/*
 * What each piece of track asks of the realistic land (field.ts): a chain of
 * short segments along the middle of the line, each saying whether the line
 * runs in the open, at a station, in a tunnel or a gallery, or on a viaduct;
 * the gorge under a viaduct; the road over a level crossing.
 */
import { Vector3 } from 'three';
import { SECOND_LAT, PLATFORM_HALF } from '../../core/doubleTrack';
import { inRange, type Piece } from '../../core/path';
import { hash2 } from '../terrain';
import { Kind, type Seg } from './field';

/** Level room beside the line's middle (metres): right, left. */
const OPEN_FLAT: [number, number] = [6, 7.6];
const STATION_FLAT: [number, number] = [15, 8.6];
const DEPOT_FLAT: [number, number] = [18, 18];

/** The steepness of the cutting's wall along the line: soft grass banks and sheer rock by turns. */
function wallSteep(x: number, z: number): number {
  const i = Math.floor(x / 60);
  const j = Math.floor(z / 60);
  const fx = x / 60 - i;
  const fz = z / 60 - j;
  const a = hash2(i, j, 71);
  const b = hash2(i + 1, j, 71);
  const c = hash2(i, j + 1, 71);
  const d = hash2(i + 1, j + 1, 71);
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const n = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  return 0.75 + n * 2.1;
}

interface Sample {
  x: number;
  z: number;
  y: number;
  kind: Kind;
}

/** The kind of land the line needs at local arc length `s`. */
function kindAt(piece: Piece, s: number): Kind {
  if (inRange(piece.tunnel, s, 1)) return piece.scenic?.id === 'loop' ? Kind.Gallery : Kind.Tunnel;
  if (inRange(piece.viaduct, s, -1) || inRange(piece.bridge, s, -1)) return Kind.Struct;
  if (piece.stationS !== undefined && Math.abs(s - piece.stationS) < PLATFORM_HALF + 8) return Kind.Station;
  if (piece.depotS !== undefined && s > piece.depotS - 34 && s < piece.depotS + 26) return Kind.Station;
  return Kind.Open;
}

/** The segments of a piece's line (merged where straight and alike). */
export function lineSegments(piece: Piece): Seg[] {
  const path = piece.path;
  const L = path.length;
  const owner = piece.spec.id;
  const p = new Vector3();
  const samples: Sample[] = [];
  const mid = SECOND_LAT / 2;
  const step = 6;
  const n = Math.max(2, Math.ceil(L / step));
  for (let i = 0; i <= n; i++) {
    const s = (L * i) / n;
    path.pointAt(s, p);
    const h = path.headingAt(s);
    samples.push({
      x: p.x - Math.sin(h) * mid,
      z: p.z + Math.cos(h) * mid,
      y: path.heightAt(s),
      kind: kindAt(piece, s),
    });
  }
  const depot = piece.depotS !== undefined;
  const segs: Seg[] = [];
  let a = 0;
  while (a < samples.length - 1) {
    // Grow the segment while the samples stay on its chord and of one kind.
    let b = a + 1;
    while (b + 1 < samples.length && samples[b + 1]!.kind === samples[a]!.kind) {
      const A = samples[a]!;
      const B = samples[b + 1]!;
      const len = Math.hypot(B.x - A.x, B.z - A.z);
      if (len > 36) break;
      let ok = true;
      for (let k = a + 1; k <= b; k++) {
        const P = samples[k]!;
        const off = Math.abs((B.x - A.x) * (P.z - A.z) - (B.z - A.z) * (P.x - A.x)) / len;
        const t = ((P.x - A.x) * (B.x - A.x) + (P.z - A.z) * (B.z - A.z)) / (len * len);
        const dy = Math.abs(A.y + (B.y - A.y) * t - P.y);
        if (off > 0.2 || dy > 0.1) ok = false;
      }
      if (!ok) break;
      b++;
    }
    const A = samples[a]!;
    const B = samples[b]!;
    const kind = A.kind;
    // Over a tunnel the mountain rises higher the further from its mouths.
    const overTunnel = (k: number) => {
      const t = piece.tunnel;
      if (kind !== Kind.Tunnel || !t) return 0;
      const s = (L * k) / n;
      return Math.min(s - t.s0, t.s1 - s, 40) * 0.85;
    };
    const flat =
      depot && kind === Kind.Station ? DEPOT_FLAT : kind === Kind.Station ? STATION_FLAT : OPEN_FLAT;
    segs.push({
      ax: A.x,
      az: A.z,
      bx: B.x,
      bz: B.z,
      ya: A.y,
      yb: B.y,
      kind,
      p0: wallSteep((A.x + B.x) / 2, (A.z + B.z) / 2),
      p1: flat[0],
      p2: flat[1],
      p3: Math.max(0, overTunnel(a)),
      p4: Math.max(0, overTunnel(b)),
      owner,
      desert: piece.spec.world === 'desert',
    });
    a = b;
  }
  return segs;
}

/**
 * A gorge across the line under a viaduct: it runs off on both sides out of
 * sight, its rim as wide as the viaduct is long.
 */
export function gorgeSegments(piece: Piece, depth: number): Seg[] {
  const v = piece.viaduct;
  if (!v || piece.scenic) return [];
  const path = piece.path;
  const mid = (v.s0 + v.s1) / 2;
  const half = (v.s1 - v.s0) / 2;
  const p = path.pointAt(mid);
  const h = path.headingAt(mid);
  const rx = -Math.sin(h);
  const rz = Math.cos(h);
  const segs: Seg[] = [];
  // From far on the left, across the line, to far on the right; narrower far off.
  const stops = [-420, -160, -50, 0, 50, 160, 420];
  const rimAt = (t: number) => half * 0.92 * (1 - Math.min(0.45, Math.abs(t) / 900));
  for (let i = 0; i < stops.length - 1; i++) {
    const t0 = stops[i]!;
    const t1 = stops[i + 1]!;
    segs.push({
      ax: p.x + rx * t0,
      az: p.z + rz * t0,
      bx: p.x + rx * t1,
      bz: p.z + rz * t1,
      ya: 0,
      yb: 0,
      kind: Kind.Valley,
      p0: depth,
      p1: rimAt(t0),
      p2: rimAt(t1),
      p3: 5,
      p4: 5,
      owner: piece.spec.id,
    });
  }
  return segs;
}

/** A road (its middle line) as level segments. */
export function roadSegments(
  points: readonly { x: number; z: number; y?: number }[],
  halfWidth: number,
  owner: number,
): Seg[] {
  const segs: Seg[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (Math.hypot(b.x - a.x, b.z - a.z) < 0.01) continue;
    segs.push({
      ax: a.x,
      az: a.z,
      bx: b.x,
      bz: b.z,
      ya: a.y ?? 0,
      yb: b.y ?? 0,
      kind: Kind.Road,
      p0: halfWidth,
      p1: 0,
      p2: 0,
      p3: 0,
      p4: 0,
      owner,
    });
  }
  return segs;
}

/** A peak (a point) rising `height` metres within `radius`. */
export function peakSeg(x: number, z: number, radius: number, height: number, owner: number, y = 0): Seg {
  // Its ridges turn by a phase of its own.
  const phase = hash2(Math.round(x), Math.round(z), 77) * 6.28;
  return {
    ax: x,
    az: z,
    bx: x,
    bz: z,
    ya: y,
    yb: y,
    kind: Kind.Peak,
    p0: radius,
    p1: height,
    p2: phase,
    p3: 0,
    p4: 0,
    owner,
  };
}

/** A valley from its middle line and widths (the big moments' valleys, see terrain.ts's Valley). */
export function valleySegments(
  line: readonly (readonly [number, number])[],
  rim: readonly number[],
  floor: readonly number[],
  depth: number,
  closed: readonly [boolean, boolean],
  owner: number,
): Seg[] {
  const pts = line.map(([x, z]) => ({ x, z }));
  const rims = [...rim];
  const floors = [...floor];
  // An open end runs on, straight, out of sight.
  const extend = (i: number, j: number, at: 'start' | 'end') => {
    const a = pts[i]!;
    const b = pts[j]!;
    const l = Math.hypot(a.x - b.x, a.z - b.z) || 1;
    const e = { x: a.x + ((a.x - b.x) / l) * 400, z: a.z + ((a.z - b.z) / l) * 400 };
    if (at === 'start') {
      pts.unshift(e);
      rims.unshift(rims[0]!);
      floors.unshift(floors[0]!);
    } else {
      pts.push(e);
      rims.push(rims[rims.length - 1]!);
      floors.push(floors[floors.length - 1]!);
    }
  };
  if (!closed[0]) extend(0, 1, 'start');
  if (!closed[1]) extend(pts.length - 1, pts.length - 2, 'end');
  const segs: Seg[] = [];
  for (let i = 0; i + 1 < pts.length; i++)
    segs.push({
      ax: pts[i]!.x,
      az: pts[i]!.z,
      bx: pts[i + 1]!.x,
      bz: pts[i + 1]!.z,
      ya: 0,
      yb: 0,
      kind: Kind.Valley,
      p0: depth,
      p1: rims[i]!,
      p2: rims[i + 1]!,
      p3: floors[i]!,
      p4: floors[i + 1]!,
      owner,
    });
  return segs;
}
