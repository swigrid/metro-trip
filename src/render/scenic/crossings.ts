/*
 * Big moments where the line, level, crosses a valley cut into the ground
 * (see valley.ts for the valley itself):
 *  - the desert: a long steel trestle over a deep canyon of red rock bands,
 *    and a sandstorm rolling past beside it;
 *  - the city at night: a suspension bridge with lit cables over a river deep
 *    between quay walls, skyscrapers on the bank, a fountain where it rises;
 *  - the jungle: a steel arch bridge over a ravine right in front of a giant
 *    waterfall, then under a rock overhang behind a curtain of falling water.
 */
import {
  BufferGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { outward } from '../../core/doubleTrack';
import type { Piece } from '../../core/path';
import type { FilmCue, FilmScript } from '../film';
import type { GeoBuilder } from '../kit';
import * as P from '../props';
import { rectProfile, sweep, type ProfilePoint } from '../sweep';
import { buildHill, hash2, mixHex } from '../terrain';
import { TUNNEL_CEILING } from '../structures';
import {
  at,
  CURTAIN_MAT,
  DECK_EDGE,
  fallSheet,
  keepCamera,
  SAND_MAT,
  SPRAY_MAT,
  WATERFALL_MAT,
  type MomentCtx,
  type MomentView,
} from './common';
import { valleyPlan, valleyWater, type ValleyPlan } from './valley';
import { isReal } from '../real/flags';
import { LAND } from '../real';
import { buildSteelTrestle } from '../real/structures';
import { liftFilm } from './loop';

/** The deck of a bridge over both tracks: a girder with railings, from `s0` to `s1`. */
function deck(piece: Piece, b: GeoBuilder, s0: number, s1: number, girder: number, rail: number): void {
  const w = DECK_EDGE.right - DECK_EDGE.left;
  const mid = (DECK_EDGE.right + DECK_EDGE.left) / 2;
  b.triangles(
    sweep(piece.path, rectProfile(w, 1.3, mid, -0.67), { s0: s0 - 1, s1: s1 + 1, step: 1.5 }),
    girder,
  );
  for (const lat of [DECK_EDGE.right, DECK_EDGE.left])
    b.triangles(sweep(piece.path, rectProfile(0.18, 1.0, lat, 0.5), { s0, s1, step: 1.5 }), rail);
}

/** A tappable spot nobody sees: a big landmark's word. */
function marker(
  ctx: MomentCtx,
  at: Vector3,
  radius: number,
  kind: 'liftBridge' | 'falls' | 'skyscraper',
): void {
  const m = new Mesh(new SphereGeometry(radius, 8, 6), new MeshBasicMaterial({ visible: false }));
  m.position.copy(at);
  m.userData.moment = true;
  ctx.materials.push(m.geometry, m.material as MeshBasicMaterial);
  ctx.group.add(m);
  ctx.owned.push(ctx.taps.add(m, kind, { radius, motion: 'none', duration: 1 }));
}

/** Points of the plan: along the line (`s`), out towards the head (`u`, metres), up. */
function onPlan(plan: ValleyPlan, piece: Piece, sMid: number, ds: number, u: number, y: number): Vector3 {
  return at(piece, sMid + ds, plan.hs * u, y);
}

// ---------- the desert's canyon ----------

const RED = [0xb5532e, 0xc4683a, 0xd47f45, 0xa94a2a, 0xcf7a3f];
const SAND = 0xe3c08a;

const canyonPaint = (y: number, steep: number, x: number, z: number): number => {
  if (steep < 0.35 && y < -20) return mixHex(SAND, 0xd8b077, hash2(Math.floor(x / 5), Math.floor(z / 5), 4));
  // Bands of rock, each a little uneven.
  const band = Math.floor((y + hash2(Math.floor(x / 9), Math.floor(z / 9), 6) * 1.6) / 3.2);
  return RED[((band % RED.length) + RED.length) % RED.length]!;
};

/** A steel trestle: braced towers of four legs down to the canyon floor, carrying the deck. */
function trestle(piece: Piece, b: GeoBuilder, plan: ValleyPlan): void {
  const r = piece.viaduct!;
  const steel = 0x7a3b28;
  deck(piece, b, r.s0, r.s1, 0x4b2f26, steel);
  let n = Math.max(3, Math.round((r.s1 - r.s0) / 12));
  if (n % 2 === 0) n++;
  const step = (r.s1 - r.s0) / n;
  const legs = [DECK_EDGE.left + 0.9, DECK_EDGE.right - 0.9];
  const v = new Vector3();
  const w = new Vector3();
  for (let i = 1; i < n; i++) {
    const s = r.s0 + i * step;
    const top = -1.3;
    let base = 0;
    for (const lat of legs)
      for (const ds of [-2, 2]) {
        const p = at(piece, s + ds, lat, 0);
        base = Math.min(base, plan.valley.heightAt(p.x, p.z));
      }
    if (top - base < 2) continue;
    const h = top - base;
    // Legs splay out towards the foot (battered), braced in panels.
    const foot = (lat: number, ds: number) =>
      at(piece, s + ds * (1 + h * 0.03), lat + Math.sign(lat - legs[0]! - 0.1) * h * 0.06, base);
    const head = (lat: number, ds: number) => at(piece, s + ds, lat, top);
    const corners: [number, number][] = [
      [legs[0]!, -2],
      [legs[1]!, -2],
      [legs[1]!, 2],
      [legs[0]!, 2],
    ];
    for (const [lat, ds] of corners) b.rod(foot(lat, ds), head(lat, ds), 0.42, steel);
    const panels = Math.max(1, Math.round(h / 7));
    const lerp = (lat: number, ds: number, k: number, out: Vector3) =>
      out.lerpVectors(foot(lat, ds), head(lat, ds), k);
    for (let k = 0; k < panels; k++) {
      const k0 = k / panels;
      const k1 = (k + 1) / panels;
      for (let c = 0; c < 4; c++) {
        const [la, da] = corners[c]!;
        const [lb, db] = corners[(c + 1) % 4]!;
        b.rod(lerp(la, da, k0, v), lerp(lb, db, k1, w), 0.16, steel);
        b.rod(lerp(lb, db, k0, v), lerp(la, da, k1, w), 0.16, steel);
        b.rod(lerp(la, da, k1, v), lerp(lb, db, k1, w), 0.2, steel);
      }
    }
  }
}

export function* buildCanyon(ctx: MomentCtx): Generator<void, MomentView | null, void> {
  const { piece, b, rng } = ctx;
  const plan = valleyPlan(piece);
  if (!plan || !piece.viaduct) return null;
  const { valley } = plan;
  // The landscape preview: the realistic land is the canyon (see real/field.ts), the trestle reaches it.
  const real = isReal(piece.spec.world);
  const holes = real ? [] : [valley.build(b, canyonPaint, 10)];
  yield;
  if (real) buildSteelTrestle(piece, b);
  else trestle(piece, b, plan);
  yield;
  // Boulders and cacti on the canyon floor.
  const line = valley.spec.line;
  for (let i = 0; i < 26; i++) {
    const k = Math.floor(rng.range(0, line.length - 1));
    const [ax, az] = line[k]!;
    const [bx, bz] = line[k + 1]!;
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const u = rng.sign() * rng.range(1, plan.shape.armFloor);
    const t = rng.next();
    const x = ax + (bx - ax) * t - ((bz - az) / l) * u;
    const z = az + (bz - az) * t + ((bx - ax) / l) * u;
    if (piece.path.distanceXZ(x, z, 2) < 9 || piece.path2.distanceXZ(x, z, 2) < 9) continue;
    const y = real ? LAND.heightAt(x, z) : valley.heightAt(x, z);
    if (y > -plan.shape.depth + 1) continue;
    if (rng.chance(0.5)) P.placed(b, { x, z, y }, (bb) => P.cactus(bb, rng));
    else b.dodeca(rng.range(0.8, 2.2), rng.pick(RED), { x, y: y + 0.4, z, sy: 0.7 });
  }
  yield;
  // The sandstorm: a rolling wall of sand clouds that passes along beside the trestle.
  const puffGeo = new IcosahedronGeometry(1, 1);
  ctx.materials.push(puffGeo);
  const puffs = new InstancedMesh(puffGeo, SAND_MAT, 64);
  puffs.visible = false;
  puffs.frustumCulled = false;
  ctx.group.add(puffs);
  const cloud = Array.from({ length: puffs.count }, () => ({
    ds: rng.range(-40, 40),
    u: rng.range(-10, 10),
    y: rng.range(-4, 30),
    r: rng.range(6, 13),
    spin: rng.range(0.5, 1.5),
  }));
  let storm = -1;
  const sMid = (piece.viaduct.s0 + piece.viaduct.s1) / 2;
  const span = piece.viaduct.s1 - piece.viaduct.s0;
  const m4 = new Matrix4();
  const p = new Vector3();
  const film: FilmScript = real
    ? canyonFilm(piece, plan, sMid, span)
    : {
        kind: 'scenic',
        end: 7.6,
        shots: [
          {
            // Over the canyon, level with its rim: the train on the trestle, the depth below it.
            t: 0,
            eyeIn: 'piece',
            lookIn: 'mid',
            eye: [
              [sMid - 26, plan.hs * -62, 4],
              [sMid - 18, plan.hs * -56, 5],
            ],
            look: [
              [0, 0, -7],
              [0, 0, -6],
            ],
            fov: 56,
            cue: 'word',
          },
          {
            // From the rim by the canyon's head: the train on the trestle, the sandstorm rolling by behind it.
            t: 3.8,
            eyeIn: 'piece',
            lookIn: 'mid',
            eye: [
              [sMid + span * 0.62, plan.hs * 34, 5],
              [sMid + span * 0.55, plan.hs * 30, 6],
            ],
            look: [
              [0, plan.hs * -20, -2],
              [0, plan.hs * -24, -1],
            ],
            fov: 54,
            cue: 'storm',
          },
        ],
      };
  if (real) liftFilm(piece, film);
  return {
    film,
    holes,
    cue(c: FilmCue) {
      if (c === 'storm') storm = 0;
    },
    update(dt, time) {
      if (storm < 0) return;
      storm += dt;
      puffs.visible = true;
      // It rolls along the far side of the trestle, from behind the train to ahead of it.
      const front = sMid - span * 0.9 + storm * 16;
      cloud.forEach((c, i) => {
        at(piece, front + c.ds, plan.hs * (-30 + c.u), c.y + Math.sin(time * c.spin + i) * 1.5, p);
        const k = Math.min(1, storm / 1.2, Math.max(0, (8 - storm) / 1.5));
        const r = c.r * k;
        m4.makeScale(r, r * 0.8, r).setPosition(p);
        puffs.setMatrixAt(i, m4);
      });
      puffs.instanceMatrix.needsUpdate = true;
      if (storm > 8) {
        storm = -1;
        puffs.visible = false;
      }
    },
    dispose() {
      puffs.dispose();
    },
  };
}

// ---------- the city's river ----------

const QUAY = 0x6c675f;
const QUAY_DARK = 0x57534c;
const PROMENADE = 0x9aa0a8;

const quayPaint = (y: number, steep: number, x: number, z: number): number => {
  const n = hash2(Math.floor(x / 3), Math.floor(z / 3), 8);
  if (steep < 0.4) return y < -10 ? mixHex(PROMENADE, 0x8a9098, n) : mixHex(0x3d4a3a, 0x4a5a44, n);
  // Courses of stone in the quay walls.
  return Math.floor(y / 1.4) % 2 ? QUAY : QUAY_DARK;
};

/** A suspension bridge: two towers with red lights, main cables strung with lights, hangers, a lit deck. */
function suspension(piece: Piece, b: GeoBuilder, glow: GeoBuilder, plan: ValleyPlan): void {
  const r = piece.viaduct!;
  const path = piece.path;
  deck(piece, b, r.s0, r.s1, 0x2a2f37, 0x59616c);
  const sMid = (r.s0 + r.s1) / 2;
  const tw = (r.s1 - r.s0) / 2 - 14;
  const legs = [DECK_EDGE.left - 0.9, DECK_EDGE.right + 0.9];
  const TOP = 34;
  const steel = 0x6b7380;
  const v = new Vector3();
  const w = new Vector3();
  const floor = -plan.shape.depth;
  for (const e of [-1, 1]) {
    const s = sMid + e * tw;
    const ry = -path.headingAt(s);
    // A pier from the river bed, then the tower's two legs and its cross beams.
    const c = at(piece, s, (legs[0]! + legs[1]!) / 2, 0);
    b.box(4.2, -floor + 0.2, legs[1]! - legs[0]! + 3, 0x7c776e, { x: c.x, y: floor / 2 - 1.3, z: c.z, ry });
    for (const lat of legs) {
      const p = at(piece, s, lat, 0);
      b.box(1.7, TOP + 1.3, 1.7, steel, { x: p.x, y: p.y + TOP / 2 - 0.65, z: p.z, ry });
      glow.sphere(0.45, 0xff3b30, { x: p.x, y: p.y + TOP + 0.9, z: p.z }, 6, 5);
    }
    for (const y of [10, 21, TOP - 0.5])
      b.rod(at(piece, s, legs[0]!, y), at(piece, s, legs[1]!, y, v), 1.1, steel);
  }
  // Main cables: from the anchorages up over the towers, sagging between them, and lit.
  const cableY = (s: number): number => {
    const d = s - sMid;
    if (Math.abs(d) <= tw) return 3 + (TOP - 3) * (d / tw) ** 2;
    const k = (Math.abs(d) - tw) / (r.s1 - r.s0 - 2 * tw + 12);
    return TOP - (TOP - 0.6) * Math.min(1, k * 2.2);
  };
  for (const lat of legs) {
    let prev: Vector3 | null = null;
    for (let s = r.s0 - 6; s <= r.s1 + 6.01; s += 3) {
      const q = at(piece, s, lat, cableY(s));
      if (prev) b.rod(prev, q, 0.32, 0x3a3f46);
      if (Math.round(s / 3) % 2 === 0) glow.sphere(0.28, 0xfff0c2, { x: q.x, y: q.y, z: q.z }, 5, 4);
      // Hangers down to the deck between the towers.
      if (Math.abs(s - sMid) < tw - 1 && cableY(s) > 2.5) b.rod(q, at(piece, s, lat, 0.4, w), 0.07, 0x3a3f46);
      prev = q;
    }
    // The anchorages at both ends.
    for (const s of [r.s0 - 6, r.s1 + 6]) {
      const p = at(piece, s, lat, 0);
      b.box(4, 2.4, 3, 0x7c776e, { x: p.x, y: p.y + 0.6, z: p.z, ry: -path.headingAt(s) });
    }
  }
  // Lamps along the deck, and their light streaks on the water below.
  for (let s = r.s0 + 3; s < r.s1; s += 8)
    for (const lat of [DECK_EDGE.left + 0.3, DECK_EDGE.right - 0.3]) {
      const p = at(piece, s, lat, 0);
      b.box(0.12, 3.2, 0.12, 0x3a3f46, { x: p.x, y: p.y + 1.6, z: p.z });
      glow.sphere(0.32, 0xffe2a0, { x: p.x, y: p.y + 3.3, z: p.z }, 6, 4);
      const g = at(piece, s, lat + Math.sign(lat) * 6, 0);
      if (plan.valley.heightAt(g.x, g.z) < floor + 0.5)
        glow.box(0.45, 0.03, 7, 0xd9b45e, { x: g.x, y: floor + 0.14, z: g.z, ry: -path.headingAt(s) });
    }
}

export function* buildRiver(ctx: MomentCtx): Generator<void, MomentView | null, void> {
  const { piece, b, glow, rng } = ctx;
  const plan = valleyPlan(piece);
  if (!plan || !piece.viaduct) return null;
  const { valley, foot, shape } = plan;
  const holes = [valley.build(b, quayPaint, 12)];
  yield;
  const river = valleyWater(ctx, plan, shape.armFloor - 6, shape.headFloor - 4);
  yield;
  suspension(piece, b, glow, plan);
  yield;
  // Skyscrapers on the bank by the bridge's ends, on the side away from the avenue.
  const r = piece.viaduct;
  const sMid = (r.s0 + r.s1) / 2;
  const half = (r.s1 - r.s0) / 2;
  for (const e of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const ds = e * (half + 10 + k * 17 + rng.range(-2, 2));
      const u = rng.range(18, 44);
      const c = onPlan(plan, piece, sMid, ds, u, 0);
      const wdt = rng.range(11, 15);
      if (!ctx.offOtherTracks(c.x, c.z, wdt + 4) || !ctx.site.free(c.x, c.z, wdt * 0.75)) continue;
      if (valley.inside(c.x, c.z, wdt)) continue;
      const h = rng.range(38, 72);
      P.placed(b, { x: c.x, z: c.z, ry: -piece.path.headingAt(sMid + ds) }, (bb) =>
        P.building(bb, glow, rng, wdt, wdt, h),
      );
      ctx.block(c.x, c.z, wdt * 0.75, 'big');
      if (k === 0 && e === 1) marker(ctx, new Vector3(c.x, h * 0.6, c.z), wdt, 'skyscraper');
    }
  yield;
  // A fountain where the river rises at the head of its valley, lit from below.
  const jet = new Mesh(new BufferGeometry(), WATERFALL_MAT);
  const col: number[] = [];
  const pos: number[] = [];
  const top = 9;
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2;
    const a1 = ((i + 1) / 8) * Math.PI * 2;
    const ring = (a: number, y: number, rr: number) => [
      foot.x + Math.cos(a) * rr,
      y,
      foot.z + Math.sin(a) * rr,
    ];
    pos.push(...ring(a0, foot.y, 0.9), ...ring(a1, foot.y, 0.9), ...ring(a0, foot.y + top, 0.3));
    pos.push(...ring(a1, foot.y, 0.9), ...ring(a1, foot.y + top, 0.3), ...ring(a0, foot.y + top, 0.3));
    for (let k = 0; k < 6; k++) col.push(0.8, 0.92, 1);
  }
  jet.geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  jet.geometry.setAttribute('color', new Float32BufferAttribute(col, 3));
  jet.geometry.computeBoundingSphere();
  ctx.group.add(jet);
  glow.sphere(1.6, 0x9fd8ff, { x: foot.x, y: foot.y + 0.3, z: foot.z, sy: 0.3 }, 8, 4);
  const film: FilmScript = {
    kind: 'scenic',
    end: 7.6,
    shots: [
      {
        // Low on the promenade by the water: the lit bridge overhead, the camera turning with the train.
        t: 0,
        eyeIn: 'piece',
        lookIn: 'mid',
        eye: [
          [sMid - 18, plan.hs * -42, -shape.depth + 2.2],
          [sMid - 10, plan.hs * -38, -shape.depth + 2.8],
        ],
        look: [
          [0, 0, -2],
          [0, 0, 0],
        ],
        fov: 58,
        cue: 'word',
      },
      {
        // From high up by a skyscraper: the whole bridge with its lights and the train between the cables.
        t: 3.8,
        eyeIn: 'piece',
        lookIn: 'mid',
        eye: [
          [sMid + half + 34, plan.hs * 30, 44],
          [sMid + half + 26, plan.hs * 26, 40],
        ],
        look: [
          [-8, 0, 0],
          [-4, 0, 0],
        ],
        fov: 52,
      },
    ],
  };
  return {
    film,
    holes,
    update() {},
    dispose() {
      jet.geometry.dispose();
      river?.geometry.dispose();
    },
  };
}

// ---------- the jungle's falls ----------

const MOSS = 0x3f7a34;
const MOSS_DARK = 0x2f5f2a;
const WET_ROCK = 0x5d665a;

const ravinePaint = (_y: number, steep: number, x: number, z: number): number => {
  const n = hash2(Math.floor(x / 3), Math.floor(z / 3), 12);
  if (steep > 0.72) return mixHex(WET_ROCK, 0x4b5449, n);
  return mixHex(MOSS, MOSS_DARK, n);
};

/** A steel arch under the deck, from wall to wall of the ravine, with columns up to the deck. */
function archBridge(piece: Piece, b: GeoBuilder, plan: ValleyPlan): void {
  const r = piece.viaduct!;
  const steel = 0x55665e;
  deck(piece, b, r.s0, r.s1, 0x3c4640, steel);
  const sMid = (r.s0 + r.s1) / 2;
  const half = (r.s1 - r.s0) / 2 - 4;
  const spring = -plan.shape.depth * 0.55;
  const ribs = [DECK_EDGE.left + 1, DECK_EDGE.right - 1];
  const archY = (s: number) => {
    const k = (s - sMid) / half;
    return -1.6 + (spring + 1.6) * k * k;
  };
  const v = new Vector3();
  for (const lat of ribs) {
    let prev: Vector3 | null = null;
    for (let s = sMid - half; s <= sMid + half + 0.01; s += 2.5) {
      const q = at(piece, s, lat, archY(s));
      if (prev) b.rod(prev, q, 0.9, steel);
      prev = q;
    }
  }
  for (let s = sMid - half + 5; s < sMid + half - 4; s += 5) {
    const y = archY(s);
    for (const lat of ribs) if (y < -2.2) b.rod(at(piece, s, lat, y), at(piece, s, lat, -1.3, v), 0.4, steel);
    b.rod(at(piece, s, ribs[0]!, y), at(piece, s, ribs[1]!, y, v), 0.35, steel);
  }
  // Skewbacks: the arch springs from rock in the walls.
  for (const e of [-1, 1]) {
    const p = at(piece, sMid + e * half, (ribs[0]! + ribs[1]!) / 2, spring);
    b.box(5, 4, ribs[1]! - ribs[0]! + 3, WET_ROCK, {
      x: p.x,
      y: p.y - 1,
      z: p.z,
      ry: -piece.path.headingAt(sMid),
    });
  }
}

export function* buildFalls(ctx: MomentCtx): Generator<void, MomentView | null, void> {
  const { piece, b, rng } = ctx;
  const plan = valleyPlan(piece);
  if (!plan || !piece.viaduct) return null;
  const { valley, right, foot, shape, hs } = plan;
  const holes = [valley.build(b, ravinePaint, 10)];
  yield;
  const river = valleyWater(ctx, plan, 4, shape.headFloor - 3);
  yield;
  archBridge(piece, b, plan);
  yield;
  // A cliff of jungle rises behind the head of the ravine: the giant waterfall comes over it.
  const cliffH = 16;
  const head = new Vector3(foot.x, 0, foot.z);
  const back = new Vector3(right[0], 0, right[1]);
  const across = new Vector3(right[1], 0, -right[0]);
  const ridgeC = head.clone().addScaledVector(back, shape.headRim - shape.headFloor + 16);
  buildHill(
    b,
    {
      x: ridgeC.x,
      z: ridgeC.z,
      radius: 30,
      rings: 8,
      sectors: 16,
      height: (x, z) => {
        const along = (x - ridgeC.x) * back.x + (z - ridgeC.z) * back.z;
        const side = (x - ridgeC.x) * across.x + (z - ridgeC.z) * across.z;
        if (along < -14) return 0;
        const k = Math.max(0, 1 - Math.abs(side) / 30) * Math.max(0, 1 - Math.max(0, along) / 30);
        return cliffH * Math.min(1, k * 2.2) + (hash2(Math.round(x / 3), Math.round(z / 3), 5) - 0.5) * 1.5;
      },
    },
    ravinePaint,
  );
  for (let i = 0; i < 14; i++) {
    const p = ridgeC
      .clone()
      .addScaledVector(across, rng.range(-18, 18))
      .addScaledVector(back, rng.range(-6, 14));
    P.placed(b, { x: p.x, z: p.z, y: cliffH - 1, s: rng.range(1, 1.6) }, (bb) => P.jungleTree(bb, rng));
  }
  yield;
  // The giant waterfall: wide, from the cliff's top down past the head's wall into the pool.
  const lip = head.clone().addScaledVector(back, shape.headRim - shape.headFloor + 2);
  lip.y = cliffH - 0.5;
  const fall = fallSheet(lip, new Vector3(foot.x, foot.y, foot.z), across, back.clone().negate(), 24);
  const fallGeo = new BufferGeometry();
  fallGeo.setAttribute('position', new Float32BufferAttribute(fall.pos, 3));
  fallGeo.setAttribute('color', new Float32BufferAttribute(fall.col, 3));
  fallGeo.computeBoundingSphere();
  const fallMesh = new Mesh(fallGeo, WATERFALL_MAT);
  fallMesh.userData.moment = true;
  ctx.group.add(fallMesh);
  ctx.owned.push(ctx.taps.add(fallMesh, 'falls', { radius: 16, motion: 'none', duration: 1.5 }));
  // Spray rising from the pool.
  const sprayMat = SPRAY_MAT;
  const sprayGeo = new SphereGeometry(1, 7, 5);
  ctx.materials.push(sprayGeo);
  const spray: Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const m = new Mesh(sprayGeo, sprayMat);
    m.position
      .copy(foot)
      .addScaledVector(across, (i - 4) * 2.6)
      .addScaledVector(back, -3);
    spray.push(m);
    ctx.group.add(m);
  }
  yield;
  // Behind the curtain: a rock overhang over the line on the far side, the water falling past its edge.
  const t = piece.tunnel;
  let curtain: Mesh | null = null;
  if (t) {
    const wall = outward(hs * 4.2);
    const edge = outward(-hs * 4.4);
    const roofY = TUNNEL_CEILING + 0.5;
    const roof: ProfilePoint[] =
      hs > 0
        ? [
            [wall + 1.5, roofY + 3],
            [edge, roofY + 1.2],
            [edge, roofY],
            [wall + 1.5, roofY],
          ]
        : [
            [edge, roofY + 1.2],
            [wall - 1.5, roofY + 3],
            [wall - 1.5, roofY],
            [edge, roofY],
          ];
    b.triangles(sweep(piece.path, roof, { s0: t.s0, s1: t.s1, step: 2 }), WET_ROCK);
    b.triangles(
      sweep(piece.path, rectProfile(2.4, roofY + 3, wall + hs * 1.2, (roofY + 3) / 2 - 0.2), {
        s0: t.s0 - 2,
        s1: t.s1 + 2,
        step: 2,
      }),
      WET_ROCK,
    );
    // Ferns and moss on top.
    for (let s = t.s0 + 2; s < t.s1; s += 5) {
      const p = at(piece, s, (wall + edge) / 2, roofY + 1.8);
      P.placed(b, { x: p.x, z: p.z, y: p.y }, (bb) => P.fern(bb, rng));
    }
    // The curtain: a sheet of water from the overhang's edge down beside the line.
    const pos: number[] = [];
    const cols: number[] = [];
    for (let s = t.s0 + 1; s < t.s1 - 1; s += 2) {
      const a = at(piece, s, edge - hs * 0.3, roofY);
      const c = at(piece, s + 2, edge - hs * 0.3, roofY);
      const a2 = at(piece, s, edge - hs * 1.4, -0.2);
      const c2 = at(piece, s + 2, edge - hs * 1.4, -0.2);
      pos.push(
        ...a.toArray(),
        ...a2.toArray(),
        ...c.toArray(),
        ...c.toArray(),
        ...a2.toArray(),
        ...c2.toArray(),
      );
      for (let k = 0; k < 6; k++) cols.push(0.84, 0.94, 1);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(cols, 3));
    g.computeBoundingSphere();
    curtain = new Mesh(g, CURTAIN_MAT);
    ctx.group.add(curtain);
  }
  const r = piece.viaduct;
  const sMid = (r.s0 + r.s1) / 2;
  const sCur = t ? (t.s0 + t.s1) / 2 : r.s1 + 20;
  keepCamera(ctx, sCur - 14, hs * -23, 7);
  const film: FilmScript = {
    kind: 'scenic',
    end: 7.6,
    shots: [
      {
        // Down the ravine, level with its rim: the train crossing the arch bridge, the giant waterfall behind it.
        t: 0,
        eyeIn: 'piece',
        lookIn: 'piece',
        eye: [
          [sMid + 6, hs * -62, 5],
          [sMid + 3, hs * -56, 6],
        ],
        look: [
          [sMid, hs * 14, -9],
          [sMid + 1, hs * 14, -7],
        ],
        fov: 60,
        cue: 'word',
      },
      {
        // Outside the curtain: the train passing behind the falling water.
        t: 3.8,
        eyeIn: 'piece',
        lookIn: 'mid',
        eye: [
          [sCur - 20, hs * -24, 3],
          [sCur - 8, hs * -22, 3.4],
        ],
        look: [
          [0, 0, 2],
          [0, 0, 2.4],
        ],
        fov: 50,
        cue: 'roar',
      },
    ],
  };
  return {
    film,
    holes,
    roar: lip.clone().lerp(foot, 0.5),
    update(_dt, time) {
      spray.forEach((m, i) => {
        const k = 1.8 + 0.4 * Math.sin(time * 2.7 + i * 1.3);
        m.scale.set(k * 1.4, k, k * 1.4);
        m.position.y = foot.y + 1 + Math.abs(Math.sin(time * 1.6 + i)) * 1.2;
      });
    },
    dispose() {
      fallGeo.dispose();
      curtain?.geometry.dispose();
      river?.geometry.dispose();
    },
  };
}

/**
 * The landscape preview's film of the canyon: from down on its floor, the train
 * high above on the trestle against the sky; then from up on the rim at the
 * canyon's head, the whole trestle over the depth with the sandstorm behind it.
 */
function canyonFilm(_piece: Piece, plan: ValleyPlan, sMid: number, span: number): FilmScript {
  const hs = plan.hs;
  const floorY = -plan.shape.depth - 2;
  return {
    kind: 'scenic',
    end: 7.6,
    shots: [
      {
        t: 0,
        eyeIn: 'piece',
        lookIn: 'piece',
        eye: [
          [sMid - span * 0.38, hs * -46, floorY + 3],
          [sMid - span * 0.3, hs * -42, floorY + 3.5],
        ],
        look: [
          [sMid - 6, 0, 2],
          [sMid + 2, 0, 2.5],
        ],
        fov: 58,
        cue: 'word',
      },
      {
        t: 3.8,
        eyeIn: 'piece',
        lookIn: 'piece',
        eye: [
          [sMid + span * 0.9, hs * 48, 16],
          [sMid + span * 0.8, hs * 44, 15],
        ],
        look: [
          [sMid - 6, hs * -12, -8],
          [sMid - 10, hs * -16, -7],
        ],
        fov: 54,
        cue: 'storm',
      },
    ],
  };
}
