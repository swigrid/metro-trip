import {
  AdditiveBlending,
  Box3,
  Vector3,
  BufferGeometry,
  ConeGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
} from 'three';
import { outward } from '../core/doubleTrack';
import { inRange, type Piece } from '../core/path';
import type { Rng } from '../core/rng';
import { EDGE_STEP, SHORE_SLOPE, type SiteKind, type SiteMap } from '../core/site';
import { buildAvenue, AVENUE, type AvenueBuild } from './avenue';
import type { WorldId } from '../core/types';
import type { GrowThing } from '../core/lure';
import type { Fx } from './fx';
import type { GeoBuilder } from './kit';
import { MAT, paintWater } from './materials';
import { WORLDS } from '../core/worlds';
import * as P from './props';
import { isReal } from './real/flags';
import { LAND } from './real';
import { sweep } from './sweep';
import type { TapKind, TapOptions, TapRegistry, Tappable } from './tappables';
import type { StationInfo } from './structures';
import { christmas } from './xmasDecor';
import { CLIFF_SEA, liftOpening } from './scenic';

export interface DecorCtx {
  piece: Piece;
  rng: Rng;
  b: GeoBuilder;
  glow: GeoBuilder;
  group: Group;
  taps: TapRegistry;
  owned: Tappable[];
  /** Materials created for this piece only (disposed with it). */
  materials: { dispose(): void }[];
  /**
   * True when a thing `r` metres round can stand at (x, z): clear of every
   * track in the scene, of roads, water and everything already standing,
   * and on the land of its own world (not across the border in the next one).
   */
  clear(x: number, z: number, r: number): boolean;
  /** Take the ground at (x, z) (`prop` unless said otherwise). */
  block(x: number, z: number, r: number, kind?: SiteKind): void;
  /** Is (x, z) more than `r` metres from every track in the scene? */
  offTracks(x: number, z: number, r: number): boolean;
  /** The ground plan shared by every piece in the scene, and this piece's name in it. */
  site: SiteMap;
  owner: number;
  /** The city's avenue, once built (its cars drive on it). */
  avenue: AvenueBuild | null;
  /** Persistent side of the current world run (where the sea or harbour is). */
  side: 1 | -1;
  fx: Fx;
  /** What has grown in this world (it is the child's favourite, see lure.ts and grow.ts)... */
  grow: readonly GrowThing[];
  /** ...and what of it found a place on this piece. */
  grown: GrowThing[];
  /** The station on this piece, once built (the Christmas world puts its big tree beside it). */
  station?: StationInfo | null;
  /** What to do when our train stops at this piece's station (the big Christmas tree lights up). */
  arrive?: (() => void)[];
}

export interface Spot {
  x: number;
  z: number;
  s: number;
  lateral: number;
  /** Rotation that makes a prop face the track. */
  face: number;
}

/** How high the realistic land is under (x, z) on this piece (0 in the game's own look). */
export function liftAt(ctx: DecorCtx, x: number, z: number): number {
  return isReal(ctx.piece.spec.world) ? LAND.heightAt(x, z) : 0;
}

/** Is the realistic land at (x, z) too steep for something to stand there? */
function tooSteep(ctx: DecorCtx, x: number, z: number): boolean {
  if (!isReal(ctx.piece.spec.world)) return false;
  const y = LAND.heightAt(x, z);
  const gx = LAND.heightAt(x + 1.5, z) - y;
  const gz = LAND.heightAt(x, z + 1.5) - y;
  return Math.hypot(gx, gz) / 1.5 > 0.32;
}

/**
 * World position `lateral` metres right of the line at local `s`, measured
 * from its edge: on the second track's side the distance counts from that
 * track (see `outward`), so scenery keeps the same room on both sides.
 */
export function spotAt(piece: Piece, s: number, lateral: number): Spot {
  const p = piece.path.pointAt(s);
  const h = piece.path.headingAt(s);
  const lat = outward(lateral);
  return {
    x: p.x - Math.sin(h) * lat,
    z: p.z + Math.cos(h) * lat,
    s,
    lateral,
    face: -h + (lateral > 0 ? Math.PI / 2 : -Math.PI / 2),
  };
}

/** Pick a free spot beside the track, or null after a few attempts. */
export function findSpot(
  ctx: DecorCtx,
  minD: number,
  maxD: number,
  clearance: number,
  side?: 1 | -1,
  sRange?: [number, number],
): Spot | null {
  const L = ctx.piece.path.length;
  for (let attempt = 0; attempt < 6; attempt++) {
    const s = sRange ? ctx.rng.range(sRange[0], sRange[1]) : ctx.rng.range(2, L - 2);
    const sd = side ?? ctx.rng.sign();
    const d = ctx.rng.range(minD, maxD);
    if (inRange(ctx.piece.tunnel, s, 12) && d < 22) continue;
    const spot = spotAt(ctx.piece, s, sd * d);
    if (ctx.clear(spot.x, spot.z, clearance) && !tooSteep(ctx, spot.x, spot.z)) return spot;
  }
  return null;
}

/**
 * Up to `n` things on free spots beside the track, a few per step. `fn`
 * builds one and says whether it fitted (its real outline, see `put` and
 * `addTap`); one that does not gets another spot or two.
 */
export function* scatter(
  ctx: DecorCtx,
  n: number,
  minD: number,
  maxD: number,
  clearance: number,
  fn: (s: Spot) => unknown,
): Steps {
  for (let i = 0; i < n; i++) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const s = findSpot(ctx, minD, maxD, clearance);
      if (!s || fn(s)) break;
    }
    if (i % SCATTER_SLICE === SCATTER_SLICE - 1) yield;
  }
}

/**
 * Build a thing into the piece's scenery at `at`. It stays only where its
 * real outline (measured from what was built) stands on free ground of its
 * own world, which it then takes; otherwise it is taken away again.
 */
export function put(ctx: DecorCtx, at: P.At, fn: (bb: GeoBuilder) => void, kind: SiteKind = 'prop'): boolean {
  const m = ctx.b.mark();
  const g = ctx.glow.mark();
  // On the realistic land everything stands on the ground where it is.
  if (isReal(ctx.piece.spec.world)) at = { ...at, y: (at.y ?? 0) + liftAt(ctx, at.x, at.z) };
  P.placed(ctx.b, at, fn);
  const f = ctx.b.footprint(m);
  if (f && !ctx.clear(f.x, f.z, f.r)) {
    ctx.b.rollback(m);
    ctx.glow.rollback(g);
    return false;
  }
  if (f) ctx.block(f.x, f.z, f.r, kind);
  return true;
}

const tmpBox = new Box3();

/** Things placed by `scatter` in one step. */
const SCATTER_SLICE = 2;

/**
 * A thing the child can tap, at `at`. Unless it flies, swims or is set down
 * on purpose (`free`), it is measured like everything else and stays only
 * where its outline finds free ground of its own world; returns null then.
 */
export function addTap(
  ctx: DecorCtx,
  obj: Object3D,
  at: Spot | P.At,
  kind: TapKind,
  opts: TapOptions = {},
  ry?: number,
  free = false,
): Tappable | null {
  obj.position.set(at.x, 'y' in at && at.y !== undefined ? at.y : 0, at.z);
  if (!free) obj.position.y += liftAt(ctx, at.x, at.z);
  obj.rotation.y = ry ?? ('face' in at ? at.face : (at.ry ?? 0));
  if (!free) {
    obj.updateMatrixWorld(true);
    tmpBox.setFromObject(obj);
    const x = (tmpBox.min.x + tmpBox.max.x) / 2;
    const z = (tmpBox.min.z + tmpBox.max.z) / 2;
    const r = Math.max(tmpBox.max.x - tmpBox.min.x, tmpBox.max.z - tmpBox.min.z) / 2;
    if (!ctx.clear(x, z, r)) {
      obj.traverse((o) => (o as Mesh).isMesh && (o as Mesh).geometry.dispose());
      return null;
    }
    ctx.block(x, z, r, 'prop');
  }
  ctx.group.add(obj);
  const tp = ctx.taps.add(obj, kind, opts);
  ctx.owned.push(tp);
  return tp;
}

/** Glow mesh of an object gets its own material so it can blink on tap. */
function ownGlow(ctx: DecorCtx, obj: Group): MeshBasicMaterial | null {
  const mesh = obj.children.find((c): c is Mesh => c instanceof Mesh && c.material === MAT.glow);
  if (!mesh) return null;
  const mat = MAT.glow.clone();
  mesh.material = mat;
  ctx.materials.push(mat);
  return mat;
}

// ---------- shared pieces ----------

/** Height of the harbour's quay, which reaches from the line to the water (a road over it runs on top). */
export const QUAY_Y = 0.35;

/** Water strip on one side of the track (sea, harbour) with an optional beach or quay. */
function waterSide(
  ctx: DecorCtx,
  near: number,
  shore: { color: number; width: number; y: number; gap?: [number, number] } | null,
): void {
  const { piece, side, b } = ctx;
  // The first piece of a run along the water starts at a junction: its shore comes in at an
  // angle there, so the water stays off the land of the world the train comes from.
  const bay = piece.spec.bias !== 0 ? BAY : 0;
  // The shore keeps out round whatever already stands there (another piece's scenery or roads).
  const from = Math.abs(outward(side * near));
  const L = piece.path.length;
  const n = Math.ceil(L / EDGE_STEP) + 1;
  const edge = new Float32Array(n);
  for (let i = 0; i < n; i++) edge[i] = from + Math.max(0, bay - i * EDGE_STEP) * SHORE_SLOPE;
  const c = piece.path.pointAt(L / 2);
  for (const d of ctx.site.near(c.x, c.z, L / 2 + 420)) {
    if (d.owner === ctx.owner || d.kind === 'room' || d.kind === 'mast') continue;
    const q = piece.path.nearest(d.x, d.z);
    if (q.beyond || q.lateral * side < 0) continue;
    const out = q.lateral * side + d.r + 4;
    const i0 = Math.max(0, Math.floor((q.s - d.r - 12) / EDGE_STEP));
    const i1 = Math.min(n - 1, Math.ceil((q.s + d.r + 12) / EDGE_STEP));
    for (let i = i0; i <= i1; i++) edge[i] = Math.max(edge[i]!, out);
  }
  const shoreAt = (s: number) => {
    const f = Math.max(0, Math.min(n - 1, s / EDGE_STEP));
    const i = Math.min(n - 2, Math.floor(f));
    return edge[i]! + (edge[i + 1]! - edge[i]!) * (f - i);
  };
  // In profile terms (measured as scenery is, before `outward`), how far the shore has moved out.
  const recede = (s: number) => shoreAt(s) - from;
  const strip =
    (a: number, c: number, y: number) =>
    (s: number): [number, number][] => {
      const k = recede(s);
      return side > 0
        ? [
            [outward(c + k), y],
            [outward(a + k), y],
          ]
        : [
            [outward(-a - k), y],
            [outward(-c - k), y],
          ];
    };
  ctx.group.add(
    waterMesh(
      sweep(piece.path, [], { step: 4, flat: true, profileAt: strip(near, 320, 0.07) }),
      piece.spec.world,
    ),
  );
  // Nothing may stand in it (only what floats is put there on purpose).
  ctx.site.addStrip({
    path: piece.path,
    side,
    from,
    owner: ctx.owner,
    edge,
  });
  if (shore) {
    const g = shore.gap;
    const parts: [number, number][] = g
      ? [
          [0, g[0]],
          [g[1], L],
        ]
      : [[0, L]];
    for (const [s0, s1] of parts)
      b.triangles(
        sweep(piece.path, [], {
          s0,
          s1,
          step: 4,
          flat: true,
          profileAt: strip(3.2, near + shore.width, shore.y),
        }),
        shore.color,
      );
  }
}

/** Where the water begins at a junction, the shore reaches the line this far along (metres). */
const BAY = 45;

export function birdsCircling(ctx: DecorCtx, n: number, height: number, kind: 'seagull' | 'parrot'): void {
  const { rng, piece } = ctx;
  for (let i = 0; i < n; i++) {
    const s = spotAt(piece, rng.range(20, piece.path.length - 20), rng.sign() * rng.range(10, 26));
    const r = rng.range(5, 9);
    const phase = rng.next() * 6;
    const speed = rng.range(0.35, 0.6);
    const y0 = height + rng.range(-2, 3);
    const obj = P.makeObject((bb) => (kind === 'seagull' ? P.seagull(bb) : P.parrot(bb)), false);
    obj.scale.setScalar(kind === 'seagull' ? 1.6 : 1.3);
    addTap(
      ctx,
      obj,
      { x: s.x, z: s.z, y: y0 },
      kind,
      {
        radius: 1.4,
        motion: 'none',
        duration: 1.5,
        animate: (tp, _dt, t) => {
          const boost = tp.t > 0 ? 3 : 1;
          const a = t * speed * boost + phase;
          tp.obj.position.set(
            s.x + Math.cos(a) * r,
            y0 + Math.sin(t * 2 + phase) * 0.5 + (tp.t > 0 ? Math.sin((1 - tp.t / 1.5) * Math.PI) * 3 : 0),
            s.z + Math.sin(a) * r,
          );
          tp.obj.rotation.y = -a - Math.PI;
          tp.obj.rotation.z = Math.sin(t * 8 + phase) * 0.15;
        },
      },
      undefined,
      true,
    );
  }
}

// ---------- worlds ----------

function* meadow(ctx: DecorCtx): Steps {
  const { rng, piece } = ctx;
  const greens = [0x3f9a4a, 0x2f8a3e, 0x55b25c, 0x4a9e3f];
  yield;
  yield* scatter(ctx, 2, 9, 30, 2.5, (s) =>
    addTap(
      ctx,
      P.makeObject((bb) => P.cow(bb)),
      s,
      'cow',
      { radius: 1.6 },
      rng.next() * 6,
    ),
  );
  yield;
  yield* scatter(ctx, 3, 8, 26, 2, (s) =>
    addTap(
      ctx,
      P.makeObject((bb) => P.sheep(bb)),
      s,
      'sheep',
      { radius: 1.3 },
      rng.next() * 6,
    ),
  );
  yield;
  yield* scatter(ctx, 24, 7, 48, 2, (s) =>
    put(ctx, { x: s.x, z: s.z, s: rng.range(0.8, 1.4) }, (bb) => P.broadTree(bb, rng, rng.pick(greens))),
  );
  yield;
  yield* scatter(ctx, 10, 5, 25, 1.2, (s) => put(ctx, { x: s.x, z: s.z }, (bb) => P.flowers(bb, rng)));
  yield;
  yield* scatter(ctx, 6, 6, 30, 1, (s) => put(ctx, { x: s.x, z: s.z }, (bb) => P.bush(bb, rng, 0x4f9a3f)));
  yield;
  if (rng.chance(0.55)) {
    for (let k = 0; k < 3; k++) {
      const s = findSpot(ctx, 22, 40, 6);
      if (!s || put(ctx, { x: s.x, z: s.z, ry: s.face }, (bb) => P.farmhouse(bb, 0xf2e6d0, 0xb5442f), 'big'))
        break;
    }
  }
  yield;
  if (rng.chance(0.6)) {
    const s = findSpot(ctx, 18, 36, 5);
    if (s) {
      const mill = P.makeObject((bb) => P.windmillTower(bb));
      const blades = P.makeObject((bb) => P.windmillBlades(bb));
      blades.position.set(0, 6.6, 2.1);
      mill.add(blades);
      addTap(ctx, mill, s, 'windmill', {
        radius: 4,
        duration: 3,
        animate: (tp, dt) => {
          blades.rotation.z -= dt * (tp.t > 0 ? 6 : 0.8);
        },
      });
    }
  }
  yield;
  if (rng.chance(0.7)) {
    const s = findSpot(ctx, 20, 45, 4);
    if (s) {
      const y0 = rng.range(14, 22);
      const phase = rng.next() * 6;
      const obj = P.makeObject((bb) => P.balloon(bb, rng), false);
      let lift = 0;
      addTap(
        ctx,
        obj,
        { x: s.x, z: s.z, y: y0 },
        'balloon',
        {
          radius: 4,
          motion: 'none',
          duration: 2,
          onTap: () => (lift = Math.min(lift + 4, 12)),
          animate: (tp, dt, t) => {
            lift = Math.max(0, lift - dt * 0.6);
            tp.obj.position.y = y0 + Math.sin(t * 0.4 + phase) * 1.2 + lift;
            tp.obj.rotation.y += dt * 0.1;
          },
        },
        undefined,
        true,
      );
    }
  }
  yield;
  const fs = rng.range(20, piece.path.length - 40);
  yield;
  const side = rng.sign();
  yield;
  for (let k = 0; k < 4; k++) {
    const sp = spotAt(piece, fs + k * 6, side * 7.5);
    put(ctx, { x: sp.x, z: sp.z, ry: -piece.path.headingAt(fs + k * 6) }, (bb) => P.fence(bb, 6));
  }
}

function riverDucks(ctx: DecorCtx, x: number, z: number, heading: number): void {
  const { rng } = ctx;
  for (let k = 0; k < 2; k++) {
    const obj = P.makeObject((bb) => P.duck(bb));
    const r0 = 6 + k * 5;
    const phase = rng.next() * 6;
    // Out on the river on either side of the bridge, clear of both tracks.
    const lat = outward(k ? r0 : -r0);
    const cx = x - Math.sin(heading) * lat;
    const cz = z + Math.cos(heading) * lat;
    addTap(
      ctx,
      obj,
      { x: cx, z: cz, y: 0.05 },
      'duck',
      {
        radius: 1.2,
        animate: (tp, _dt, t) => {
          const a = t * 0.25 + phase;
          tp.obj.position.x = cx + Math.cos(a) * 1.6;
          tp.obj.position.z = cz + Math.sin(a) * 1.6;
          tp.obj.rotation.y = -a - Math.PI / 2;
          if (tp.t === 0) tp.obj.rotation.z = Math.sin(t * 2 + phase) * 0.06;
        },
      },
      undefined,
      true,
    );
  }
}

function* mountains(ctx: DecorCtx): Steps {
  const { rng, piece } = ctx;
  // The realistic look has its own forests, rock and peaks (see real/).
  const real = isReal(piece.spec.world);
  yield* scatter(ctx, real ? 0 : 28, 6.5, 45, 2, (s) =>
    put(ctx, { x: s.x, z: s.z, s: rng.range(0.8, 1.5) }, (bb) =>
      P.firTree(bb, rng, rng.pick([0x2f7a3e, 0x2a6b3a, 0x357f45]), true),
    ),
  );
  yield;
  yield* scatter(ctx, real ? 0 : 4, 55, 95, 12, (s) =>
    put(ctx, { x: s.x, z: s.z }, (bb) => P.mountain(bb, rng, 0x8a9aa8, 0xf7fafc), 'big'),
  );
  yield;
  yield* scatter(ctx, real ? 0 : 8, 6, 30, 1.5, (s) =>
    put(ctx, { x: s.x, z: s.z }, (bb) => P.rock(bb, rng, 0x9aa3ad)),
  );
  yield;
  const sm = findSpot(ctx, 7, 12, 2, undefined, [10, Math.min(60, piece.path.length * 0.3)]);
  yield;
  if (sm)
    addTap(
      ctx,
      P.makeObject((bb) => P.snowman(bb)),
      sm,
      'snowman',
      { radius: 1.6 },
      sm.face,
    );
  if (rng.chance(0.7)) {
    const ch = findSpot(ctx, 14, 30, 5);
    if (ch)
      addTap(
        ctx,
        P.makeObject((bb) => P.chalet(bb)),
        ch,
        'chalet',
        { radius: 3 },
        ch.face,
      );
  }
  yield;
  yield* scatter(ctx, 2, 10, 28, 2, (s) =>
    addTap(
      ctx,
      P.makeObject((bb) => P.deer(bb)),
      s,
      'deer',
      { radius: 1.5 },
      rng.next() * 6,
    ),
  );
}

function* sea(ctx: DecorCtx): Steps {
  const { rng, piece, side } = ctx;
  const L = piece.path.length;
  // On the cliff (the sea's big moment) the water comes to the foot of the rock, no beach.
  const cliff = piece.scenic?.id === 'cliff';
  yield;
  waterSide(ctx, cliff ? CLIFF_SEA : 15, cliff ? null : { color: 0xf0dcaa, width: 2, y: 0.04 });
  yield;
  for (let i = 0; i < 14; i++) {
    const s = findSpot(ctx, 6, 30, 2.4, -side as 1 | -1);
    if (s) put(ctx, { x: s.x, z: s.z, ry: rng.next() * 6, s: rng.range(0.9, 1.25) }, (bb) => P.palm(bb, rng));
  }
  yield;
  for (let i = 0; i < (cliff ? 0 : 4); i++) {
    const s = findSpot(ctx, 6, 12, 1.5, side);
    if (s) put(ctx, { x: s.x, z: s.z, ry: rng.next() * 6 }, (bb) => P.beachUmbrella(bb, rng));
  }
  yield;
  for (let i = 0; i < (cliff ? 0 : 2); i++) {
    const s = findSpot(ctx, 7, 12, 1, side);
    if (s)
      addTap(
        ctx,
        P.makeObject((bb) => P.crab(bb)),
        s,
        'crab',
        { radius: 1 },
        rng.next() * 6,
      );
  }
  yield;
  for (let k = 0; k < 3; k++) {
    const s = spotAt(piece, L * (0.2 + k * 0.3), side * (26 + k * 9));
    const phase = rng.next() * 6;
    const hulls = [0xf7f9fb, 0x2e86de, 0xffd23f];
    addTap(
      ctx,
      P.makeObject((bb) => P.boat(bb, hulls[k]!, 0xe0322b)),
      { ...s, y: 0.08 },
      'boat',
      {
        radius: 2.5,
        animate: (tp, _dt, t) => {
          tp.obj.position.y = 0.08 + Math.sin(t * 1.4 + phase) * 0.08;
          if (tp.t === 0) tp.obj.rotation.z = Math.sin(t * 1.1 + phase) * 0.06;
        },
      },
      rng.next() * 6,
      true,
    );
  }
  yield;
  birdsCircling(ctx, 2, 12, 'seagull');
  yield;
  const lhSpot = spotAt(piece, L * 0.78, side * 16.5);
  yield;
  if (!cliff && ctx.clear(lhSpot.x, lhSpot.z, 4)) {
    const lh = P.makeObject((bb, gl) => P.lighthouseBody(bb, gl));
    const beam = new Mesh(lighthouseBeamGeo(), lighthouseBeamMat(ctx));
    beam.position.y = 11;
    lh.add(beam);
    addTap(
      ctx,
      lh,
      lhSpot,
      'lighthouse',
      {
        radius: 3,
        duration: 3,
        animate: (tp, dt) => {
          const fast = tp.t > 0 ? 5 : 1;
          beam.rotation.y += dt * 1.2 * fast;
          (beam.material as MeshBasicMaterial).opacity = tp.t > 0 ? 0.6 : 0.22;
        },
      },
      undefined,
      true,
    );
    ctx.block(lhSpot.x, lhSpot.z, 3, 'big');
  }
}

function* city(ctx: DecorCtx): Steps {
  const { rng, glow, piece } = ctx;
  yield;
  // The avenue along the line, its side streets and the cars on them (see avenue.ts).
  const avenue = yield* buildAvenue({
    piece,
    rng,
    b: ctx.b,
    site: ctx.site,
    owner: ctx.owner,
    offTracks: ctx.offTracks,
  });
  ctx.avenue = avenue;
  yield;
  // Street lamps on the line's side of the avenue, facing it.
  const p = new Vector3();
  const n = new Vector3();
  for (const [s0, s1] of avenue.stretches)
    for (let s = s0 + 6; s < s1 - 4; s += 18) {
      const u = (s / piece.path.length) * avenue.path.length;
      avenue.path.pointAt(u, p);
      avenue.path.rightAt(u, n).multiplyScalar(-piece.spec.side);
      const d = AVENUE.half + 1.1;
      const face = -avenue.path.headingAt(u) + (piece.spec.side > 0 ? Math.PI : 0);
      put(ctx, { x: p.x + n.x * d, z: p.z + n.z * d, ry: face }, (bb) => P.streetLamp(bb, glow));
    }
  yield;
  yield* scatter(ctx, 20, 18, 50, 5, (s) => {
    const w = rng.range(5, 9);
    const d = rng.range(5, 9);
    const h = rng.range(8, 26);
    const obj = P.makeObject((bb, gl) => P.building(bb, gl, rng, w, d, h));
    const mat = ownGlow(ctx, obj);
    return addTap(ctx, obj, s, 'house', {
      radius: Math.max(w, h) * 0.5,
      duration: 1.4,
      animate: (tp, _dt, t) => {
        if (mat) mat.color.setScalar(tp.t > 0 ? (Math.floor(t * 8) % 2 ? 1.5 : 0.25) : 1);
      },
    });
  });
  yield;
  const fw = findSpot(ctx, 7, 12, 2);
  yield;
  if (fw) {
    addTap(
      ctx,
      P.makeObject((bb, gl) => P.fireworkLauncher(bb, gl)),
      fw,
      'fireworks',
      {
        radius: 1.5,
        onTap: (tp) => ctx.fx.fireworks(tp.obj.position.clone().setY(1.5)),
      },
    );
  }
}

function* desert(ctx: DecorCtx): Steps {
  const { rng, piece } = ctx;
  const sands = [0xe6c07f, 0xd9b06a, 0xedc98c];
  // The realistic look has its own canyon walls, mesas and rocks (see real/).
  const real = isReal(piece.spec.world);
  yield;
  yield* scatter(ctx, real ? 0 : 10, 14, 70, 8, (s) =>
    put(ctx, { x: s.x, z: s.z }, (bb) => P.dune(bb, rng, rng.pick(sands)), 'big'),
  );
  yield;
  yield* scatter(ctx, real ? 0 : 3, 45, 90, 10, (s) =>
    put(ctx, { x: s.x, z: s.z }, (bb) => P.mesa(bb, rng), 'big'),
  );
  yield;
  yield* scatter(ctx, 7, 6, 30, 1.6, (s) =>
    addTap(
      ctx,
      P.makeObject((bb) => P.cactus(bb, rng)),
      s,
      'cactus',
      { radius: 1.4 },
      rng.next() * 6,
    ),
  );
  yield;
  yield* scatter(ctx, real ? 0 : 8, 6, 35, 1.2, (s) =>
    put(ctx, { x: s.x, z: s.z }, (bb) => P.rock(bb, rng, 0xc0703f)),
  );
  yield;
  // A caravan of camels walking slowly beside the line, to and fro over free ground.
  const cs = findSpot(ctx, 12, 20, 6, undefined, [8, Math.max(9, piece.path.length - 40)]);
  yield;
  const WALK = 22;
  const walkFree = (c: Spot) => {
    for (let k = 0; k <= WALK + 10; k += 3) {
      const p = spotAt(piece, c.s + k, c.lateral);
      if (!ctx.clear(p.x, p.z, 2)) return false;
    }
    return true;
  };
  if (cs && walkFree(cs)) {
    for (let k = 0; k <= WALK + 10; k += 3) {
      const p = spotAt(piece, cs.s + k, cs.lateral);
      ctx.block(p.x, p.z, 2, 'room');
    }
    const n = rng.int(2, 3);
    for (let i = 0; i < n; i++) {
      const lateral = cs.lateral;
      const phase = i * 0.7;
      const base = cs.s + i * 4.5;
      let yaw = -piece.path.headingAt(base);
      const at = spotAt(piece, base, lateral);
      addTap(
        ctx,
        P.makeObject((bb) => P.camel(bb)),
        at,
        'camel',
        {
          radius: 2,
          animate: (tp, dt, t) => {
            // Slowly along the stretch and back (it stops and turns round at each end).
            const w = t * 0.05;
            const s = base + WALK * 0.5 * (1 - Math.cos(w));
            const going = Math.sin(w) >= 0 ? 0 : Math.PI;
            const p = spotAt(piece, s, lateral);
            tp.obj.position.x = p.x;
            tp.obj.position.z = p.z;
            tp.obj.position.y = Math.abs(Math.sin(t * 2.2 + phase)) * 0.08 + liftAt(ctx, p.x, p.z);
            const want = -piece.path.headingAt(s) + going;
            yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 1.5);
            tp.obj.rotation.y = yaw;
          },
        },
        undefined,
        true,
      );
    }
  }
  yield;
  if (rng.chance(0.75)) {
    const s = findSpot(ctx, 40, 70, 16);
    if (s)
      addTap(
        ctx,
        P.makeObject((bb) => P.pyramid(bb, rng.range(12, 18))),
        s,
        'pyramid',
        { radius: 10, duration: 1.6 },
        0,
      );
  }
  yield;
  if (rng.chance(0.5)) {
    // An oasis: a pool with palms round it, measured as one thing.
    const s = findSpot(ctx, 18, 30, 7);
    if (s)
      put(
        ctx,
        { x: s.x, z: s.z },
        (bb) => {
          bb.cyl(4.5, 4.5, 0.04, 0x3aa6c9, { y: 0.06, sz: 0.7 }, 12);
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + rng.next();
            P.placed(bb, { x: Math.cos(a) * 5.5, z: Math.sin(a) * 4, ry: rng.next() * 6 }, (pb) =>
              P.palm(pb, rng),
            );
          }
        },
        'big',
      );
  }
}

function* jungle(ctx: DecorCtx): Steps {
  const { rng } = ctx;
  yield* scatter(ctx, 30, 7, 48, 2.5, (s) =>
    put(ctx, { x: s.x, z: s.z, s: rng.range(0.8, 1.3) }, (bb) => P.jungleTree(bb, rng)),
  );
  yield;
  yield* scatter(ctx, 18, 5, 26, 1, (s) =>
    put(ctx, { x: s.x, z: s.z, s: rng.range(0.8, 1.5) }, (bb) => P.fern(bb, rng)),
  );
  yield;
  yield* scatter(ctx, 8, 5, 22, 1, (s) => put(ctx, { x: s.x, z: s.z }, (bb) => P.bush(bb, rng, 0x2f7a35)));
  yield;
  yield* scatter(ctx, 3, 7, 20, 1.5, (s) =>
    addTap(
      ctx,
      P.makeObject((bb) => P.monkey(bb)),
      s,
      'monkey',
      { radius: 1.2 },
      s.face,
    ),
  );
  yield;
  // Above the wires (they hang up to about 7 m high).
  birdsCircling(ctx, 3, 11, 'parrot');
  yield;
  yield* scatter(ctx, 4, 6, 20, 1, (s) => put(ctx, { x: s.x, z: s.z }, (bb) => P.mushroom(bb, rng)));
}

function* harbor(ctx: DecorCtx): Steps {
  const { rng, piece, side } = ctx;
  const L = piece.path.length;
  yield;
  // Over the canal of a lift bridge (the harbour's big moment) the quay leaves an opening.
  const opening = liftOpening(piece);
  waterSide(ctx, 14, { color: 0x9aa1a8, width: 1, y: QUAY_Y, ...(opening ? { gap: opening } : {}) });
  yield;
  // The gantry crane's place on the quay first, then bollards along the rest of its edge.
  const cs = spotAt(piece, L * 0.45, side * 10.5);
  const crane = ctx.clear(cs.x, cs.z, 3.4);
  if (crane) ctx.block(cs.x, cs.z, 3.4, 'big');
  // Quay edge with bollards.
  for (let s = 6; s < L - 4; s += 12) {
    if (opening && s > opening[0] - 2 && s < opening[1] + 2) continue;
    const sp = spotAt(piece, s, side * 13.6);
    put(ctx, { x: sp.x, z: sp.z, y: 0.35 }, (bb) => P.bollard(bb));
  }
  yield;
  const cols = [0xd8342b, 0x2e86de, 0xffd23f, 0x2ea84f, 0xf39c12, 0x8e44ad, 0x16a085];
  yield;
  yield* scatter(ctx, 10, 9, 34, 4.5, (s) => {
    const n = rng.int(1, 3);
    return put(ctx, { x: s.x, z: s.z, ry: -piece.path.headingAt(s.s) }, (bb) => {
      for (let i = 0; i < n; i++) P.container(bb, rng.pick(cols), { y: i * 2.55 });
    });
  });
  yield;
  yield* scatter(ctx, 2, 22, 40, 10, (s) =>
    put(
      ctx,
      { x: s.x, z: s.z, ry: s.face },
      (bb) => P.warehouse(bb, rng.pick([0x8f9aa6, 0xb5442f, 0x5b6a85])),
      'big',
    ),
  );
  yield;
  // Gantry crane at the quay: tap and the spreader runs out over the water.
  yield;
  if (crane) {
    const crane = P.makeObject((bb) => P.gantryCrane(bb));
    const spreader = P.makeObject((bb) => {
      bb.box(2.6, 1, 3, 0x3a3f46, { y: 0 });
      bb.box(0.08, 6, 0.08, 0x2b2f36, { y: 3.5 });
      P.container(bb, rng.pick(cols), { y: -3, ry: Math.PI / 2 });
    });
    spreader.position.set(0, 12, -2);
    crane.add(spreader);
    let target = -2;
    addTap(
      ctx,
      crane,
      cs,
      'crane',
      {
        radius: 8,
        duration: 4,
        onTap: () => (target = target < 5 ? 14 : -2),
        animate: (_tp, dt) => {
          spreader.position.z += (target - spreader.position.z) * Math.min(1, dt * 0.8);
        },
      },
      -piece.path.headingAt(L * 0.45) + (side > 0 ? 0 : Math.PI),
      true,
    );
  }
  yield;
  // Ship moored further out and a tug that potters about.
  const shp = spotAt(piece, L * 0.7, side * 34);
  yield;
  addTap(
    ctx,
    P.makeObject((bb) => P.ship(bb, rng)),
    shp,
    'ship',
    { radius: 14, duration: 2 },
    -piece.path.headingAt(L * 0.7),
    true,
  );
  yield;
  const tg = spotAt(piece, L * 0.25, side * 24);
  yield;
  const phase = rng.next() * 6;
  yield;
  addTap(
    ctx,
    P.makeObject((bb) => P.tug(bb)),
    { ...tg, y: 0.1 },
    'tug',
    {
      radius: 3,
      animate: (tp, _dt, t) => {
        const a = t * 0.12 + phase;
        tp.obj.position.x = tg.x + Math.cos(a) * 8;
        tp.obj.position.z = tg.z + Math.sin(a) * 8;
        tp.obj.rotation.y = -a - Math.PI / 2;
      },
    },
    undefined,
    true,
  );
  yield;
  birdsCircling(ctx, 3, 14, 'seagull');
}

function* rainbow(ctx: DecorCtx): Steps {
  const { rng, piece } = ctx;
  const greens = [0x5f9e45, 0x6aa84f, 0x4f8f3f];
  yield;
  yield* scatter(ctx, 8, 30, 80, 10, (s) =>
    put(ctx, { x: s.x, z: s.z }, (bb) => P.hillMound(bb, rng, rng.pick(greens)), 'big'),
  );
  yield;
  yield* scatter(ctx, 18, 7, 45, 2, (s) =>
    put(ctx, { x: s.x, z: s.z, s: rng.range(0.8, 1.3) }, (bb) =>
      P.broadTree(bb, rng, rng.pick([0x3f8f45, 0x2f7a3e])),
    ),
  );
  yield;
  yield* scatter(ctx, 10, 5, 28, 1.5, (s) => put(ctx, { x: s.x, z: s.z }, (bb) => P.puddle(bb, rng)));
  yield;
  yield* scatter(ctx, 8, 5, 25, 1, (s) => put(ctx, { x: s.x, z: s.z }, (bb) => P.mushroom(bb, rng)));
  yield;
  yield* scatter(ctx, 3, 6, 18, 1, (s) =>
    addTap(
      ctx,
      P.makeObject((bb) => P.frog(bb)),
      s,
      'frog',
      { radius: 1 },
      rng.next() * 6,
    ),
  );
  yield;
  yield* scatter(ctx, 3, 7, 18, 1.5, (s) =>
    addTap(
      ctx,
      P.makeObject((bb) => P.umbrellaPerson(bb, rng)),
      s,
      'umbrella',
      { radius: 1.6, duration: 1.2 },
      s.face,
    ),
  );
  yield;
  // Low clouds you can tap.
  for (let i = 0; i < 2; i++) {
    const s = spotAt(piece, rng.range(20, piece.path.length - 20), rng.sign() * rng.range(14, 30));
    const y = rng.range(13, 18);
    const cloud = P.makeObject((bb) => {
      for (let k = 0; k < 5; k++)
        bb.ico(
          2.2 + (k % 2),
          0xffffff,
          { x: (k - 2) * 2.6, y: Math.sin(k) * 0.6, z: Math.cos(k * 1.7) * 1.2, sy: 0.75 },
          1,
        );
    }, false);
    addTap(
      ctx,
      cloud,
      { x: s.x, z: s.z, y },
      'cloud',
      {
        radius: 5,
        onTap: (tp) => ctx.fx.sparkle(tp.obj.position.clone()),
      },
      undefined,
      true,
    );
  }
}

/** Scenery is built in small slices, so a new piece never holds up a frame (see PieceView.step). */
export type Steps = Generator<void, void, void>;

const DECOR: Record<WorldId, (ctx: DecorCtx) => Steps> = {
  meadow,
  mountains,
  sea,
  city,
  desert,
  jungle,
  harbor,
  rainbow,
  christmas,
};

/** The scenery of the piece's world, one slice per step. */
export function* decorate(ctx: DecorCtx): Steps {
  yield* DECOR[ctx.piece.spec.world](ctx);
}

export { riverDucks };

// ---------- helpers ----------

function waterMesh(positions: number[], world: WorldId): Mesh {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  paintWater(g, WORLDS[world].env.water);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const m = new Mesh(g, MAT.water);
  m.receiveShadow = true;
  return m;
}

let beamGeo: BufferGeometry | null = null;
export function lighthouseBeamGeo(): BufferGeometry {
  if (!beamGeo) {
    beamGeo = new ConeGeometry(2.6, 30, 10, 4, true);
    beamGeo.rotateZ(Math.PI / 2);
    beamGeo.translate(15, 0, 0);
    // Fade towards the far end (additive blending: black is invisible).
    const pos = beamGeo.attributes.position!;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const f = Math.max(0, 1 - pos.getX(i) / 30) ** 1.5;
      col.set([f, f, f * 0.8], i * 3);
    }
    beamGeo.setAttribute('color', new Float32BufferAttribute(col, 3));
    beamGeo.userData.shared = true;
  }
  return beamGeo;
}
function lighthouseBeamMat(ctx: DecorCtx): MeshBasicMaterial {
  const m = lighthouseBeamMaterial();
  ctx.materials.push(m);
  return m;
}

/** The lighthouse's light beam (each lighthouse has its own so it can flash on a tap). */
export function lighthouseBeamMaterial(): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color: 0xfff3b0,
    vertexColors: true,
    transparent: true,
    opacity: 0.22,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });
}
