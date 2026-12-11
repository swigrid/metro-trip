import {
  AdditiveBlending,
  Group,
  Mesh,
  type MeshBasicMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import {
  BARRIER_OUT,
  CLEAR_M,
  CROSSING_CAM,
  crossingKind,
  DECK_Y,
  LevelCrossing,
  roadHeight,
  ROAD_Y,
  ROADS,
  STOP_OUT,
  ZONE,
  type CrossingEvent,
  type CrossingKind,
  type CrossingTrain,
  type RoadKind,
} from '../core/crossing';
import { outward } from '../core/doubleTrack';
import type { Vec3 } from '../core/math';
import { PiecePath, type Piece } from '../core/path';
import { CAR_LENGTH, RoadTraffic } from '../core/roadTraffic';
import type { WorldId } from '../core/types';
import { WORLDS } from '../core/worlds';
import type { CarFleet } from './cars';
import { GeoBuilder, placementMatrix } from './kit';
import { ARM_STEP, HORIZON, roadArm, type RoadEnd } from '../core/roads';
import type { SiteKind } from '../core/site';
import type { RoadRecord } from './avenue';
import { QUAY_Y } from './decor';
import { MAT } from './materials';
import { glowTexture } from './sparks';
import { sweep } from './sweep';

/** A road reaches at least this far from the line on each side, so cars have room to queue (metres). */
const MIN_REACH = 32;
/**
 * Along the sea or the harbour, the road turns along the shore this far from
 * the line (metres, measured as scenery is: see `outward`), clear of the water.
 */
const SHORE_LAT: Partial<Record<WorldId, number>> = { sea: 11, harbor: 9.5 };
const SHORE_TURN = 4;
const SHORE_LENGTH = 85;
/** Lane paint reaches this far from the crossing along the road (metres). */
const PAINT_REACH = 140;
/** Radius of the turning loop at a road's dead end, in front of its house (metres). */
export const LOOP_R = 6.5;
/** Height of the barrier's pivot and of the signal's lamps above the road (metres). */
const PIVOT_Y = 0.95;
const LAMP_Y = 2.9;
const LAMP_GAP = 0.33;
const CROSS_Y = 3.85;
/** Seconds the lamps flash after a tap. */
export const TAP_FLASH_S = 2.2;

const tmpP = new Vector3();
const tmpR = new Vector3();

/** Asphalt or earth, by road and world. */
const SURFACE: Record<RoadKind, number> = {
  avenue: 0x2b2f36,
  road: 0x474b52,
  lane: 0x5c6067,
  track: 0x9a7b55,
};
const TRACK_EARTH: Partial<Record<WorldId, number>> = {
  desert: 0xc7955a,
  jungle: 0x7a5a3a,
  mountains: 0xb9b2a6,
  rainbow: 0x8a7354,
};
const PAINT = 0xf2f0dc;
const RED = 0xd8342b;
const WHITE = 0xf4f5f2;
const DARK = 0x23262b;

/** What the camera needs to frame a crossing: where it is, which way the line runs, how wide the road is. */
export interface CrossingFocus {
  /** World position of the crossing on our track, and the line's heading there. */
  centre: Vector3;
  heading: number;
  halfWidth: number;
  /** How far each lane is from the road's middle. */
  lane: number;
}

/** The road as a path along the ground, from its start (left of the line) to its end (right of it). */
interface RoadPlan {
  path: PiecePath;
  /** Distance along the road where it crosses our track. */
  aC: number;
  /** Height of the ground it lies on, left and right of the line (on a harbour's quay it is higher). */
  ground: [number, number];
  /** How each end ends: beyond the horizon, or at a house with a turning loop. */
  ends: [RoadEnd, RoadEnd];
}

/**
 * The road over the crossing: straight across the line and on beyond the
 * horizon (turning away from the way ahead, see roadArm). An arm that meets
 * something first (another track, a road, a house) ends at a house with a
 * turning loop. Along the sea or the harbour, the arm on the water's side
 * turns to run along the shore instead of into the water, to a house there.
 */
function* planRoad(
  piece: Piece,
  free: (x: number, z: number, r?: number) => boolean,
  far: (x: number, z: number) => boolean,
  freeNear: (x: number, z: number) => boolean,
): Generator<void, RoadPlan, void> {
  const c = piece.crossingS!;
  const C = piece.path.pointAt(c);
  const h = piece.path.headingAt(c);
  const tx = Math.cos(h);
  const tz = Math.sin(h);
  const nx = -tz;
  const nz = tx;
  const waterSide = WORLDS[piece.spec.world].water ? piece.spec.side : 0;
  const ends: [RoadEnd, RoadEnd] = ['horizon', 'horizon'];
  const arm = (sign: 1 | -1): Vec3[] => {
    const pts: Vec3[] = [];
    const k = sign < 0 ? 0 : 1;
    if (sign === waterSide) {
      ends[k] = 'destination';
      const lat = outward(sign * (SHORE_LAT[piece.spec.world] ?? 11));
      const zb = lat - sign * SHORE_TURN;
      for (let r = 1; r <= Math.abs(zb); r++)
        pts.push({ x: C.x + nx * r * sign, y: 0, z: C.z + nz * r * sign });
      // A quarter turn back along the line (the way our train comes from)...
      for (let k = 1; k <= 8; k++) {
        const th = (k / 8) * (Math.PI / 2);
        const X = -SHORE_TURN + SHORE_TURN * Math.cos(th);
        const Z = zb + sign * SHORE_TURN * Math.sin(th);
        pts.push({ x: C.x + tx * X + nx * Z, y: 0, z: C.z + tz * X + nz * Z });
      }
      // ...and along the shore, beside the track.
      const p = new Vector3();
      const end = Math.max(6, c - SHORE_TURN - SHORE_LENGTH);
      for (let s = c - SHORE_TURN - 1; s >= end; s -= 1) {
        piece.path.pointAt(s, p);
        const hs = piece.path.headingAt(s);
        const x = p.x - Math.sin(hs) * lat;
        const z = p.z + Math.cos(hs) * lat;
        if (s < c - 30 && !free(x, z)) break;
        pts.push({ x, y: 0, z });
      }
      return pts;
    }
    const a = Math.atan2(nz * sign, nx * sign);
    const got = roadArm(
      C.x + nx * sign,
      C.z + nz * sign,
      a,
      MIN_REACH,
      HORIZON + 15,
      (x, z, along) => (along <= MIN_REACH ? freeNear(x, z) : free(x, z)),
      far,
    );
    if (!got.complete) {
      ends[k] = 'destination';
      // Room for the turning loop before whatever is in the way.
      const keep = Math.ceil(MIN_REACH / 2 / ARM_STEP);
      while (got.points.length > keep) {
        const e = got.points[got.points.length - 1]!;
        if (free(e.x, e.z, LOOP_R + 1)) break;
        got.points.pop();
      }
    }
    return got.points;
  };
  const left = arm(-1).reverse();
  yield;
  const right = arm(1);
  yield;
  const points = [...left, { x: C.x, y: 0, z: C.z }, ...right];
  let aC = 0;
  for (let i = 1; i <= left.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    aC += Math.hypot(b.x - a.x, b.z - a.z);
  }
  const quay = piece.spec.world === 'harbor' ? QUAY_Y + 0.02 : ROAD_Y;
  const ground: [number, number] = [waterSide < 0 ? quay : ROAD_Y, waterSide > 0 ? quay : ROAD_Y];
  return { path: new PiecePath(points, { dense: true }), aC, ground, ends };
}

export interface CrossingBuild {
  view: CrossingView;
  /** Ground the scenery must keep off: the road (and its loops and houses), the camera's spot and line of sight. */
  blockers: [number, number, number, SiteKind][];
  roads: RoadRecord[];
}

/**
 * Build a level crossing on a piece that has one: the road (into the piece's
 * scenery `b`) and the crossing itself (signals, barriers, lamps), which
 * lives in its own group so it can move and be tapped. One slice per step,
 * like all the scenery (see PieceView.step).
 */
export function* buildCrossing(
  piece: Piece,
  b: GeoBuilder,
  /** Is the ground free for the road (or for a turning loop `r` metres round)? */
  free: (x: number, z: number, r?: number) => boolean,
  /** May a house this big stand here (the scenery's own rule)? */
  room: (x: number, z: number, r: number) => boolean = () => true,
  /** Is (x, z) beyond the horizon, far from every track? */
  far: (x: number, z: number) => boolean = () => true,
  /** Near the line (its own tracks are crossed there): is the ground otherwise free? */
  freeNear: (x: number, z: number) => boolean = () => true,
): Generator<void, CrossingBuild, void> {
  const road = piece.spec.road ?? 'road';
  const plan = yield* planRoad(piece, free, far, freeNear);
  yield;
  const view = new CrossingView(piece, road, plan);
  yield;
  paveRoad(piece, road, plan, b);
  yield;
  const blockers: [number, number, number, SiteKind][] = [];
  const spec = ROADS[road];
  const p = new Vector3();
  for (let a = 0; a <= plan.path.length; a += 3) {
    plan.path.pointAt(a, p);
    blockers.push([p.x, p.z, spec.halfWidth + 1.2, 'road']);
  }
  // A dead end: a turning loop, and a house beyond it if there is room (else the loop alone).
  const surface = road === 'track' ? (TRACK_EARTH[piece.spec.world] ?? SURFACE.track) : SURFACE[road];
  for (const k of [0, 1] as const) {
    if (plan.ends[k] !== 'destination') continue;
    const a = k === 0 ? 0 : plan.path.length;
    const e = plan.path.pointAt(a, new Vector3());
    const h = plan.path.headingAt(a) + (k === 0 ? Math.PI : 0);
    const y = plan.ground[k] + 0.004;
    b.cyl(LOOP_R, LOOP_R, 0.05, surface, { x: e.x, y: y - 0.025 + 0.03, z: e.z }, 16);
    blockers.push([e.x, e.z, LOOP_R + 0.8, 'road']);
    const hx = e.x + Math.cos(h) * (LOOP_R + 6);
    const hz = e.z + Math.sin(h) * (LOOP_R + 6);
    if (room(hx, hz, 4.5)) {
      const [wall, roof] = HOUSE[piece.spec.world];
      placeHouse(b, hx, hz, -h + Math.PI / 2, wall, roof, plan.ground[k] - ROAD_Y);
      blockers.push([hx, hz, 4.5, 'big']);
    }
  }
  // The camera's spot beside the road, the way it may back off, and its view of the crossing (see CameraRig).
  const f = view.focus;
  const { ahead, out, maxDolly } = CROSSING_CAM;
  const len = Math.hypot(ahead, out);
  for (let d = -len * 0.7; d <= maxDolly; d += 4) {
    const X = ahead + (ahead / len) * d;
    const Z = out + (out / len) * d;
    blockers.push([
      f.centre.x + Math.cos(f.heading) * X - Math.sin(f.heading) * Z,
      f.centre.z + Math.sin(f.heading) * X + Math.cos(f.heading) * Z,
      4 + Math.max(0, d) * 0.12,
      'room',
    ]);
  }
  const points: Vec3[] = [];
  for (let a = 0; a < plan.path.length - 0.5; a += 2) {
    plan.path.pointAt(a, p);
    points.push({ x: p.x, y: 0, z: p.z });
  }
  plan.path.pointAt(plan.path.length, p);
  points.push({ x: p.x, y: 0, z: p.z });
  const roads: RoadRecord[] = [{ name: 'crossing', points, ends: plan.ends, halfWidth: spec.halfWidth }];
  return { view, blockers, roads };
}

/** Wall and roof of the house at a road's dead end, by world. */
const HOUSE: Record<WorldId, [number, number]> = {
  meadow: [0xf2e6d0, 0xb5442f],
  mountains: [0x8a5a3a, 0x5b3a2a],
  sea: [0xf7f1e3, 0x2e86de],
  city: [0x5b6a85, 0x2b313b],
  desert: [0xd9b47a, 0xc0703f],
  jungle: [0x9a7b55, 0x4f7a35],
  harbor: [0x8f9aa6, 0xb5442f],
  rainbow: [0xf2e6d0, 0x6b5b73],
  christmas: [0xa8302a, 0x3a2a24],
};

/** A house facing the loop in front of it, with its door to the road. */
function placeHouse(
  b: GeoBuilder,
  x: number,
  z: number,
  ry: number,
  wall: number,
  roof: number,
  y: number,
): void {
  const prev = b.base;
  b.base = placementMatrix({ x, y, z, ry });
  b.box(6, 3.2, 4.6, wall, { y: 1.6 });
  b.cone(4.5, 2.6, roof, { y: 4.5, ry: Math.PI / 4, sz: 0.78 }, 4);
  b.box(1.1, 2, 0.1, 0x6b4a2a, { y: 1, z: 2.32 });
  for (const wx of [-1.9, 1.9]) b.box(1, 0.9, 0.1, 0x9fc6e8, { x: wx, y: 1.9, z: 2.32 });
  b.base = prev;
}

/** Road surface, deck over the tracks and paint. */
function paveRoad(piece: Piece, road: RoadKind, plan: RoadPlan, b: GeoBuilder): void {
  const { path, aC, ground } = plan;
  const hw = ROADS[road].halfWidth;
  const y = (a: number) => roadHeight(a - aC, ground);
  const surface = road === 'track' ? (TRACK_EARTH[piece.spec.world] ?? SURFACE.track) : SURFACE[road];
  b.triangles(
    sweep(path, [], {
      step: 1,
      flat: true,
      profileAt: (a) => [
        [hw, y(a)],
        [-hw, y(a)],
      ],
    }),
    surface,
  );
  // Panels over both tracks, level with the rails (planks on a field track).
  const d0 = aC + ZONE.lo - 0.5;
  const d1 = aC + ZONE.hi + 0.5;
  b.triangles(
    sweep(path, [], {
      s0: d0,
      s1: d1,
      step: 0.5,
      flat: true,
      profileAt: () => [
        [hw - 0.05, DECK_Y + 0.006],
        [-hw + 0.05, DECK_Y + 0.006],
      ],
    }),
    road === 'track' ? 0x8a6a48 : 0x8f918d,
  );
  // All the paint in one geometry (many small parts would cost time to merge).
  const paint: number[] = [];
  const line = (s0: number, s1: number, lat: number, w: number, out = paint) =>
    out.push(
      ...sweep(path, [], {
        s0,
        s1,
        step: 1,
        flat: true,
        profileAt: (a) => [
          [lat + w / 2, y(a) + 0.012],
          [lat - w / 2, y(a) + 0.012],
        ],
      }),
    );
  const off = (a: number) => a < d0 - 0.5 || a > d1 + 0.5;
  if (road === 'track') {
    // Two ruts worn by wheels.
    const ruts: number[] = [];
    for (const lat of [-1, 1]) line(0, path.length, lat * ROADS.track.lane, 0.5, ruts);
    b.triangles(ruts, 0x7d6244);
    return;
  }
  // Paint near the crossing only: further out the fog has it.
  const p0 = Math.max(1, aC - PAINT_REACH);
  const p1 = Math.min(path.length - 1, aC + PAINT_REACH);
  if (road !== 'lane') for (let a = p0; a < p1; a += 3) if (off(a) && off(a + 1.6)) line(a, a + 1.6, 0, 0.14);
  if (road === 'avenue')
    for (const lat of [-1, 1]) {
      line(p0, d0 - 0.5, lat * (hw - 0.3), 0.14);
      line(d1 + 0.5, p1, lat * (hw - 0.3), 0.14);
    }
  // Stop lines across the lane coming in on each side.
  const stop0 = aC + ZONE.lo - STOP_OUT;
  const stop1 = aC + ZONE.hi + STOP_OUT;
  line(stop0 - 0.35, stop0, hw / 2, hw - 0.2);
  line(stop1, stop1 + 0.35, -hw / 2, hw - 0.2);
  b.triangles(paint, PAINT);
}

/**
 * One level crossing as drawn: its signals, barriers and lamps (in `group`,
 * placed and turned with the line, so +x runs along our track and +z to its
 * right), and the logic of the crossing and the cars on its road.
 */
export class CrossingView {
  readonly group = new Group();
  readonly kind: CrossingKind;
  readonly state: LevelCrossing;
  readonly traffic: RoadTraffic;
  readonly focus: CrossingFocus;
  /** Route distance of the crossing. */
  readonly at: number;
  private readonly road: PiecePath;
  private readonly aC: number;
  private readonly ground: [number, number];
  private readonly lane: number;
  private readonly arms: { pivot: Group; dir: 1 | -1 }[] = [];
  private readonly lampMats: MeshBasicMaterial[] = [];
  private readonly haloMats: SpriteMaterial[] = [];
  /** Seconds left of the lamps flashing after a tap. */
  private tapFlash = 0;

  constructor(
    piece: Piece,
    readonly roadKind: RoadKind,
    plan: RoadPlan,
  ) {
    this.kind = crossingKind(roadKind);
    const spec = ROADS[roadKind];
    const c = piece.crossingS!;
    this.at = piece.s0 + c;
    this.road = plan.path;
    this.aC = plan.aC;
    this.ground = plan.ground;
    this.lane = spec.lane;
    this.state = new LevelCrossing(this.kind, this.at, spec.halfWidth + CLEAR_M);
    this.traffic = new RoadTraffic(
      {
        length: plan.path.length,
        zone: [plan.aC + ZONE.lo, plan.aC + ZONE.hi],
        stopOut: STOP_OUT,
        spec,
      },
      piece.spec.seed ^ 0x51ed27,
    );
    const centre = piece.path.pointAt(c);
    const heading = piece.path.headingAt(c);
    this.focus = { centre, heading, halfWidth: spec.halfWidth, lane: spec.lane };
    this.group.position.copy(centre);
    this.group.rotation.y = -heading;
    this.build(spec.halfWidth);
  }

  private build(hw: number): void {
    const eq = this.state.equipment;
    const kit = new GeoBuilder();
    const lamps = [new GeoBuilder(), new GeoBuilder()];
    const tex = glowTexture();
    if (eq.lights)
      for (let i = 0; i < 2; i++) {
        const lamp = MAT.glow.clone();
        lamp.color.setScalar(0.2);
        this.lampMats.push(lamp);
        this.haloMats.push(
          new SpriteMaterial({
            color: 0xff3a22,
            transparent: true,
            blending: AdditiveBlending,
            depthWrite: false,
            opacity: 0,
            ...(tex ? { map: tex } : {}),
          }),
        );
      }
    const halos: { x: number; z: number; lamp: number }[] = [];
    for (const dir of [1, -1] as const) {
      // Each side has its signal on the right of the cars coming in, facing them.
      const X = -dir * (hw + 0.8);
      const Z = dir > 0 ? ZONE.lo - BARRIER_OUT : ZONE.hi + BARRIER_OUT;
      const field = !eq.lights;
      const post = field ? 0x8a6a48 : WHITE;
      const top = eq.bell ? CROSS_Y + 0.55 : CROSS_Y + 0.2;
      kit.cyl(0.08, 0.1, top, post, { x: X, y: top / 2, z: Z }, 6);
      if (!field)
        for (let y = 0.3; y < 2.4; y += 0.8) kit.cyl(0.085, 0.085, 0.4, RED, { x: X, y: y + 0.2, z: Z }, 6);
      kit.box(0.5, 0.12, 0.5, 0x9a9c98, { x: X, y: 0.06, z: Z });
      // The warning cross: two white boards with red edges.
      for (const rz of [Math.PI / 4, -Math.PI / 4]) {
        kit.box(1.5, 0.3, 0.05, RED, { x: X, y: CROSS_Y, z: Z, rz });
        kit.box(1.36, 0.18, 0.07, WHITE, { x: X, y: CROSS_Y, z: Z, rz });
      }
      if (eq.bell) kit.sphere(0.2, DARK, { x: X, y: top + 0.05, z: Z, sy: 0.7 }, 8, 5);
      if (eq.lights) {
        // A dark board with two round lamps on each face, under a hood each.
        kit.box(1.15, 0.55, 0.1, DARK, { x: X, y: LAMP_Y, z: Z });
        kit.box(0.1, 0.4, 0.1, DARK, { x: X, y: LAMP_Y - 0.4, z: Z });
        for (const face of [-1, 1])
          for (const k of [0, 1]) {
            const lx = X + (k ? LAMP_GAP : -LAMP_GAP);
            const lz = Z + face * 0.07;
            lamps[k]!.cyl(0.16, 0.16, 0.04, 0xff2a1a, { x: lx, y: LAMP_Y, z: lz, rx: Math.PI / 2 }, 12);
            kit.box(0.42, 0.05, 0.2, DARK, { x: lx, y: LAMP_Y + 0.21, z: lz + face * 0.08 });
            halos.push({ x: lx, z: Z + face * 0.16, lamp: k });
          }
      }
      if (eq.barriers) {
        // The drive beside the road, and the arm on its pivot.
        const ax = -dir * (hw + 0.45);
        const az = Z + dir * 0.4;
        kit.box(0.42, 1.05, 0.5, 0xc9ccc4, { x: ax - dir * 0.05, y: 0.52, z: az });
        // A full barrier reaches over the whole road, a half one over the lane coming in.
        const length = eq.barriers === 'full' ? 2 * hw + 0.4 : hw + 0.55;
        const arm = new GeoBuilder();
        const seg = 0.55;
        for (let y = 0; y < length; y += seg) {
          const l = Math.min(seg, length - y);
          arm.box(0.1, l, 0.08, Math.round(y / seg) % 2 ? RED : WHITE, { y: y + l / 2 });
        }
        arm.box(0.16, 0.45, 0.16, DARK, { y: -0.25 });
        arm.sphere(0.07, RED, { y: length - 0.05, z: 0.06 }, 6, 4);
        const pivot = new Group();
        pivot.position.set(ax, PIVOT_Y, az);
        const mesh = new Mesh(arm.build()!, MAT.scenery);
        mesh.castShadow = true;
        pivot.add(mesh);
        this.group.add(pivot);
        this.arms.push({ pivot, dir });
      }
    }
    const geo = kit.build();
    if (geo) {
      const m = new Mesh(geo, MAT.scenery);
      m.castShadow = true;
      this.group.add(m);
    }
    for (const k of [0, 1]) {
      const g = lamps[k]!.build();
      if (g) this.group.add(new Mesh(g, this.lampMats[k]!));
    }
    for (const h of halos) {
      const s = new Sprite(this.haloMats[h.lamp]!);
      s.position.set(h.x, LAMP_Y, h.z);
      s.scale.setScalar(1.5);
      this.group.add(s);
    }
    this.setArms();
  }

  /** The child tapped the crossing: its lamps flash for a moment (the game rings the bell). */
  tapped(): void {
    this.tapFlash = TAP_FLASH_S;
  }

  /** The lamp lit now (0 or 1), or null. */
  get lamp(): 0 | 1 | null {
    const l = this.state.lamp;
    if (l !== null || this.tapFlash <= 0 || !this.state.equipment.lights) return l;
    return Math.floor(this.tapFlash / 0.3) % 2 === 0 ? 0 : 1;
  }

  /**
   * Advance the crossing and its cars. `warnIn`: seconds until our train sets
   * it off, when it is on its way (a car is called so one waits in the picture).
   */
  update(
    dt: number,
    trains: readonly CrossingTrain[],
    warnIn: number | null,
    /** Is a car at (x, z) out of sight? Cars come and go only there. */
    hidden: (x: number, z: number) => boolean = () => true,
  ): CrossingEvent[] {
    const events = this.state.update(dt, trains);
    this.tapFlash = Math.max(0, this.tapFlash - dt);
    this.traffic.update(dt, this.state.open, warnIn, -1, (a) => {
      this.road.pointAt(a, tmpP);
      return hidden(tmpP.x, tmpP.z);
    });
    this.setArms();
    const lit = this.lamp;
    for (let k = 0; k < this.lampMats.length; k++) {
      this.lampMats[k]!.color.setScalar(lit === k ? 1.25 : 0.2);
      this.haloMats[k]!.opacity = lit === k ? 0.95 : 0;
    }
    return events;
  }

  private setArms(): void {
    const k = this.state.barrier;
    const angle = (k * k * (3 - 2 * k) * Math.PI) / 2;
    for (const { pivot, dir } of this.arms) pivot.rotation.z = -dir * angle;
  }

  /** Hand the cars on the road to the fleet that draws them. */
  drawCars(fleet: CarFleet): void {
    const p = tmpP;
    const r = tmpR;
    for (const c of this.traffic.cars) {
      this.road.pointAt(c.a, p);
      this.road.rightAt(c.a, r);
      p.addScaledVector(r, this.lane * c.dir);
      const half = CAR_LENGTH / 2;
      const yf = roadHeight(c.a + c.dir * half - this.aC, this.ground);
      const yb = roadHeight(c.a - c.dir * half - this.aC, this.ground);
      p.y = (yf + yb) / 2;
      const heading = this.road.headingAt(c.a) + (c.dir < 0 ? Math.PI : 0);
      fleet.add(p, heading, Math.atan2(yf - yb, CAR_LENGTH), c.size, c.colour, c.waiting || c.v < 1.5);
    }
  }

  /** How many cars are on the tracks' danger zone now (tests and debugging). */
  get onTracks(): number {
    return this.traffic.onTracks().length;
  }

  /** Is (x, z) on the road where it crosses the line (no mast may stand there)? */
  covers(x: number, z: number, margin = 1.8): boolean {
    const { centre: c, heading: h, halfWidth } = this.focus;
    const dx = x - c.x;
    const dz = z - c.z;
    const along = dx * Math.cos(h) + dz * Math.sin(h);
    const across = -dx * Math.sin(h) + dz * Math.cos(h);
    return Math.abs(along) < halfWidth + margin && across > ZONE.lo - 8 && across < ZONE.hi + 8;
  }

  /** Its own materials (the geometry goes with the piece's group). */
  dispose(): void {
    for (const m of this.lampMats) m.dispose();
    for (const m of this.haloMats) m.dispose();
  }
}
