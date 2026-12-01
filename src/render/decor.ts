import {
  AdditiveBlending,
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
import type { WorldId } from '../core/types';
import type { Fx } from './fx';
import type { GeoBuilder } from './kit';
import { MAT, paintWater } from './materials';
import { WORLDS } from '../core/worlds';
import * as P from './props';
import { sweep } from './sweep';
import type { TapKind, TapOptions, TapRegistry, Tappable } from './tappables';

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
  /** True when (x, z) keeps `r` metres from every live track and blocker. */
  clear(x: number, z: number, r: number): boolean;
  block(x: number, z: number, r: number): void;
  /** Persistent side of the current world run (where the sea or harbour is). */
  side: 1 | -1;
  fx: Fx;
}

export interface Spot {
  x: number;
  z: number;
  s: number;
  lateral: number;
  /** Rotation that makes a prop face the track. */
  face: number;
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
    if (ctx.clear(spot.x, spot.z, clearance)) return spot;
  }
  return null;
}

/** Up to `n` things on free spots beside the track, a few per step. */
function* scatter(
  ctx: DecorCtx,
  n: number,
  minD: number,
  maxD: number,
  clearance: number,
  fn: (s: Spot) => void,
): Steps {
  for (let i = 0; i < n; i++) {
    const s = findSpot(ctx, minD, maxD, clearance);
    if (s) {
      fn(s);
      ctx.block(s.x, s.z, clearance * 0.6);
    }
    if (i % SCATTER_SLICE === SCATTER_SLICE - 1) yield;
  }
}

/** Things placed by `scatter` in one step. */
const SCATTER_SLICE = 2;

function addTap(
  ctx: DecorCtx,
  obj: Object3D,
  at: Spot | P.At,
  kind: TapKind,
  opts: TapOptions = {},
  ry?: number,
): Tappable {
  obj.position.set(at.x, 'y' in at && at.y !== undefined ? at.y : 0, at.z);
  obj.rotation.y = ry ?? ('face' in at ? at.face : (at.ry ?? 0));
  ctx.group.add(obj);
  const tp = ctx.taps.add(obj, kind, opts);
  ctx.owned.push(tp);
  ctx.block(at.x, at.z, (opts.radius ?? 1.5) + 1);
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
  shore: { color: number; width: number; y: number } | null,
): void {
  const { piece, side, b } = ctx;
  const strip = (a: number, c: number, y: number): [number, number][] =>
    side > 0
      ? [
          [outward(c), y],
          [outward(a), y],
        ]
      : [
          [outward(-a), y],
          [outward(-c), y],
        ];
  ctx.group.add(
    waterMesh(sweep(piece.path, strip(near, 320, 0.07), { step: 4, flat: true }), piece.spec.world),
  );
  if (shore)
    b.triangles(
      sweep(piece.path, strip(3.2, near + shore.width, shore.y), { step: 4, flat: true }),
      shore.color,
    );
}

function birdsCircling(ctx: DecorCtx, n: number, height: number, kind: 'seagull' | 'parrot'): void {
  const { rng, piece } = ctx;
  for (let i = 0; i < n; i++) {
    const s = spotAt(piece, rng.range(20, piece.path.length - 20), rng.sign() * rng.range(10, 26));
    const r = rng.range(5, 9);
    const phase = rng.next() * 6;
    const speed = rng.range(0.35, 0.6);
    const y0 = height + rng.range(-2, 3);
    const obj = P.makeObject((bb) => (kind === 'seagull' ? P.seagull(bb) : P.parrot(bb)), false);
    obj.scale.setScalar(kind === 'seagull' ? 1.6 : 1.3);
    addTap(ctx, obj, { x: s.x, z: s.z, y: y0 }, kind, {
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
    });
  }
}

// ---------- worlds ----------

function* meadow(ctx: DecorCtx): Steps {
  const { rng, b, piece } = ctx;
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
    P.placed(b, { x: s.x, z: s.z, s: rng.range(0.8, 1.4) }, (bb) => P.broadTree(bb, rng, rng.pick(greens))),
  );
  yield;
  yield* scatter(ctx, 10, 5, 25, 1.2, (s) => P.placed(b, { x: s.x, z: s.z }, (bb) => P.flowers(bb, rng)));
  yield;
  yield* scatter(ctx, 6, 6, 30, 1, (s) => P.placed(b, { x: s.x, z: s.z }, (bb) => P.bush(bb, rng, 0x4f9a3f)));
  yield;
  if (rng.chance(0.55)) {
    const s = findSpot(ctx, 22, 40, 6);
    if (s) {
      P.placed(b, { x: s.x, z: s.z, ry: s.face }, (bb) => P.farmhouse(bb, 0xf2e6d0, 0xb5442f));
      ctx.block(s.x, s.z, 6);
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
      addTap(ctx, obj, { x: s.x, z: s.z, y: y0 }, 'balloon', {
        radius: 4,
        motion: 'none',
        duration: 2,
        onTap: () => (lift = Math.min(lift + 4, 12)),
        animate: (tp, dt, t) => {
          lift = Math.max(0, lift - dt * 0.6);
          tp.obj.position.y = y0 + Math.sin(t * 0.4 + phase) * 1.2 + lift;
          tp.obj.rotation.y += dt * 0.1;
        },
      });
    }
  }
  yield;
  const fs = rng.range(20, piece.path.length - 40);
  yield;
  const side = rng.sign();
  yield;
  for (let k = 0; k < 4; k++) {
    const sp = spotAt(piece, fs + k * 6, side * 7.5);
    if (!ctx.clear(sp.x, sp.z, 3)) continue;
    P.placed(b, { x: sp.x, z: sp.z, ry: -piece.path.headingAt(fs + k * 6) }, (bb) => P.fence(bb, 6));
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
    addTap(ctx, obj, { x: cx, z: cz, y: 0.05 }, 'duck', {
      radius: 1.2,
      animate: (tp, _dt, t) => {
        const a = t * 0.25 + phase;
        tp.obj.position.x = cx + Math.cos(a) * 1.6;
        tp.obj.position.z = cz + Math.sin(a) * 1.6;
        tp.obj.rotation.y = -a - Math.PI / 2;
        if (tp.t === 0) tp.obj.rotation.z = Math.sin(t * 2 + phase) * 0.06;
      },
    });
  }
}

function* mountains(ctx: DecorCtx): Steps {
  const { rng, b, piece } = ctx;
  yield* scatter(ctx, 28, 6.5, 45, 2, (s) =>
    P.placed(b, { x: s.x, z: s.z, s: rng.range(0.8, 1.5) }, (bb) =>
      P.firTree(bb, rng, rng.pick([0x2f7a3e, 0x2a6b3a, 0x357f45]), true),
    ),
  );
  yield;
  yield* scatter(ctx, 4, 55, 95, 12, (s) =>
    P.placed(b, { x: s.x, z: s.z }, (bb) => P.mountain(bb, rng, 0x8a9aa8, 0xf7fafc)),
  );
  yield;
  yield* scatter(ctx, 8, 6, 30, 1.5, (s) =>
    P.placed(b, { x: s.x, z: s.z }, (bb) => P.rock(bb, rng, 0x9aa3ad)),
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
  const { rng, b, piece, side } = ctx;
  const L = piece.path.length;
  yield;
  waterSide(ctx, 15, { color: 0xf0dcaa, width: 2, y: 0.04 });
  yield;
  for (let i = 0; i < 14; i++) {
    const s = findSpot(ctx, 6, 30, 2.4, -side as 1 | -1);
    if (s)
      P.placed(b, { x: s.x, z: s.z, ry: rng.next() * 6, s: rng.range(0.9, 1.25) }, (bb) => P.palm(bb, rng));
  }
  yield;
  for (let i = 0; i < 4; i++) {
    const s = findSpot(ctx, 6, 12, 1.5, side);
    if (s) P.placed(b, { x: s.x, z: s.z, ry: rng.next() * 6 }, (bb) => P.beachUmbrella(bb, rng));
  }
  yield;
  for (let i = 0; i < 2; i++) {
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
    );
  }
  yield;
  birdsCircling(ctx, 2, 12, 'seagull');
  yield;
  const lhSpot = spotAt(piece, L * 0.78, side * 16.5);
  yield;
  if (ctx.clear(lhSpot.x, lhSpot.z, 4)) {
    const lh = P.makeObject((bb, gl) => P.lighthouseBody(bb, gl));
    const beam = new Mesh(lighthouseBeamGeo(), lighthouseBeamMat(ctx));
    beam.position.y = 11;
    lh.add(beam);
    addTap(ctx, lh, lhSpot, 'lighthouse', {
      radius: 3,
      duration: 3,
      animate: (tp, dt) => {
        const fast = tp.t > 0 ? 5 : 1;
        beam.rotation.y += dt * 1.2 * fast;
        (beam.material as MeshBasicMaterial).opacity = tp.t > 0 ? 0.6 : 0.22;
      },
    });
  }
}

function* city(ctx: DecorCtx): Steps {
  const { rng, b, glow, piece } = ctx;
  const L = piece.path.length;
  yield;
  const roadSide = rng.sign();
  yield;
  const road: [number, number][] =
    roadSide > 0
      ? [
          [outward(16), 0.03],
          [outward(9), 0.03],
        ]
      : [
          [outward(-9), 0.03],
          [outward(-16), 0.03],
        ];
  b.triangles(sweep(piece.path, road, { step: 3, flat: true }), 0x23262d);
  yield;
  for (let s = 4; s < L - 4; s += 9) {
    const sp = spotAt(piece, s, roadSide * 12.5);
    if (ctx.clear(sp.x, sp.z, 3))
      b.box(3, 0.02, 0.25, 0xf2f0dc, { x: sp.x, y: 0.05, z: sp.z, ry: -piece.path.headingAt(s) });
  }
  yield;
  for (let s = 6; s < L - 4; s += 18) {
    const sp = spotAt(piece, s, roadSide * 8.2);
    if (ctx.clear(sp.x, sp.z, 2.5))
      P.placed(b, { x: sp.x, z: sp.z, ry: sp.face + Math.PI / 2 }, (bb) => P.streetLamp(bb, glow));
  }
  yield;
  const carCols = [0xd8342b, 0x2e86de, 0xffd23f, 0xf7f9fb, 0x2ea84f];
  yield;
  for (let k = 0; k < 3; k++) {
    const s0 = rng.range(15, L - 15);
    const lane = k % 2 ? 11 : 14;
    const sp = spotAt(piece, s0, roadSide * lane);
    if (!ctx.clear(sp.x, sp.z, 2.5)) continue;
    const obj = P.makeObject((bb, gl) => P.car(bb, gl, rng.pick(carCols)));
    const mat = ownGlow(ctx, obj);
    const dir = k % 2 ? -1 : 1;
    let s = s0;
    addTap(
      ctx,
      obj,
      sp,
      'car',
      {
        radius: 1.8,
        animate: (tp, dt, t) => {
          if (mat) mat.color.setScalar(tp.t > 0 ? (Math.floor(t * 10) % 2 ? 1.6 : 0.4) : 1);
          // Drive slowly along the avenue, wrapping within the piece.
          s += dir * dt * 4;
          if (s > L - 8) s = 8;
          if (s < 8) s = L - 8;
          const p = spotAt(piece, s, roadSide * lane);
          tp.obj.position.x = p.x;
          tp.obj.position.z = p.z;
          tp.obj.rotation.y = -piece.path.headingAt(s) + (dir < 0 ? Math.PI : 0);
        },
      },
      -piece.path.headingAt(s0) + (dir < 0 ? Math.PI : 0),
    );
  }
  yield;
  yield* scatter(ctx, 20, 18, 50, 5, (s) => {
    const w = rng.range(5, 9);
    const d = rng.range(5, 9);
    const h = rng.range(8, 26);
    const obj = P.makeObject((bb, gl) => P.building(bb, gl, rng, w, d, h));
    const mat = ownGlow(ctx, obj);
    addTap(ctx, obj, s, 'house', {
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
  const { rng, b, piece } = ctx;
  const sands = [0xe6c07f, 0xd9b06a, 0xedc98c];
  yield;
  yield* scatter(ctx, 10, 14, 70, 8, (s) =>
    P.placed(b, { x: s.x, z: s.z }, (bb) => P.dune(bb, rng, rng.pick(sands))),
  );
  yield;
  yield* scatter(ctx, 3, 45, 90, 10, (s) => P.placed(b, { x: s.x, z: s.z }, (bb) => P.mesa(bb, rng)));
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
  yield* scatter(ctx, 8, 6, 35, 1.2, (s) =>
    P.placed(b, { x: s.x, z: s.z }, (bb) => P.rock(bb, rng, 0xc0703f)),
  );
  yield;
  // A caravan of camels walking slowly beside the line.
  const cs = findSpot(ctx, 12, 20, 6);
  yield;
  if (cs) {
    const n = rng.int(2, 3);
    for (let i = 0; i < n; i++) {
      let s = cs.s + i * 4.5;
      const lateral = cs.lateral;
      const phase = i * 0.7;
      const at = spotAt(piece, s, lateral);
      addTap(
        ctx,
        P.makeObject((bb) => P.camel(bb)),
        at,
        'camel',
        {
          radius: 2,
          animate: (tp, dt, t) => {
            s += dt * 0.8;
            if (s > piece.path.length - 5) s = 5;
            const p = spotAt(piece, s, lateral);
            tp.obj.position.x = p.x;
            tp.obj.position.z = p.z;
            tp.obj.position.y = Math.abs(Math.sin(t * 2.2 + phase)) * 0.08;
            tp.obj.rotation.y = -piece.path.headingAt(s);
          },
        },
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
    const s = findSpot(ctx, 18, 30, 7);
    if (s) {
      b.cyl(4.5, 4.5, 0.04, 0x3aa6c9, { x: s.x, y: 0.06, z: s.z, sz: 0.7 }, 12);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + rng.next();
        P.placed(b, { x: s.x + Math.cos(a) * 5.5, z: s.z + Math.sin(a) * 4, ry: rng.next() * 6 }, (bb) =>
          P.palm(bb, rng),
        );
      }
      ctx.block(s.x, s.z, 8);
    }
  }
}

function* jungle(ctx: DecorCtx): Steps {
  const { rng, b } = ctx;
  yield* scatter(ctx, 30, 7, 48, 2.5, (s) =>
    P.placed(b, { x: s.x, z: s.z, s: rng.range(0.8, 1.3) }, (bb) => P.jungleTree(bb, rng)),
  );
  yield;
  yield* scatter(ctx, 18, 5, 26, 1, (s) =>
    P.placed(b, { x: s.x, z: s.z, s: rng.range(0.8, 1.5) }, (bb) => P.fern(bb, rng)),
  );
  yield;
  yield* scatter(ctx, 8, 5, 22, 1, (s) => P.placed(b, { x: s.x, z: s.z }, (bb) => P.bush(bb, rng, 0x2f7a35)));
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
  birdsCircling(ctx, 3, 9, 'parrot');
  yield;
  yield* scatter(ctx, 4, 6, 20, 1, (s) => P.placed(b, { x: s.x, z: s.z }, (bb) => P.mushroom(bb, rng)));
}

function* harbor(ctx: DecorCtx): Steps {
  const { rng, b, piece, side } = ctx;
  const L = piece.path.length;
  yield;
  waterSide(ctx, 14, { color: 0x9aa1a8, width: 1, y: QUAY_Y });
  yield;
  // Quay edge with bollards.
  for (let s = 6; s < L - 4; s += 12) {
    const sp = spotAt(piece, s, side * 13.6);
    if (ctx.clear(sp.x, sp.z, 0.5)) P.placed(b, { x: sp.x, z: sp.z, y: 0.35 }, (bb) => P.bollard(bb));
  }
  yield;
  const cols = [0xd8342b, 0x2e86de, 0xffd23f, 0x2ea84f, 0xf39c12, 0x8e44ad, 0x16a085];
  yield;
  yield* scatter(ctx, 10, 9, 34, 4.5, (s) => {
    const n = rng.int(1, 3);
    P.placed(b, { x: s.x, z: s.z, ry: -piece.path.headingAt(s.s) }, (bb) => {
      for (let i = 0; i < n; i++) P.container(bb, rng.pick(cols), { y: i * 2.55 });
    });
  });
  yield;
  yield* scatter(ctx, 2, 22, 40, 10, (s) =>
    P.placed(b, { x: s.x, z: s.z, ry: s.face }, (bb) =>
      P.warehouse(bb, rng.pick([0x8f9aa6, 0xb5442f, 0x5b6a85])),
    ),
  );
  yield;
  // Gantry crane at the quay: tap and the spreader runs out over the water.
  const cs = spotAt(piece, L * 0.45, side * 10.5);
  yield;
  if (ctx.clear(cs.x, cs.z, 3)) {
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
  );
  yield;
  birdsCircling(ctx, 3, 14, 'seagull');
}

function* rainbow(ctx: DecorCtx): Steps {
  const { rng, b, piece } = ctx;
  const greens = [0x5f9e45, 0x6aa84f, 0x4f8f3f];
  yield;
  yield* scatter(ctx, 8, 30, 80, 10, (s) =>
    P.placed(b, { x: s.x, z: s.z }, (bb) => P.hillMound(bb, rng, rng.pick(greens))),
  );
  yield;
  yield* scatter(ctx, 18, 7, 45, 2, (s) =>
    P.placed(b, { x: s.x, z: s.z, s: rng.range(0.8, 1.3) }, (bb) =>
      P.broadTree(bb, rng, rng.pick([0x3f8f45, 0x2f7a3e])),
    ),
  );
  yield;
  yield* scatter(ctx, 10, 5, 28, 1.5, (s) => P.placed(b, { x: s.x, z: s.z }, (bb) => P.puddle(bb, rng)));
  yield;
  yield* scatter(ctx, 8, 5, 25, 1, (s) => P.placed(b, { x: s.x, z: s.z }, (bb) => P.mushroom(bb, rng)));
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
    addTap(ctx, cloud, { x: s.x, z: s.z, y }, 'cloud', {
      radius: 5,
      onTap: (tp) => ctx.fx.sparkle(tp.obj.position.clone()),
    });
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
function lighthouseBeamGeo(): BufferGeometry {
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
