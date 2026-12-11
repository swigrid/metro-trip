/*
 * The favourite world grows (core/lure.ts): the more the child rides in its
 * favourite world, the more turns up there, one thing more at each stage:
 * sledging children, a snow blower and northern lights in the mountains;
 * kites, balloons and rabbits on the meadow; surfers, a regatta and a whale
 * at the sea, and so on in every world. Built after the world's own scenery,
 * on free ground (or water) of the piece's own world, and moving on their
 * own. Things on the ground can be tapped like all the other scenery.
 */
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Object3D,
} from 'three';
import type { GrowThing } from '../core/lure';
import type { Rng } from '../core/rng';
import { addTap, birdsCircling, findSpot, put, spotAt, type DecorCtx, type Spot, type Steps } from './decor';
import { GeoBuilder } from './kit';
import { MAT } from './materials';
import * as P from './props';
import { build as seekModel } from './seekThings';
import * as X from './xmasProps';

const COATS = [0xd8342b, 0x2e86de, 0xffd23f, 0x2ea84f, 0xe84393, 0xff8a1f];
const SKINS = [0xf1c6a5, 0xd9a47c, 0xa8724f, 0x7a4e32];

/** Turn the shortest way from `from` to `to` (radians), at most `k` of the way. */
const turn = (from: number, to: number, k: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + d * Math.min(1, k);
};

/** Is the whole disc at (x, z) water (its middle and four points round its edge)? */
function inWater(ctx: DecorCtx, x: number, z: number, r: number): boolean {
  const pts: [number, number][] = [
    [0, 0],
    [r, 0],
    [-r, 0],
    [0, r],
    [0, -r],
  ];
  return pts.every(([dx, dz]) => ctx.site.wet(x + dx, z + dz)) && ctx.offTracks(x, z, r + 4);
}

/**
 * A loop of `a` metres along the line and `b` across it round (cx, cz), for
 * things that walk, swim or sail round and round. `at(t)` is a point on it
 * (t in turns) and the way to face there (a model facing +x).
 */
function loop(cx: number, cz: number, heading: number, a: number, b: number) {
  const ux = Math.cos(heading);
  const uz = Math.sin(heading);
  return (t: number) => {
    const th = t * Math.PI * 2;
    const x = cx + ux * a * Math.cos(th) - uz * b * Math.sin(th);
    const z = cz + uz * a * Math.cos(th) + ux * b * Math.sin(th);
    const dx = -ux * a * Math.sin(th) - uz * b * Math.cos(th);
    const dz = -uz * a * Math.sin(th) + ux * b * Math.cos(th);
    return { x, z, ry: Math.atan2(-dz, dx) };
  };
}

/** A loop round a spot beside the line: room for all of it on land (or on water), else null. */
function findLoop(
  ctx: DecorCtx,
  minD: number,
  maxD: number,
  a: number,
  b: number,
  room: number,
  wet = false,
): ReturnType<typeof loop> | null {
  const { piece, rng } = ctx;
  for (let attempt = 0; attempt < 10; attempt++) {
    const s = rng.range(a + 4, Math.max(a + 5, piece.path.length - a - 4));
    const side = wet ? ctx.side : rng.sign();
    const sp = spotAt(piece, s, side * rng.range(minD, maxD));
    const path = loop(sp.x, sp.z, piece.path.headingAt(s), a, b);
    let ok = true;
    for (let k = 0; k < 16 && ok; k++) {
      const p = path(k / 16);
      ok = wet ? inWater(ctx, p.x, p.z, room) : ctx.clear(p.x, p.z, room);
    }
    if (!ok) continue;
    if (!wet) for (let k = 0; k < 16; k++) ctx.block(path(k / 16).x, path(k / 16).z, room, 'prop');
    return path;
  }
  return null;
}

// ---------- the mountains ----------

/** A child sitting on a red sledge, facing +x (downhill). */
function sledgeChild(rng: Rng): Group {
  const coat = rng.pick(COATS);
  const hat = rng.pick(COATS.filter((c) => c !== coat));
  return P.makeObject((b) => {
    b.box(1.3, 0.1, 0.62, 0xd8342b, { y: 0.32 });
    for (const z of [-0.26, 0.26]) {
      b.box(1.5, 0.07, 0.07, 0x8a929c, { y: 0.1, z });
      b.box(0.32, 0.07, 0.07, 0x8a929c, { x: 0.86, y: 0.2, z, rz: 0.75 });
      for (const x of [-0.4, 0.4]) b.box(0.06, 0.22, 0.06, 0x8a929c, { x, y: 0.2, z });
    }
    b.box(0.55, 0.18, 0.4, 0x2d3a4f, { x: 0.3, y: 0.48 });
    b.box(0.36, 0.55, 0.46, coat, { x: -0.15, y: 0.72 });
    for (const z of [-0.26, 0.26]) b.box(0.42, 0.12, 0.12, coat, { x: 0.12, y: 0.82, z });
    b.sphere(0.2, rng.pick(SKINS), { x: -0.12, y: 1.15 }, 8, 6);
    b.sphere(0.21, hat, { x: -0.14, y: 1.24, sy: 0.75 }, 8, 6);
    b.sphere(0.08, 0xffffff, { x: -0.14, y: 1.42 }, 5, 4);
  });
}

/** A snowy hill and two children sledging down it, then walking back up. */
function* sledges(ctx: DecorCtx): Steps {
  const { rng, piece } = ctx;
  const R = 8;
  const H = 4.4;
  const s = findSpot(ctx, 17, 30, R + 2);
  if (!s) return;
  // Down towards the line, so the child sees them come.
  const p = piece.path.pointAt(s.s);
  const toLine = Math.atan2(p.z - s.z, p.x - s.x);
  // A hill a shade bluer than the snow round it, with a few firs on its far side.
  const hill = (bb: GeoBuilder) => {
    bb.sphere(R, 0xdde8f3, { sy: H / R }, 16, 8);
    for (const a of [toLine + Math.PI - 0.7, toLine + Math.PI, toLine + Math.PI + 0.7])
      P.placed(bb, { x: Math.cos(a) * R * 0.75, z: Math.sin(a) * R * 0.75, y: 1.2, s: 0.8 }, (b2) =>
        P.firTree(b2, rng, 0x2f7a3e, true),
      );
  };
  if (!put(ctx, { x: s.x, z: s.z }, hill, 'big')) return;
  ctx.grown.push('sledges');
  yield;
  const surface = (d: number) => (d < R ? H * Math.sqrt(Math.max(0, 1 - (d / R) ** 2)) : 0);
  for (let i = 0; i < 3; i++) {
    const dir = toLine + (i - 1) * 0.6;
    const dx = Math.cos(dir);
    const dz = Math.sin(dir);
    const phase = i * 3.1 + rng.next();
    const CYCLE = 9;
    const END = R + 4;
    const child = sledgeChild(rng);
    child.scale.setScalar(1.25);
    addTap(
      ctx,
      child,
      { x: s.x, z: s.z, y: H },
      'sledge',
      {
        radius: 1.4,
        motion: 'none',
        animate: (tp, _dt, t) => {
          const k = ((t + phase) % CYCLE) / CYCLE;
          // Down (faster and faster), a moment at the bottom, back up on foot, a moment on top.
          let d: number;
          let up = false;
          if (k < 0.28) d = END * (k / 0.28) ** 2;
          else if (k < 0.36) d = END;
          else if (k < 0.92) {
            d = END * (1 - (k - 0.36) / 0.56);
            up = true;
          } else d = 0;
          const o = tp.obj;
          const y = surface(d);
          o.position.set(s.x + dx * d, y + (up ? Math.abs(Math.sin(t * 7)) * 0.08 : 0.02), s.z + dz * d);
          o.rotation.y = -dir + (up ? Math.PI : 0);
          const slope = d < R ? Math.atan((H * d) / (R * R * Math.max(0.15, y / H))) : 0;
          o.rotation.z = up ? slope * 0.6 : -slope;
        },
      },
      undefined,
      true,
    );
  }
}

/** A small snow blower clearing snow beside the line, throwing it up in an arc. */
function snowBlower(ctx: DecorCtx): void {
  const { piece } = ctx;
  const LANE = 22;
  let at: Spot | null = null;
  for (let attempt = 0; attempt < 8 && !at; attempt++) {
    const s = findSpot(ctx, 11, 18, 2.5, undefined, [10, Math.max(12, piece.path.length - LANE - 10)]);
    if (!s) continue;
    const h = piece.path.headingAt(s.s);
    let ok = true;
    for (let k = 0; k <= LANE && ok; k += 3)
      ok = ctx.clear(s.x + Math.cos(h) * k, s.z + Math.sin(h) * k, 2.5);
    if (ok) at = s;
  }
  if (!at) return;
  const start = at;
  const h = piece.path.headingAt(start.s);
  for (let k = 0; k <= LANE; k += 3)
    ctx.block(start.x + Math.cos(h) * k, start.z + Math.sin(h) * k, 2.5, 'prop');
  ctx.grown.push('snowBlower');
  const obj = P.makeObject((b) => {
    const O = 0xff8a1f;
    for (const z of [-0.7, 0.7]) b.box(2.3, 0.5, 0.35, 0x2b2f36, { y: 0.25, z });
    b.box(2.1, 0.9, 1.3, O, { y: 0.9 });
    b.box(1.0, 1.0, 1.2, 0x9fd3ff, { x: -0.45, y: 1.85 });
    b.box(1.15, 0.12, 1.35, O, { x: -0.45, y: 2.4 });
    b.cyl(0.45, 0.45, 1.8, 0x3a3f46, { x: 1.35, y: 0.5, rx: Math.PI / 2 }, 10);
    b.box(0.5, 0.9, 1.9, O, { x: 1.5, y: 0.75 });
    b.cyl(0.16, 0.2, 1.5, O, { x: 1.2, y: 1.9, rz: -0.2, rx: 0.5 }, 6);
    b.box(0.3, 0.2, 0.3, 0xffd23f, { x: -0.45, y: 2.55 });
  });
  // The snow it throws: white puffs along an arc out of its chute, away to its left.
  const puffGeo = new SphereGeometry(0.32, 6, 4);
  const puffMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
  ctx.materials.push(puffMat, puffGeo);
  const puffs: Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const m = new Mesh(puffGeo, puffMat);
    puffs.push(m);
    obj.add(m);
  }
  let along = 0;
  let dir = 1;
  addTap(
    ctx,
    obj,
    start,
    'snowBlower',
    {
      radius: 2.4,
      motion: 'none',
      animate: (tp, dt, t) => {
        along += dir * 1.1 * dt;
        if (along > LANE) dir = -1;
        if (along < 0) dir = 1;
        const o = tp.obj;
        o.position.set(start.x + Math.cos(h) * along, 0, start.z + Math.sin(h) * along);
        o.rotation.y = turn(o.rotation.y, -h + (dir < 0 ? Math.PI : 0), dt * 2.5);
        const boost = tp.t > 0 ? 1.6 : 1;
        puffs.forEach((m, i) => {
          const k = (t * 0.9 + i / puffs.length) % 1;
          m.position.set(1.3 + k * 1.2, 2.5 + k * 4 * boost - k * k * 4.2 * boost, 0.6 + k * 5 * boost);
          m.scale.setScalar(0.6 + k * 1.3);
        });
      },
    },
    -h,
    true,
  );
}

/** Northern lights: green and violet curtains waving slowly in the sky far away. */
function aurora(ctx: DecorCtx): void {
  const { rng, piece } = ctx;
  const L = piece.path.length;
  const s = spotAt(piece, L * rng.range(0.55, 0.9), rng.sign() * rng.range(70, 110));
  const COLS = 64;
  const W = 220;
  const pos = new Float32Array(COLS * 2 * 3);
  const col = new Float32Array(COLS * 2 * 4);
  const idx: number[] = [];
  for (let i = 0; i < COLS; i++) {
    const t = i / (COLS - 1);
    // Bottom: bright green; top: violet fading out; both ends fade too.
    const edge = Math.min(1, t * 6, (1 - t) * 6);
    col.set([0.2, 1, 0.5, 0.75 * edge], i * 8);
    col.set([0.7, 0.35, 1, 0.12 * edge], i * 8 + 4);
    if (i < COLS - 1) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new BufferGeometry();
  const posAttr = new BufferAttribute(pos, 3);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('color', new BufferAttribute(col, 4));
  geo.setIndex(idx);
  const mat = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });
  ctx.materials.push(mat);
  const mesh = new Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.position.set(s.x, rng.range(22, 30), s.z);
  // Along the line, so the train rides past the long side of the curtains.
  mesh.rotation.y = -piece.path.headingAt(s.s);
  const wave = (time: number) => {
    for (let i = 0; i < COLS; i++) {
      const x = (i / (COLS - 1) - 0.5) * W;
      const z = Math.sin(x * 0.03 + time * 0.35) * 14 + Math.sin(x * 0.011 - time * 0.2) * 9;
      const top = 42 + Math.sin(x * 0.05 + time * 0.8) * 9 + Math.sin(x * 0.13 - time * 0.5) * 4;
      pos.set([x, 0, z], i * 6);
      pos.set([x + Math.sin(time * 0.3 + i) * 2, top, z + 4], i * 6 + 3);
    }
    posAttr.needsUpdate = true;
  };
  wave(0);
  mesh.onBeforeRender = () => wave(performance.now() / 1000);
  ctx.group.add(mesh);
  ctx.grown.push('aurora');
}

// ---------- the meadow ----------

/** A child flying a kite on a long string. */
function* kites(ctx: DecorCtx): Steps {
  const { rng } = ctx;
  for (let n = 0; n < 2; n++) {
    const s = findSpot(ctx, 12, 26, 1.5);
    if (!s) continue;
    if (!put(ctx, { x: s.x, z: s.z, ry: s.face + Math.PI, s: 0.8 }, (bb) => P.person(bb, rng))) continue;
    ctx.grown.push('kites');
    const colour = rng.pick(COATS);
    const kite = P.makeObject((b) => {
      b.triangles([0, 0, 0, 0, 1.1, 0.7, 0, 1.9, 0, 0, 0, 0, 0, 1.9, 0, 0, 1.1, -0.7], colour);
      b.triangles([0, 0, 0, 0, 1.9, 0, 0, 1.1, 0.7, 0, 0, 0, 0, 1.1, -0.7, 0, 1.9, 0], colour);
      b.box(0.04, 1.9, 0.04, 0x6b4a32, { y: 0.95 });
      for (let k = 1; k <= 4; k++) b.box(0.06, 0.18, 0.3, COATS[k % COATS.length]!, { y: -k * 0.45 });
    }, false);
    const hand = new Vector3(s.x, 1.3, s.z);
    const away = rng.range(0, Math.PI * 2);
    const anchor = new Vector3(s.x + Math.cos(away) * 6, rng.range(12, 15), s.z + Math.sin(away) * 6);
    const lineGeo = new BufferGeometry().setFromPoints([hand, anchor]);
    const lineMat = new LineBasicMaterial({ color: 0xf7f7f7 });
    ctx.materials.push(lineGeo, lineMat);
    const string = new Line(lineGeo, lineMat);
    string.frustumCulled = false;
    ctx.group.add(string);
    const phase = rng.next() * 6;
    const linePos = lineGeo.getAttribute('position') as BufferAttribute;
    addTap(
      ctx,
      kite,
      { x: anchor.x, z: anchor.z, y: anchor.y },
      'kite',
      {
        radius: 2.2,
        motion: 'none',
        animate: (tp, _dt, t) => {
          const o = tp.obj;
          const boost = tp.t > 0 ? 2.5 : 1;
          o.position.set(
            anchor.x + Math.sin(t * 0.7 + phase) * 1.5 * boost,
            anchor.y + Math.sin(t * 1.3 + phase) * 0.8 * boost,
            anchor.z + Math.cos(t * 0.9 + phase) * 1.2,
          );
          o.rotation.y = away + Math.PI / 2;
          o.rotation.x = Math.sin(t * 1.7 + phase) * 0.25;
          linePos.setXYZ(1, o.position.x, o.position.y, o.position.z);
          linePos.needsUpdate = true;
        },
      },
      undefined,
      true,
    );
    yield;
  }
}

/** Hot-air balloons drifting high above, bobbing a little. */
function balloons(ctx: DecorCtx): void {
  const { rng, piece } = ctx;
  for (let n = 0; n < 3; n++) {
    const s = spotAt(piece, rng.range(15, piece.path.length - 15), rng.sign() * rng.range(22, 45));
    const y0 = rng.range(16, 28);
    const phase = rng.next() * 6;
    const obj = P.makeObject((b) => P.balloon(b, rng), false);
    obj.scale.setScalar(rng.range(1.4, 1.8));
    addTap(
      ctx,
      obj,
      { x: s.x, z: s.z, y: y0 },
      'balloon',
      {
        radius: 5,
        motion: 'none',
        animate: (tp, _dt, t) => {
          const up = tp.t > 0 ? Math.sin((tp.t / tp.duration) * Math.PI) * 3 : 0;
          tp.obj.position.set(
            s.x + Math.sin(t * 0.07 + phase) * 6,
            y0 + Math.sin(t * 0.4 + phase) * 1.2 + up,
            s.z + Math.cos(t * 0.05 + phase) * 5,
          );
        },
      },
      undefined,
      true,
    );
  }
  ctx.grown.push('balloons');
}

/** A rabbit facing +x. */
function rabbit(b: GeoBuilder, fur: number): void {
  b.sphere(0.36, fur, { y: 0.36, sx: 1.3, sy: 0.95 }, 8, 6);
  b.sphere(0.24, fur, { x: 0.38, y: 0.66 }, 8, 6);
  for (const z of [-0.09, 0.09]) {
    b.box(0.1, 0.5, 0.06, fur, { x: 0.32, y: 1.05, z, rz: 0.15 });
    b.box(0.06, 0.36, 0.03, 0xf2a7b8, { x: 0.35, y: 1.05, z: z * 1.45, rz: 0.15 });
    b.sphere(0.04, 0x151a22, { x: 0.56, y: 0.72, z: z * 1.3 }, 4, 3);
  }
  b.sphere(0.04, 0xe8789a, { x: 0.62, y: 0.64 }, 4, 3);
  b.sphere(0.12, 0xffffff, { x: -0.48, y: 0.42 }, 5, 4);
}

/** Rabbits hopping round in small circles near the line. */
function rabbits(ctx: DecorCtx): void {
  const { rng } = ctx;
  for (let n = 0; n < 4; n++) {
    const R = rng.range(1.5, 3);
    const s = findSpot(ctx, 7, 20, R + 1);
    if (!s) continue;
    ctx.block(s.x, s.z, R + 1, 'prop');
    const fur = rng.pick([0xffffff, 0xb59a7a, 0x9a8f86, 0xd9c7ae]);
    const phase = rng.next() * 6;
    const way = rng.sign();
    const obj = P.makeObject((b) => rabbit(b, fur));
    obj.scale.setScalar(1.3);
    addTap(
      ctx,
      obj,
      { x: s.x + R, z: s.z },
      'rabbit',
      {
        radius: 1,
        motion: 'jump',
        animate: (tp, _dt, t) => {
          // Hop, sit a moment, hop on: it moves round only while in the air.
          const k = (t * 0.9 + phase) % 1;
          const hop = k < 0.45 ? Math.sin((k / 0.45) * Math.PI) : 0;
          const a = way * (Math.floor(t * 0.9 + phase) * 0.5 + (k < 0.45 ? (k / 0.45) * 0.5 : 0.5));
          tp.obj.position.x = s.x + Math.cos(a) * R;
          tp.obj.position.z = s.z + Math.sin(a) * R;
          if (tp.t === 0) tp.obj.position.y = hop * 0.45;
          tp.obj.rotation.y = -a - (way * Math.PI) / 2;
        },
      },
      undefined,
      true,
    );
  }
  ctx.grown.push('rabbits');
}

// ---------- the sea ----------

/** Surfers riding the waves along the shore. */
function surfers(ctx: DecorCtx): void {
  const { rng, piece } = ctx;
  for (let n = 0; n < 2; n++) {
    let at: Spot | null = null;
    for (let attempt = 0; attempt < 10 && !at; attempt++) {
      const s = spotAt(piece, rng.range(15, piece.path.length - 15), ctx.side * rng.range(24, 40));
      const h = piece.path.headingAt(s.s);
      if (
        inWater(ctx, s.x, s.z, 2) &&
        inWater(ctx, s.x + Math.cos(h) * 9, s.z + Math.sin(h) * 9, 2) &&
        inWater(ctx, s.x - Math.cos(h) * 9, s.z - Math.sin(h) * 9, 2)
      )
        at = s;
    }
    if (!at) continue;
    const start = at;
    const h = piece.path.headingAt(start.s);
    const board = rng.pick([0xffd23f, 0xff8a1f, 0x2ea84f, 0xffffff]);
    const obj = P.makeObject((b) => {
      b.sphere(0.5, board, { y: 0.06, sx: 2.6, sy: 0.12, sz: 0.75 }, 10, 4);
      b.sphere(0.7, 0xf4fbff, { x: -1.4, y: 0, sx: 1.3, sy: 0.25, sz: 1.2 }, 8, 4);
      P.placed(b, { x: 0, z: 0, y: 0.1, ry: Math.PI / 2, s: 0.9 }, (bb) => P.person(bb, rng));
    });
    const phase = rng.next() * 6;
    addTap(
      ctx,
      obj,
      { ...start, y: 0.05 },
      'surfer',
      {
        radius: 1.8,
        motion: 'none',
        animate: (tp, _dt, t) => {
          const k = Math.sin(t * 0.35 + phase);
          const o = tp.obj;
          o.position.set(
            start.x + Math.cos(h) * k * 9,
            0.08 + Math.abs(Math.sin(t * 1.6 + phase)) * 0.3,
            start.z + Math.sin(h) * k * 9,
          );
          o.rotation.y = -h + (Math.cos(t * 0.35 + phase) < 0 ? Math.PI : 0);
          o.rotation.x = Math.sin(t * 1.6 + phase) * 0.12 + (tp.t > 0 ? Math.sin(tp.t * 12) * 0.2 : 0);
        },
      },
      -h,
      true,
    );
  }
  ctx.grown.push('surfers');
}

/** Sailing boats racing round in a ring on the water. */
function regatta(ctx: DecorCtx): void {
  const { rng } = ctx;
  const path = findLoop(ctx, 34, 48, 13, 6, 3, true);
  if (!path) return;
  const N = 4;
  const sails = [0xd8342b, 0x2e86de, 0xffd23f, 0x2ea84f];
  for (let i = 0; i < N; i++) {
    const obj = P.makeObject((b) => P.boat(b, 0xf7f9fb, sails[i]!));
    obj.scale.setScalar(1.25);
    const phase = rng.next() * 6;
    const p0 = path(i / N);
    addTap(
      ctx,
      obj,
      { x: p0.x, z: p0.z, y: 0.08 },
      'boat',
      {
        radius: 2.5,
        motion: 'none',
        animate: (tp, _dt, t) => {
          const p = path(t * 0.012 + i / N);
          tp.obj.position.set(p.x, 0.08 + Math.sin(t * 1.4 + phase) * 0.08, p.z);
          tp.obj.rotation.y = p.ry;
          tp.obj.rotation.x = 0.12 + Math.sin(t * 1.1 + phase) * 0.05;
        },
      },
      p0.ry,
      true,
    );
  }
  ctx.grown.push('regatta');
}

/** A whale far out: it comes up, blows a spout, and dives again. */
function whale(ctx: DecorCtx): void {
  const { rng, piece } = ctx;
  let at: Spot | null = null;
  for (let attempt = 0; attempt < 10 && !at; attempt++) {
    const s = spotAt(piece, rng.range(20, piece.path.length - 20), ctx.side * rng.range(55, 85));
    if (inWater(ctx, s.x, s.z, 9)) at = s;
  }
  if (!at) return;
  const start = at;
  const obj = P.makeObject((b) => {
    const B = 0x35507a;
    b.sphere(2, B, { sx: 3.2, sy: 1, sz: 1.1 }, 12, 8);
    b.sphere(1.6, 0xd3dde8, { x: 0.8, y: -0.75, sx: 3, sy: 0.4, sz: 0.85 }, 10, 6);
    b.box(1.2, 0.2, 3.2, B, { x: -6.6, y: 0.5, rz: 0.3 });
    for (const z of [-1, 1]) {
      b.box(1.4, 0.15, 0.9, B, { x: 2.2, y: -0.9, z: z * 2, ry: z * 0.5 });
      b.sphere(0.16, 0x151a22, { x: 4.8, y: 0.25, z: z * 1.05 }, 5, 4);
    }
  });
  const spoutMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
  const spoutGeo = new SphereGeometry(0.6, 6, 4);
  ctx.materials.push(spoutMat, spoutGeo);
  const spout = new Group();
  for (let k = 0; k < 6; k++) {
    const m = new Mesh(spoutGeo, spoutMat);
    m.position.set(Math.sin(k * 2.4) * 0.5, 2 + k * 0.7, Math.cos(k * 2.4) * 0.5);
    spout.add(m);
  }
  spout.position.set(3.2, 0, 0);
  obj.add(spout);
  const h = piece.path.headingAt(start.s);
  const phase = rng.next() * 9;
  addTap(
    ctx,
    obj,
    { ...start, y: -3 },
    'whale',
    {
      radius: 7,
      motion: 'none',
      animate: (tp, _dt, t) => {
        const CYCLE = 11;
        const k = ((t + phase) % CYCLE) / CYCLE;
        // Up, a spout, down, a while under water.
        const up = k < 0.15 ? k / 0.15 : k < 0.55 ? 1 : k < 0.7 ? 1 - (k - 0.55) / 0.15 : 0;
        const o = tp.obj;
        o.position.set(
          start.x + Math.cos(h) * Math.sin(t * 0.05) * 15,
          -3.2 + up * 2.9,
          start.z + Math.sin(h) * Math.sin(t * 0.05) * 15,
        );
        o.rotation.y = -h + (Math.cos(t * 0.05) < 0 ? Math.PI : 0);
        o.rotation.z = Math.sin(k * Math.PI * 2) * 0.06;
        const blow = tp.t > 0 ? 1 : k > 0.2 && k < 0.45 ? Math.sin(((k - 0.2) / 0.25) * Math.PI) : 0;
        spout.visible = blow > 0.02;
        spout.scale.set(1, Math.max(0.01, blow), 1);
        o.visible = o.position.y > -3;
      },
    },
    -h,
    true,
  );
  ctx.grown.push('whale');
}

// ---------- the city ----------

/** A big wheel turning slowly, its cabins hanging level, with lights for the night. */
function bigWheel(ctx: DecorCtx): void {
  const R = 10;
  const HUB = 12.5;
  const s = findSpot(ctx, 30, 75, R + 1) ?? findSpot(ctx, 30, 75, R + 1);
  if (!s) return;
  const obj = P.makeObject((b, glow) => {
    for (const z of [-1.9, 1.9])
      for (const x of [-5, 5]) b.rod(new Vector3(x, 0, z), new Vector3(0, HUB, z * 0.55), 0.35, 0xdfe6ee);
    b.box(12, 0.4, 5, 0x8a929c, { y: 0.2 });
    b.cyl(0.5, 0.5, 2.6, 0x8a929c, { y: HUB, rx: Math.PI / 2 }, 10);
    glow.box(2.4, 0.5, 1.4, 0xffd23f, { y: 1.2 });
  });
  const wheel = new Group();
  const wb = new GeoBuilder();
  for (const z of [-0.9, 0.9]) wb.addAt(new TorusGeometry(R, 0.22, 6, 40), 0xd8342b, { z });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    wb.rod(new Vector3(0, 0, 0), new Vector3(Math.cos(a) * R, Math.sin(a) * R, 0), 0.12, 0xf7f9fb);
  }
  wheel.add(new Mesh(wb.build()!, MAT.scenery));
  const lights = new GeoBuilder();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    lights.sphere(0.22, 0xfff2b0, { x: Math.cos(a) * R, y: Math.sin(a) * R, z: 1.1 }, 4, 3);
  }
  wheel.add(new Mesh(lights.build()!, MAT.glow));
  wheel.position.y = HUB;
  obj.add(wheel);
  const cabins: Object3D[] = [];
  for (let i = 0; i < 8; i++) {
    const c = P.makeObject((b) => {
      b.box(1.6, 1.3, 1.5, COATS[i % COATS.length]!, { y: -1.2 });
      b.box(1.7, 0.15, 1.6, 0xf7f9fb, { y: -0.5 });
      b.box(0.1, 0.5, 0.1, 0x8a929c, { y: -0.25 });
    });
    cabins.push(c);
    obj.add(c);
  }
  // The wheel faces the line, so the child sees it round.
  const tp = addTap(
    ctx,
    obj,
    s,
    'bigWheel',
    {
      radius: R,
      motion: 'none',
      animate: (tp, dt) => {
        wheel.rotation.z += dt * (tp.t > 0 ? 0.6 : 0.12);
        cabins.forEach((c, i) => {
          const a = wheel.rotation.z + (i / cabins.length) * Math.PI * 2;
          c.position.set(Math.cos(a) * R, HUB + Math.sin(a) * R, 0);
        });
      },
    },
    s.face + Math.PI / 2,
  );
  if (tp) {
    ctx.grown.push('bigWheel');
    ctx.block(s.x, s.z, R, 'big');
  }
}

/** An airship gliding slowly over the city, to and fro. */
function airship(ctx: DecorCtx): void {
  const { rng, piece } = ctx;
  const s = spotAt(piece, piece.path.length * rng.range(0.3, 0.6), rng.sign() * rng.range(26, 42));
  const h = piece.path.headingAt(s.s);
  const y0 = rng.range(26, 32);
  const obj = P.makeObject((b, glow) => {
    b.sphere(2.4, 0xe6ebf0, { sx: 3.2, sy: 1, sz: 1 }, 14, 8);
    b.sphere(2.42, 0xd8342b, { x: 1.5, sx: 0.4, sy: 1, sz: 1 }, 14, 8);
    for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
      b.box(1.8, 0.12, 1.6, 0x2e86de, { x: -7, y: Math.sin(r) * 1.2, z: Math.cos(r) * 1.2, rx: r });
    b.box(2.4, 0.9, 1.1, 0x3a3f46, { y: -2.7 });
    glow.box(2.0, 0.35, 1.15, 0xfff2b0, { y: -2.65 });
  }, false);
  const phase = rng.next() * 6;
  addTap(
    ctx,
    obj,
    { x: s.x, z: s.z, y: y0 },
    'airship',
    {
      radius: 7,
      motion: 'none',
      animate: (tp, dt, t) => {
        const k = Math.sin(t * 0.04 + phase);
        const o = tp.obj;
        o.position.set(s.x + Math.cos(h) * k * 30, y0 + Math.sin(t * 0.3) * 0.8, s.z + Math.sin(h) * k * 30);
        o.rotation.y = turn(o.rotation.y, -h + (Math.cos(t * 0.04 + phase) < 0 ? Math.PI : 0), dt * 0.6);
      },
    },
    -h,
    true,
  );
  ctx.grown.push('airship');
}

/** Fireworks now and then over a launcher by the line (more after a tap). */
function fireworks(ctx: DecorCtx): void {
  const { rng } = ctx;
  const s = findSpot(ctx, 24, 40, 2);
  if (!s) return;
  let next = rng.range(2, 6);
  const tp = addTap(
    ctx,
    P.makeObject((b, glow) => P.fireworkLauncher(b, glow)),
    s,
    'fireworks',
    {
      radius: 2,
      motion: 'none',
      onTap: (tp) => ctx.fx.fireworks(tp.obj.position.clone(), 4),
      animate: (tp, dt) => {
        next -= dt;
        if (next > 0) return;
        next = rng.range(6, 10);
        ctx.fx.fireworks(tp.obj.position.clone(), 2);
      },
    },
    s.face,
  );
  if (tp) ctx.grown.push('fireworks');
}

// ---------- the desert ----------

/** Camels walking round in a line, as a caravan. */
function caravan(ctx: DecorCtx): void {
  const path = findLoop(ctx, 22, 34, 15, 6, 2.5);
  if (!path) return;
  for (let i = 0; i < 4; i++) {
    const obj = P.makeObject((b) => P.camel(b));
    obj.scale.setScalar(i === 3 ? 0.6 : 0.9);
    const p0 = path(i * 0.08);
    addTap(
      ctx,
      obj,
      { x: p0.x, z: p0.z },
      'camel',
      {
        radius: 1.8,
        motion: 'none',
        animate: (tp, _dt, t) => {
          const p = path(-t * 0.008 - i * 0.07);
          tp.obj.position.set(
            p.x,
            Math.abs(Math.sin(t * 3 + i)) * 0.08 + (tp.t > 0 ? Math.sin(tp.t * 8) * 0.3 : 0),
            p.z,
          );
          tp.obj.rotation.y = p.ry + Math.PI;
        },
      },
      p0.ry,
      true,
    );
  }
  ctx.grown.push('caravan');
}

/** An oasis: a pond with palms round it. */
function oasis(ctx: DecorCtx): void {
  const { rng } = ctx;
  const s = findSpot(ctx, 20, 36, 8.5);
  if (!s) return;
  const ok = put(
    ctx,
    { x: s.x, z: s.z },
    (bb) => {
      bb.cyl(7.4, 7.6, 0.08, 0xd9c07a, { y: 0.03 }, 20);
      bb.cyl(5.2, 5.2, 0.1, 0x3f9bd8, { y: 0.06 }, 20);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rng.next() * 0.5;
        P.placed(
          bb,
          { x: Math.cos(a) * 6.3, z: Math.sin(a) * 6.3, ry: rng.next() * 6, s: rng.range(1, 1.3) },
          (b2) => P.palm(b2, rng),
        );
      }
      for (let i = 0; i < 4; i++) {
        const a = rng.next() * Math.PI * 2;
        P.placed(bb, { x: Math.cos(a) * 6.8, z: Math.sin(a) * 6.8 }, (b2) => P.bush(b2, rng, 0x4f8f3f));
      }
    },
    'big',
  );
  if (ok) ctx.grown.push('oasis');
}

// ---------- the jungle ----------

/** A waterfall down a mossy cliff into a pool. */
function waterfall(ctx: DecorCtx): void {
  const { rng } = ctx;
  const s = findSpot(ctx, 28, 44, 9);
  if (!s) return;
  const obj = P.makeObject((b) => {
    const rocks = [0x6e7a6a, 0x5f6b5c, 0x7d8877];
    for (let i = 0; i < 7; i++)
      b.box(rng.range(3, 5), rng.range(8, 13), rng.range(3, 4.5), rocks[i % 3]!, {
        x: rng.range(-1.5, 0),
        y: 5,
        z: (i - 3) * 2.2,
        ry: rng.range(-0.2, 0.2),
      });
    b.box(4.6, 0.8, 16, 0x3f7a34, { x: -0.8, y: 12, z: 0 });
    for (const z of [-5, -1, 4]) P.placed(b, { x: -1, y: 12.4, z, s: 0.8 }, (b2) => P.jungleTree(b2, rng));
    b.cyl(4.2, 4.4, 0.12, 0x3f9bd8, { x: 4.2, y: 0.06 }, 18);
    b.box(0.5, 11.5, 3.2, 0x9fd8f5, { x: 1.6, y: 5.9 });
  });
  // White streaks falling down the water, and foam in the pool.
  const streakMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  const streakGeo = new SphereGeometry(0.3, 5, 4);
  ctx.materials.push(streakMat, streakGeo);
  const streaks: Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const m = new Mesh(streakGeo, streakMat);
    m.scale.set(0.6, 2.2, 1);
    streaks.push(m);
    obj.add(m);
  }
  const tp = addTap(
    ctx,
    obj,
    s,
    'waterfall',
    {
      radius: 8,
      motion: 'none',
      animate: (_tp, _dt, t) => {
        streaks.forEach((m, i) => {
          const k = (t * 0.5 + i / streaks.length) % 1;
          m.position.set(1.95 + (k > 0.92 ? (k - 0.92) * 20 : 0), 11.4 - k * 11.4, ((i % 4) - 1.5) * 0.8);
        });
      },
    },
    s.face,
  );
  if (tp) {
    ctx.grown.push('waterfall');
    ctx.block(s.x, s.z, 8, 'big');
  }
}

/** An elephant and her calf walking round. */
function elephants(ctx: DecorCtx): void {
  const path = findLoop(ctx, 20, 34, 12, 5, 3);
  if (!path) return;
  [1.5, 0.85].forEach((scale, i) => {
    const obj = seekModel('elephant');
    obj.scale.setScalar(scale);
    const legs = obj.getObjectByName('legs');
    const p0 = path(-i * 0.09);
    addTap(
      ctx,
      obj,
      { x: p0.x, z: p0.z },
      'elephant',
      {
        radius: 3 * scale,
        motion: 'none',
        animate: (tp, _dt, t) => {
          const p = path(-t * 0.01 - i * 0.09);
          tp.obj.position.set(p.x, tp.t > 0 ? Math.abs(Math.sin(tp.t * 6)) * 0.4 : 0, p.z);
          tp.obj.rotation.y = p.ry + Math.PI;
          if (legs) legs.position.y = Math.abs(Math.sin(t * 4 + i)) * 0.12;
        },
      },
      p0.ry,
      true,
    );
  });
  ctx.grown.push('elephants');
}

// ---------- the harbour ----------

/** A big white cruise ship sailing slowly along the harbour, to and fro. */
function cruiseShip(ctx: DecorCtx): void {
  const { rng, piece } = ctx;
  let at: Spot | null = null;
  const RUN = 30;
  for (let attempt = 0; attempt < 10 && !at; attempt++) {
    const s = spotAt(
      piece,
      rng.range(30, Math.max(31, piece.path.length - 30)),
      ctx.side * rng.range(60, 90),
    );
    const h = piece.path.headingAt(s.s);
    let ok = true;
    for (let k = -RUN - 22; k <= RUN + 22 && ok; k += 11)
      ok = inWater(ctx, s.x + Math.cos(h) * k, s.z + Math.sin(h) * k, 7);
    if (ok) at = s;
  }
  if (!at) return;
  const start = at;
  const h = piece.path.headingAt(start.s);
  const obj = P.makeObject((b, glow) => {
    b.box(44, 5, 10, 0xf7f9fb, { y: 1.5 });
    b.box(6, 5.2, 10.2, 0xf7f9fb, { x: 23, y: 1.6, ry: Math.PI / 4, sz: 0.66 });
    b.box(44.2, 0.8, 10.2, 0x2459a8, { y: 0.4 });
    for (let d = 0; d < 3; d++) {
      const w = 34 - d * 6;
      b.box(w, 2.4, 8.4 - d * 0.8, 0xffffff, { x: -2 - d, y: 5.2 + d * 2.5 });
      glow.box(w + 0.1, 0.5, 8.5 - d * 0.8, 0xfff2b0, { x: -2 - d, y: 5.4 + d * 2.5 });
    }
    b.cyl(1.4, 1.6, 4, 0xd8342b, { x: -8, y: 12.5 }, 10);
    b.cyl(1.42, 1.42, 1, 0x22262d, { x: -8, y: 14.6 }, 10);
    for (let x = -12; x <= 10; x += 5.5)
      for (const z of [-4.6, 4.6]) b.box(3, 1, 1, 0xff8a1f, { x, y: 4.6, z });
  });
  addTap(
    ctx,
    obj,
    { ...start, y: 0 },
    'ship',
    {
      radius: 14,
      motion: 'none',
      animate: (tp, dt, t) => {
        const k = Math.sin(t * 0.03);
        const o = tp.obj;
        o.position.set(
          start.x + Math.cos(h) * k * RUN,
          Math.sin(t * 0.5) * 0.1,
          start.z + Math.sin(h) * k * RUN,
        );
        o.rotation.y = turn(o.rotation.y, -h + (Math.cos(t * 0.03) < 0 ? Math.PI : 0), dt * 0.3);
      },
    },
    -h,
    true,
  );
  ctx.grown.push('cruiseShip');
}

// ---------- the rainbow world ----------

/** Butterflies fluttering round near the line. */
function butterflies(ctx: DecorCtx): void {
  const { rng } = ctx;
  for (let n = 0; n < 6; n++) {
    const s = findSpot(ctx, 6, 18, 1);
    if (!s) continue;
    const obj = seekModel('butterfly');
    const wl = obj.getObjectByName('wingL');
    const wr = obj.getObjectByName('wingR');
    const r = rng.range(1.5, 3);
    const y0 = rng.range(1.2, 2.8);
    const phase = rng.next() * 6;
    const speed = rng.range(0.5, 0.9) * rng.sign();
    addTap(
      ctx,
      obj,
      { x: s.x, z: s.z, y: y0 },
      'butterfly',
      {
        radius: 1.2,
        motion: 'none',
        animate: (tp, _dt, t) => {
          const a = t * speed + phase;
          tp.obj.position.set(
            s.x + Math.cos(a) * r,
            y0 + Math.sin(t * 2.3 + phase) * 0.5,
            s.z + Math.sin(a) * r,
          );
          tp.obj.rotation.y = -a - (Math.sign(speed) * Math.PI) / 2;
          const flap = Math.sin(t * 18 + phase) * 0.9;
          if (wl) wl.rotation.x = flap;
          if (wr) wr.rotation.x = -flap;
        },
      },
      undefined,
      true,
    );
  }
  ctx.grown.push('butterflies');
}

/** A double rainbow standing over the land (the outer arc fainter, its colours the other way round). */
function doubleRainbow(ctx: DecorCtx): void {
  const { rng, piece } = ctx;
  const s = spotAt(piece, piece.path.length * rng.range(0.4, 0.8), rng.sign() * rng.range(70, 100));
  const COLOURS = [0xe8453c, 0xf39c12, 0xffd23f, 0x2ea84f, 0x2e86de, 0x3b4fbf, 0x8e44ad];
  const group = new Group();
  const arcs = [
    { r: 46, w: 1.6, opacity: 0.55, colours: COLOURS },
    { r: 58, w: 1.4, opacity: 0.3, colours: [...COLOURS].reverse() },
  ];
  for (const arc of arcs)
    arc.colours.forEach((c, i) => {
      const mat = new MeshBasicMaterial({
        color: c,
        transparent: true,
        opacity: arc.opacity,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
      });
      const geo = new TorusGeometry(arc.r - i * arc.w, arc.w / 2, 4, 48, Math.PI);
      ctx.materials.push(mat);
      group.add(new Mesh(geo, mat));
    });
  group.position.set(s.x, -4, s.z);
  // Across the line ahead, so the train rides towards it.
  group.rotation.y = -piece.path.headingAt(s.s) + Math.PI / 2;
  ctx.group.add(group);
  ctx.grown.push('doubleRainbow');
}

// ---------- the Christmas world ----------

/** A frozen pond with children skating round on it in a ring. */
function skaters(ctx: DecorCtx): void {
  const { rng } = ctx;
  const R = 6.5;
  const s = findSpot(ctx, 14, 30, R + 1.5);
  if (!s) return;
  if (
    !put(ctx, { x: s.x, z: s.z }, (bb) => {
      bb.cyl(R, R, 0.08, 0xbfe2f5, { y: 0.04 }, 24);
      bb.torus(R, 0.35, 0xf7f9fb, { y: 0.1, rx: Math.PI / 2 }, Math.PI * 2, 5, 24);
    })
  )
    return;
  ctx.grown.push('skaters');
  for (let i = 0; i < 3; i++) {
    const coat = rng.pick(COATS);
    const kid = P.makeObject((b) => {
      for (const z of [-0.12, 0.12]) {
        b.box(0.14, 0.55, 0.14, 0x2d3a4f, { y: 0.4, z });
        b.box(0.32, 0.08, 0.1, 0xb7bec6, { x: 0.04, y: 0.08, z });
      }
      b.box(0.3, 0.5, 0.42, coat, { y: 0.92 });
      b.sphere(0.18, rng.pick(SKINS), { y: 1.32 }, 8, 6);
      b.sphere(0.19, rng.pick(COATS.filter((c) => c !== coat)), { y: 1.4, sy: 0.7 }, 8, 6);
      for (const z of [-0.32, 0.32]) b.box(0.1, 0.1, 0.4, coat, { y: 1.0, z });
    });
    kid.scale.setScalar(1.4);
    const phase = (i / 3) * Math.PI * 2;
    const r = R * rng.range(0.45, 0.75);
    addTap(
      ctx,
      kid,
      { x: s.x + r, z: s.z, y: 0.1 },
      'skater',
      {
        radius: 1.2,
        motion: 'spin',
        animate: (tp, _dt, t) => {
          const a = t * 0.55 + phase;
          tp.obj.position.x = s.x + Math.cos(a) * r;
          tp.obj.position.z = s.z + Math.sin(a) * r;
          if (tp.t === 0) tp.obj.rotation.y = -a - Math.PI / 2;
          tp.obj.rotation.z = 0.15;
        },
      },
      undefined,
      true,
    );
  }
}

/** Gingerbread men dancing in a little ring. */
function gingerbreadMen(ctx: DecorCtx): void {
  const { rng } = ctx;
  const R = 1.8;
  const s = findSpot(ctx, 8, 22, R + 1.2);
  if (!s) return;
  ctx.block(s.x, s.z, R + 1.2, 'prop');
  ctx.grown.push('gingerbreadMen');
  for (let i = 0; i < 4; i++) {
    const man = P.makeObject((b) => X.gingerbreadMan(b));
    man.scale.setScalar(1.3);
    const phase = (i / 4) * Math.PI * 2 + rng.next() * 0.3;
    addTap(
      ctx,
      man,
      { x: s.x + R, z: s.z },
      'gingerbreadMan',
      {
        radius: 1.1,
        animate: (tp, _dt, t) => {
          const a = t * 0.8 + phase;
          tp.obj.position.x = s.x + Math.cos(a) * R;
          tp.obj.position.z = s.z + Math.sin(a) * R;
          if (tp.t === 0) tp.obj.position.y = Math.abs(Math.sin(t * 5 + phase)) * 0.3;
          tp.obj.rotation.y = -a;
          tp.obj.rotation.z = Math.sin(t * 5 + phase) * 0.15;
        },
      },
      undefined,
      true,
    );
  }
}

// ---------- all of them ----------

type Maker = (ctx: DecorCtx) => Steps | void;

const MAKERS: Record<GrowThing, Maker> = {
  sledges,
  snowBlower,
  aurora,
  kites,
  balloons,
  rabbits,
  surfers,
  regatta,
  whale,
  bigWheel,
  airship,
  fireworks,
  caravan,
  oasis,
  parrots: (ctx) => {
    birdsCircling(ctx, 5, 11, 'parrot');
    ctx.grown.push('parrots');
  },
  waterfall,
  elephants,
  seagulls: (ctx) => {
    birdsCircling(ctx, 6, 10, 'seagull');
    ctx.grown.push('seagulls');
  },
  cruiseShip,
  butterflies,
  doubleRainbow,
  skaters,
  gingerbreadMen,
};

/** Big things (and sky things) come on some pieces only, so the world does not get crowded. */
const SOMETIMES: ReadonlySet<GrowThing> = new Set<GrowThing>([
  'aurora',
  'bigWheel',
  'airship',
  'whale',
  'cruiseShip',
  'waterfall',
  'oasis',
  'doubleRainbow',
]);

/**
 * Things on the land come before the world's own scenery (so a thick jungle
 * still has room for them), things on the water and in the sky after it (the
 * sea and the harbour lay their water first). The city lays its streets first.
 */
const FIRST: ReadonlySet<GrowThing> = new Set<GrowThing>([
  'sledges',
  'snowBlower',
  'kites',
  'rabbits',
  'caravan',
  'oasis',
  'waterfall',
  'elephants',
  'butterflies',
  'skaters',
  'gingerbreadMen',
]);

/** What has grown in this piece's world (`first`: what comes before its own scenery), a little at a time. */
export function* growDecor(ctx: DecorCtx, first: boolean): Steps {
  for (const thing of ctx.grow) {
    if (FIRST.has(thing) !== first) continue;
    if (SOMETIMES.has(thing) && !ctx.rng.chance(0.6)) continue;
    const r = MAKERS[thing](ctx);
    if (r) yield* r;
    yield;
  }
}
