/*
 * The city's avenue: a street along the line, always on the same side for
 * the whole run through the city (the side the branches never leave to), so
 * it carries on from one piece of track to the next. Side streets lead off it
 * beyond the horizon; where the city begins or the line ends in the depot, the
 * avenue turns into one of them, and where a road crosses the line it meets
 * that road. Before a tunnel it leaves along a side street and comes back after
 * the mountain. Its cars come in along one side street and leave along another
 * (see core/streetTraffic.ts).
 */
import { Vector3 } from 'three';
import { outward, PLATFORM_SIDE } from '../core/doubleTrack';
import type { Vec3 } from '../core/math';
import { PiecePath, type Piece } from '../core/path';
import { ARM_STEP, HORIZON, roadArm, type RoadEnd } from '../core/roads';
import type { Rng } from '../core/rng';
import type { SiteMap } from '../core/site';
import type { Trip } from '../core/streetTraffic';
import { ROADS } from '../core/crossing';
import type { GeoBuilder } from './kit';
import { sweep } from './sweep';

/** The avenue's middle from the line (measured as scenery is, see `outward`), half its width and its lanes. */
export const AVENUE = { lat: 12.5, half: 3.5, lane: 1.75 } as const;
/** Half the width of a side street and its lanes. */
export const STREET = { half: 3, lane: 1.5 } as const;
/** Around a station on the avenue's side, the avenue swings this much further out (behind the platform). */
const STATION_SWING = 7.5;
/** Side streets keep this far apart and this far from the avenue's ends (metres). */
const STREET_GAP = 38;
const END_ROOM = 12;
/** Before and after a tunnel the avenue keeps this far from the mountain (metres). */
const TUNNEL_ROOM = 16;
/** Radius of the turning loop at a dead end of the avenue. */
const LOOP = 7.5;
/** Radius of the corner where a car turns between a street and the avenue. */
const TURN_R = 6;
const ASPHALT = 0x23262d;
const PAINT = 0xf2f0dc;

export interface AvenueCtx {
  piece: Piece;
  rng: Rng;
  b: GeoBuilder;
  site: SiteMap;
  owner: number;
  /** Is (x, z) more than `r` metres from every track in the scene? */
  offTracks(x: number, z: number, r: number): boolean;
}

/** A road's far end is beyond the horizon once it is this far from every track in the scene. */
const farFromTracks = (ctx: AvenueCtx) => (x: number, z: number) => ctx.offTracks(x, z, HORIZON);

/** A road as laid: its middle line and how each end ends (tests check every one). */
export interface RoadRecord {
  name: string;
  points: Vec3[];
  ends: [RoadEnd, RoadEnd];
  halfWidth: number;
}

export interface AvenueBuild {
  trips: Trip[];
  roads: RoadRecord[];
  /** The avenue's centre line (its own arc length, mapped to the piece by `baseS`). */
  path: PiecePath;
  /** Stretches of the piece (local arc lengths) where the avenue is. */
  stretches: [number, number][];
}

interface Street {
  /** Avenue arc length of the junction. */
  u: number;
  /** It starts at the avenue's far edge, so the avenue ends in it (a corner). */
  corner: boolean;
  points: Vec3[];
}

const v = new Vector3();
const r = new Vector3();

/** The avenue's lateral position at local `s`: swung out behind a platform on its side. */
function avenueLat(piece: Piece, side: 1 | -1, s: number): number {
  let lat = AVENUE.lat;
  const c = piece.stationS;
  if (c !== undefined && side === PLATFORM_SIDE) {
    const d = Math.abs(s - c);
    const k = d < 34 ? 1 : d > 58 ? 0 : 1 - (d - 34) / 24;
    lat += STATION_SWING * k * k * (3 - 2 * k);
  }
  return outward(side * lat);
}

/** Plan, pave and register the avenue of one city piece. One slice per step. */
export function* buildAvenue(ctx: AvenueCtx): Generator<void, AvenueBuild, void> {
  const { piece, site, owner, b } = ctx;
  const side = piece.spec.side;
  const L = piece.path.length;
  const pts: Vec3[] = [];
  const tags: number[] = [];
  for (let s = 0; s <= L + 1e-6; s += 1) {
    const ss = Math.min(s, L);
    piece.path.pointAt(ss, v);
    piece.path.rightAt(ss, r);
    const lat = avenueLat(piece, side, ss);
    pts.push({ x: v.x + r.x * lat, y: 0, z: v.z + r.z * lat });
    tags.push(ss);
    if (ss >= L) break;
  }
  const path = new PiecePath(pts, { dense: true, tags });
  const uOf = (s: number): number => {
    // Arc length on the avenue beside local `s` (the avenue is sampled once a metre).
    const i = Math.min(pts.length - 1, Math.max(0, Math.round(s)));
    return path.length * (i / (pts.length - 1));
  };
  yield;

  /** A side street at avenue arc length `u`, out beyond the horizon, if the way is free. */
  const street = (u: number, corner: boolean): Street | null => {
    path.pointAt(u, v);
    const h = path.headingAt(u);
    const dir = h + (side * Math.PI) / 2;
    const start = corner ? -AVENUE.half : AVENUE.half;
    const x0 = v.x + Math.cos(dir) * start;
    const z0 = v.z + Math.sin(dir) * start;
    const arm = roadArm(
      x0,
      z0,
      dir,
      15,
      HORIZON + 15,
      (x, z, along) => {
        if (corner && along < 2 * AVENUE.half + 1) return true;
        return ctx.offTracks(x, z, STREET.half + 3.5) && site.free(x, z, STREET.half + 0.6);
      },
      farFromTracks(ctx),
    );
    return arm.complete ? { u, corner, points: arm.points } : null;
  };

  // Where the avenue is: from the start (or a street the city begins with) to the end
  // (or the street it leaves by before the depot), with gaps at a tunnel and a crossing road.
  const runStart = piece.spec.bias !== 0 || piece.s0 === 0;
  const runEnd = piece.spec.kind === 'depot';
  const tunnel = piece.tunnel;
  const crossingHalf = piece.crossingS !== undefined ? ROADS[piece.spec.road ?? 'road'].halfWidth + 0.2 : 0;
  interface Stretch {
    s0: number;
    s1: number;
    start: RoadEnd;
    end: RoadEnd;
    first?: Street;
    last?: Street;
  }
  const stretches: Stretch[] = [];
  const open: {
    s0: number;
    s1: number;
    start: 'continues' | 'corner' | 'joins';
    end: 'continues' | 'corner' | 'joins';
  }[] = [];
  // Gaps: the mountain of a tunnel, the road over a crossing (the avenue meets it), and
  // anything of another piece's that stands where the avenue would run.
  type Kind = 'continues' | 'corner' | 'joins';
  const gaps: { s0: number; s1: number; kind: Kind }[] = [];
  if (tunnel) gaps.push({ s0: tunnel.s0 - TUNNEL_ROOM, s1: tunnel.s1 + TUNNEL_ROOM, kind: 'corner' });
  // The river's valley (the city's big moment): the avenue turns off before it and comes back after.
  const river = piece.scenic?.id === 'river' ? piece.viaduct : undefined;
  if (river) gaps.push({ s0: river.s0 - TUNNEL_ROOM, s1: river.s1 + TUNNEL_ROOM, kind: 'corner' });
  if (piece.crossingS !== undefined)
    gaps.push({ s0: piece.crossingS - crossingHalf, s1: piece.crossingS + crossingHalf, kind: 'joins' });
  let taken = -1;
  for (let s = 0; s <= L; s += 2) {
    const u = uOf(s);
    path.pointAt(u, v);
    // Other roads it simply crosses (a junction); anything else breaks it.
    const blocked = !site.free(
      v.x,
      v.z,
      AVENUE.half + 0.6,
      (d) => d.owner === owner || d.kind === 'room' || d.kind === 'road',
    );
    if (blocked && taken < 0) taken = s;
    if ((!blocked || s + 2 > L) && taken >= 0) {
      gaps.push({ s0: taken - 8, s1: (blocked ? L : s) + 8, kind: 'corner' });
      taken = -1;
    }
  }
  gaps.sort((p, q) => p.s0 - q.s0);
  let s0 = 0;
  let startKind: Kind = runStart ? 'corner' : 'continues';
  for (const g of gaps) {
    if (g.s0 > s0) open.push({ s0, s1: g.s0, start: startKind, end: g.kind });
    if (g.s1 > s0) {
      s0 = g.s1;
      startKind = g.kind;
    }
  }
  if (s0 < L) open.push({ s0, s1: L, start: startKind, end: runEnd ? 'corner' : 'continues' });

  for (const o of open) {
    let a = o.s0;
    let z = o.s1;
    let first: Street | undefined;
    let last: Street | undefined;
    let start: RoadEnd = o.start === 'corner' ? 'joins' : o.start;
    let end: RoadEnd = o.end === 'corner' ? 'joins' : o.end;
    // A corner end: the avenue turns into a street to the horizon, as near the planned end as the way is free.
    if (o.start === 'corner') {
      for (let s = a + 4; s < (a + z) / 2; s += 4) {
        const st = street(uOf(s), true);
        if (st) {
          first = st;
          a = s;
          break;
        }
        yield;
      }
      if (!first) start = 'destination';
    }
    if (o.end === 'corner') {
      for (let s = z - 4; s > (a + z) / 2; s -= 4) {
        const st = street(uOf(s), true);
        if (st) {
          last = st;
          z = s;
          break;
        }
        yield;
      }
      if (!last) end = 'destination';
    }
    if (z - a > 6)
      stretches.push({ s0: a, s1: z, start, end, ...(first ? { first } : {}), ...(last ? { last } : {}) });
    yield;
  }

  const roads: RoadRecord[] = [];
  const trips: Trip[] = [];
  const out: [number, number][] = [];
  for (const st of stretches) {
    let u0 = uOf(st.s0) + (st.first ? STREET.half : 0);
    let u1 = uOf(st.s1) - (st.last ? STREET.half : 0);
    // Turning loops where the avenue could not turn into a street (a dead end, but a tidy one),
    // drawn back along it until the loop has room.
    const loopFits = (u: number) => {
      path.pointAt(u, v);
      return site.free(v.x, v.z, LOOP + 0.7, (d) => d.owner === owner && d.kind !== 'tunnel');
    };
    if (st.start === 'destination') while (u1 - u0 > 12 && !loopFits(u0)) u0 += 2;
    if (st.end === 'destination') while (u1 - u0 > 12 && !loopFits(u1)) u1 -= 2;
    const loops: Vec3[] = [];
    if (st.start === 'destination' && loopFits(u0)) loops.push(path.pointAt(u0, new Vector3()));
    if (st.end === 'destination' && loopFits(u1)) loops.push(path.pointAt(u1, new Vector3()));
    // Side streets in between, apart from each other and from the ends.
    const streets: Street[] = [];
    if (st.first) streets.push(st.first);
    if (st.last) streets.push(st.last);
    const free = (u: number) => streets.every((x) => Math.abs(x.u - u) >= STREET_GAP);
    const lo = u0 + END_ROOM;
    const hi = u1 - END_ROOM;
    const swing = piece.stationS !== undefined && side === PLATFORM_SIDE ? uOf(piece.stationS) : null;
    for (let u = lo + ctx.rng.range(0, 10); u <= hi; u += 8) {
      if (!free(u) || (swing !== null && Math.abs(u - swing) < 62)) continue;
      const sstreet = street(u, false);
      if (sstreet) streets.push(sstreet);
      yield;
    }
    streets.sort((p, q) => p.u - q.u);
    yield;

    // Pave: the avenue, its loops, its streets; and register all of it as road.
    b.triangles(
      sweep(
        path,
        [
          [AVENUE.half, 0.03],
          [-AVENUE.half, 0.03],
        ],
        { s0: u0, s1: u1, step: 2, flat: true },
      ),
      ASPHALT,
    );
    for (let u = u0; u <= u1; u += 3) {
      path.pointAt(u, v);
      site.add(owner, 'road', v.x, v.z, AVENUE.half + 0.6);
    }
    for (const p of loops) {
      b.cyl(LOOP, LOOP, 0.03, ASPHALT, { x: p.x, y: 0.03, z: p.z }, 16);
      site.add(owner, 'road', p.x, p.z, LOOP + 0.7);
    }
    const paint: number[] = [];
    const nearStreet = (u: number) => streets.some((x) => Math.abs(x.u - u) < STREET.half + 3);
    for (let u = u0 + 3; u + 2 <= u1 - 3; u += 4)
      if (!nearStreet(u) && !nearStreet(u + 2))
        paint.push(
          ...sweep(
            path,
            [
              [0.07, 0.045],
              [-0.07, 0.045],
            ],
            { s0: u, s1: u + 2, step: 2, flat: true },
          ),
        );
    for (const x of streets) {
      const sp = new PiecePath(x.points, { dense: true });
      b.triangles(
        sweep(
          sp,
          [
            [STREET.half, 0.03],
            [-STREET.half, 0.03],
          ],
          { step: ARM_STEP * 2, flat: true },
        ),
        ASPHALT,
      );
      for (let a = 0; a <= sp.length; a += 4) {
        sp.pointAt(a, v);
        site.add(owner, 'road', v.x, v.z, STREET.half + 0.6);
      }
      for (let a = 2 * AVENUE.half + 3; a + 2 < Math.min(sp.length, 120); a += 4)
        paint.push(
          ...sweep(
            sp,
            [
              [0.07, 0.045],
              [-0.07, 0.045],
            ],
            { s0: a, s1: a + 2, step: 2, flat: true },
          ),
        );
      roads.push({ name: 'street', points: x.points, ends: ['joins', 'horizon'], halfWidth: STREET.half });
    }
    if (paint.length) b.triangles(paint, PAINT);
    const avenuePts: Vec3[] = [];
    for (let u = u0; u < u1 - 0.5; u += 2) {
      path.pointAt(u, v);
      avenuePts.push({ x: v.x, y: 0, z: v.z });
    }
    path.pointAt(u1, v);
    avenuePts.push({ x: v.x, y: 0, z: v.z });
    roads.push({ name: 'avenue', points: avenuePts, ends: [st.start, st.end], halfWidth: AVENUE.half });
    out.push([st.s0, st.s1]);
    yield;

    // Every trip from one street along the avenue to another.
    for (const i of streets)
      for (const j of streets)
        if (i !== j && Math.abs(i.u - j.u) >= 2 * TURN_R + 8) trips.push(trip(path, side, i, j));
  }
  return { trips, roads, path, stretches: out };
}

/** In along street `i`, along the avenue and out along street `j`, keeping to the right. */
function trip(path: PiecePath, side: 1 | -1, i: Street, j: Street): Trip {
  const sigma = Math.sign(j.u - i.u);
  const lane = (u: number, out = new Vector3()): Vector3 => {
    path.pointAt(u, out);
    path.rightAt(u, r);
    return out.addScaledVector(r, sigma * AVENUE.lane);
  };
  const frame = (u: number) => {
    const h = path.headingAt(u);
    const t = { x: Math.cos(h), z: Math.sin(h) };
    const n = { x: -Math.sin(h) * side, z: Math.cos(h) * side };
    const p = path.pointAt(u, new Vector3());
    return { t, n, p };
  };
  const pts: Vec3[] = [];
  const push = (x: number, z: number) => {
    const l = pts[pts.length - 1];
    if (!l || Math.hypot(l.x - x, l.z - z) > 0.2) pts.push({ x, y: 0, z });
  };
  // The street's lanes: in on its right-hand side, out on the other.
  const streetLane = (st: Street, inbound: boolean): Vec3[] => {
    const sp = new PiecePath(st.points, { dense: true });
    const res: Vec3[] = [];
    for (let a = sp.length; a >= 0; a -= 4) {
      sp.pointAt(a, v);
      sp.rightAt(a, r);
      // Walking outwards the path's right is the outbound lane's side.
      const k = inbound ? -STREET.lane : STREET.lane;
      res.push({ x: v.x + r.x * k, y: 0, z: v.z + r.z * k });
    }
    return inbound ? res : res.reverse();
  };
  const bez = (a: Vec3, c: Vec3, b: Vec3) => {
    for (let k = 1; k <= 10; k++) {
      const t = k / 10;
      const w0 = (1 - t) * (1 - t);
      const w1 = 2 * (1 - t) * t;
      const w2 = t * t;
      push(w0 * a.x + w1 * c.x + w2 * b.x, w0 * a.z + w1 * c.z + w2 * b.z);
    }
  };
  // In: down the street to where it meets the avenue.
  const fi = frame(i.u);
  const ci = {
    x: fi.p.x + fi.t.x * side * STREET.lane + fi.n.x * sigma * side * AVENUE.lane,
    y: 0,
    z: fi.p.z + fi.t.z * side * STREET.lane + fi.n.z * sigma * side * AVENUE.lane,
  };
  const ai = { x: ci.x + fi.n.x * TURN_R, y: 0, z: ci.z + fi.n.z * TURN_R };
  for (const p of streetLane(i, true)) {
    // Up to the start of the turn.
    const dn = (p.x - fi.p.x) * fi.n.x + (p.z - fi.p.z) * fi.n.z;
    if (dn > TURN_R + sigma * side * AVENUE.lane) push(p.x, p.z);
  }
  push(ai.x, ai.z);
  const inEnd = arcLength(pts);
  const ub = i.u + side * STREET.lane + sigma * TURN_R;
  const bi = lane(ub);
  bez(ai, ci, bi);
  // Along the avenue.
  const fj = frame(j.u);
  const ue = j.u - side * STREET.lane - sigma * TURN_R;
  for (let u = ub + sigma * 2; (ue - u) * sigma > 0; u += sigma * 2) {
    lane(u, v);
    push(v.x, v.z);
  }
  const ej = lane(ue);
  push(ej.x, ej.z);
  const cj = {
    x: fj.p.x - fj.t.x * side * STREET.lane + fj.n.x * sigma * side * AVENUE.lane,
    y: 0,
    z: fj.p.z - fj.t.z * side * STREET.lane + fj.n.z * sigma * side * AVENUE.lane,
  };
  const fjOut = { x: cj.x + fj.n.x * TURN_R, y: 0, z: cj.z + fj.n.z * TURN_R };
  bez(ej, cj, fjOut);
  const outStart = arcLength(pts);
  for (const p of streetLane(j, false)) {
    const dn = (p.x - fj.p.x) * fj.n.x + (p.z - fj.p.z) * fj.n.z;
    if (dn > TURN_R + sigma * side * AVENUE.lane + 1) push(p.x, p.z);
  }
  return { path: new PiecePath(pts, { dense: true }), inEnd, outStart };
}

function arcLength(pts: readonly Vec3[]): number {
  let l = 0;
  for (let k = 1; k < pts.length; k++) l += Math.hypot(pts[k]!.x - pts[k - 1]!.x, pts[k]!.z - pts[k - 1]!.z);
  return l;
}
