import type { Group } from 'three';
import {
  AdditiveBlending,
  BufferGeometry,
  ConeGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
} from 'three';
import { inRange, type Piece } from '../core/path';
import type { Rng } from '../core/rng';
import type { WorldId } from '../core/types';
import type { GeoBuilder } from './kit';
import { MAT } from './materials';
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
}

export interface Spot {
  x: number;
  z: number;
  s: number;
  lateral: number;
  /** Rotation that makes a prop face the track. */
  face: number;
}

/** World position `lateral` metres right of the track at local `s`. */
export function spotAt(piece: Piece, s: number, lateral: number): Spot {
  const p = piece.path.pointAt(s);
  const h = piece.path.headingAt(s);
  return {
    x: p.x - Math.sin(h) * lateral,
    z: p.z + Math.cos(h) * lateral,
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

function scatter(
  ctx: DecorCtx,
  n: number,
  minD: number,
  maxD: number,
  clearance: number,
  fn: (s: Spot) => void,
): void {
  for (let i = 0; i < n; i++) {
    const s = findSpot(ctx, minD, maxD, clearance);
    if (s) {
      fn(s);
      ctx.block(s.x, s.z, clearance * 0.6);
    }
  }
}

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

// ---------- worlds ----------

function meadow(ctx: DecorCtx): void {
  const { rng, b, piece } = ctx;
  const greens = [0x3f9a4a, 0x2f8a3e, 0x55b25c, 0x4a9e3f];
  scatter(ctx, 3, 9, 30, 2.5, (s) => {
    addTap(
      ctx,
      P.makeObject((bb) => P.cow(bb)),
      s,
      'cow',
      { radius: 1.6 },
      rng.next() * 6,
    );
  });
  scatter(ctx, 26, 7, 48, 2, (s) =>
    P.placed(b, { x: s.x, z: s.z, s: rng.range(0.8, 1.4) }, (bb) => P.broadTree(bb, rng, rng.pick(greens))),
  );
  scatter(ctx, 10, 5, 25, 1.2, (s) => P.placed(b, { x: s.x, z: s.z }, (bb) => P.flowers(bb, rng)));
  scatter(ctx, 6, 6, 30, 1, (s) => P.placed(b, { x: s.x, z: s.z }, (bb) => P.bush(bb, rng, 0x4f9a3f)));
  if (rng.chance(0.6)) {
    const s = findSpot(ctx, 22, 40, 6);
    if (s) {
      P.placed(b, { x: s.x, z: s.z, ry: s.face }, (bb) => P.farmhouse(bb, 0xf2e6d0, 0xb5442f));
      ctx.block(s.x, s.z, 6);
    }
  }
  // A fence along part of the line.
  const fs = rng.range(20, piece.path.length - 40);
  const side = rng.sign();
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
    const cx = x - Math.sin(heading) * (k ? r0 : -r0);
    const cz = z + Math.cos(heading) * (k ? r0 : -r0);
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

function mountains(ctx: DecorCtx): void {
  const { rng, b, piece } = ctx;
  scatter(ctx, 30, 6.5, 45, 2, (s) =>
    P.placed(b, { x: s.x, z: s.z, s: rng.range(0.8, 1.5) }, (bb) =>
      P.firTree(bb, rng, rng.pick([0x2f7a3e, 0x2a6b3a, 0x357f45]), true),
    ),
  );
  scatter(ctx, 4, 55, 95, 12, (s) =>
    P.placed(b, { x: s.x, z: s.z }, (bb) => P.mountain(bb, rng, 0x8a9aa8, 0xf7fafc)),
  );
  scatter(ctx, 8, 6, 30, 1.5, (s) => P.placed(b, { x: s.x, z: s.z }, (bb) => P.rock(bb, rng, 0x9aa3ad)));
  const sm = findSpot(ctx, 7, 12, 2, undefined, [10, Math.min(60, piece.path.length * 0.3)]);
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
}

function sea(ctx: DecorCtx): void {
  const { rng, b, piece, side } = ctx;
  const L = piece.path.length;
  // Sea and beach on the world-run side.
  const seaProfile: [number, number][] =
    side > 0
      ? [
          [320, 0.07],
          [15, 0.07],
        ]
      : [
          [-15, 0.07],
          [-320, 0.07],
        ];
  const g = sweep(piece.path, seaProfile, { step: 4, flat: true });
  ctx.group.add(waterMesh(g));
  const beach: [number, number][] =
    side > 0
      ? [
          [17, 0.04],
          [3.2, 0.04],
        ]
      : [
          [-3.2, 0.04],
          [-17, 0.04],
        ];
  b.triangles(sweep(piece.path, beach, { step: 4, flat: true }), 0xf0dcaa);
  for (let i = 0; i < 14; i++) {
    const s = findSpot(ctx, 6, 30, 2.4, -side as 1 | -1);
    if (s)
      P.placed(b, { x: s.x, z: s.z, ry: rng.next() * 6, s: rng.range(0.9, 1.25) }, (bb) => P.palm(bb, rng));
  }
  for (let i = 0; i < 4; i++) {
    const s = findSpot(ctx, 6, 12, 1.5, side);
    if (s) P.placed(b, { x: s.x, z: s.z, ry: rng.next() * 6 }, (bb) => P.beachUmbrella(bb, rng));
  }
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
  const lhSpot = spotAt(piece, L * 0.78, side * 16.5);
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

function city(ctx: DecorCtx): void {
  const { rng, b, glow, piece } = ctx;
  const L = piece.path.length;
  // Avenue parallel to the line.
  const roadSide = rng.sign();
  const road: [number, number][] =
    roadSide > 0
      ? [
          [16, 0.03],
          [9, 0.03],
        ]
      : [
          [-9, 0.03],
          [-16, 0.03],
        ];
  b.triangles(sweep(piece.path, road, { step: 3, flat: true }), 0x23262d);
  for (let s = 4; s < L - 4; s += 9) {
    const sp = spotAt(piece, s, roadSide * 12.5);
    if (ctx.clear(sp.x, sp.z, 3))
      b.box(3, 0.02, 0.25, 0xf2f0dc, { x: sp.x, y: 0.05, z: sp.z, ry: -piece.path.headingAt(s) });
  }
  for (let s = 6; s < L - 4; s += 18) {
    const sp = spotAt(piece, s, roadSide * 8.2);
    if (ctx.clear(sp.x, sp.z, 2.5))
      P.placed(b, { x: sp.x, z: sp.z, ry: sp.face + Math.PI / 2 }, (bb) => P.streetLamp(bb, glow));
  }
  const carCols = [0xd8342b, 0x2e86de, 0xffd23f, 0xf7f9fb, 0x2ea84f];
  for (let k = 0; k < 3; k++) {
    const s = rng.range(15, L - 15);
    const sp = spotAt(piece, s, roadSide * (k % 2 ? 11 : 14));
    if (!ctx.clear(sp.x, sp.z, 2.5)) continue;
    const obj = P.makeObject((bb, gl) => P.car(bb, gl, rng.pick(carCols)));
    const mat = ownGlow(ctx, obj);
    addTap(
      ctx,
      obj,
      sp,
      'car',
      {
        radius: 1.8,
        animate: (tp, _dt, t) => {
          if (mat) mat.color.setScalar(tp.t > 0 ? (Math.floor(t * 10) % 2 ? 1.6 : 0.4) : 1);
        },
      },
      -piece.path.headingAt(s) + (k % 2 ? Math.PI : 0),
    );
  }
  scatter(ctx, 22, 18, 50, 5, (s) => {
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
}

const DECOR: Partial<Record<WorldId, (ctx: DecorCtx) => void>> = { meadow, mountains, sea, city };

export function decorate(ctx: DecorCtx): void {
  DECOR[ctx.piece.spec.world]?.(ctx);
}

export { riverDucks };

// ---------- helpers ----------

function waterMesh(positions: number[]): Mesh {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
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
  const m = new MeshBasicMaterial({
    color: 0xfff3b0,
    vertexColors: true,
    transparent: true,
    opacity: 0.22,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });
  ctx.materials.push(m);
  return m;
}
