/*
 * Big moments by the water and in the rain:
 *  - the sea: the line climbs gently onto a headland and runs along the top
 *    of a rock cliff over the water, sea stacks below; out on the point a
 *    lighthouse turns its beam into the dusk;
 *  - the harbour: a vertical lift bridge over a canal from the basin to an
 *    inner dock; its span stands high while a ship sails through, and comes
 *    down, its lights turning green, in good time before the train;
 *  - the rain: a great rainbow stands over the line, the rails shine wet and
 *    puddles beside them mirror the rainbow.
 */
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { outward, SECOND_LAT } from '../../core/doubleTrack';
import type { Piece } from '../../core/path';
import type { SiteMap } from '../../core/site';
import { WORLDS } from '../../core/worlds';
import { lighthouseBeamGeo, lighthouseBeamMaterial } from '../decor';
import type { FilmCue, FilmScript } from '../film';
import { GeoBuilder } from '../kit';
import { MAT } from '../materials';
import * as P from '../props';
import { sweep, type ProfilePoint } from '../sweep';
import { hash2, mixHex } from '../terrain';
import { contactY, GAUGE_HALF, RAIL_TOP } from '../trackView';
import { SYSTEM_HEIGHT } from '../../core/catenary';
import {
  at,
  BOW_MAT,
  DECK_EDGE,
  keepCamera,
  PUDDLE_MAT,
  REFLECT_MAT,
  SPRAY_MAT,
  type MomentCtx,
  type MomentView,
} from './common';
import { GeoWater } from './valley';

/** A landmark the child can tap: its word once per moment (see Game.tapThing). */
function landmark(
  ctx: MomentCtx,
  obj: Mesh | Group,
  kind: 'lighthouse' | 'liftBridge' | 'puddle',
  radius: number,
) {
  obj.userData.moment = true;
  const tp = ctx.taps.add(obj, kind, { radius, motion: 'none', duration: 2 });
  ctx.owned.push(tp);
  return tp;
}

// ---------- the sea's cliff ----------

const GRASS = 0x8fae5a;
const ROCK = 0x8a7a68;
const ROCK_DARK = 0x6e6152;

/** The lighthouse's point: how far out on the sea side and where along the piece (control index). */
const POINT_OUT = 21;
const POINT_AT = 9;

/** The water's edge under the cliff, from the line (measured as scenery is). */
export const CLIFF_SEA = 12.5;

export function* buildCliff(ctx: MomentCtx): Generator<void, MomentView | null, void> {
  const { piece, b, rng } = ctx;
  const path = piece.path;
  const side = piece.spec.side;
  const L = path.length;
  // The headland the line runs over: grass falling gently inland, a rock cliff down to the sea.
  const raised: [number, number][] = [];
  let a = -1;
  for (let s = 0; s <= L; s += 1) {
    const up = path.heightAt(s) > 0.15;
    if (up && a < 0) a = s;
    if ((!up || s + 1 > L) && a >= 0) {
      raised.push([Math.max(0, a - 2), Math.min(L, s + 2)]);
      a = -1;
    }
  }
  const profile = (s: number): ProfilePoint[] => {
    const h = path.heightAt(s);
    const k = Math.floor(s / 5);
    const j = (q: number) => (hash2(k, q, 31) - 0.5) * 1.2;
    const pts: ProfilePoint[] = [
      [outward(-side * (6 + h * 7)), -0.3],
      [outward(-side * 7), h - 0.12],
      [outward(-side * 2.6), h - 0.05],
      [outward(side * 2.6), h - 0.05],
      [outward(side * 7.2), h - 0.12],
      [outward(side * (8.6 + j(1))), h * 0.62 + j(2) * 0.6],
      [outward(side * (10.6 + j(3))), h * 0.28],
      [outward(side * CLIFF_SEA), -0.6],
    ];
    // Right to left across the top, as sweep wants.
    return pts.sort((p, q) => q[0] - p[0]);
  };
  for (const [s0, s1] of raised) {
    const pos = sweep(path, [], { s0, s1, step: 2.5, flat: true, profileAt: profile });
    const cols: number[] = [];
    for (let i = 0; i < pos.length; i += 9) {
      // Steep faces are rock, the rest grass.
      const ax = pos[i + 3]! - pos[i]!;
      const ay = pos[i + 4]! - pos[i + 1]!;
      const az = pos[i + 5]! - pos[i + 2]!;
      const bx = pos[i + 6]! - pos[i]!;
      const by = pos[i + 7]! - pos[i + 1]!;
      const bz = pos[i + 8]! - pos[i + 2]!;
      const ny = az * bx - ax * bz;
      const len = Math.hypot(ay * bz - az * by, ny, ax * by - ay * bx) || 1;
      const steep = 1 - Math.abs(ny) / len;
      const n = hash2(Math.floor(pos[i]! / 3), Math.floor(pos[i + 2]! / 3), 2);
      const c = steep > 0.55 ? mixHex(ROCK, ROCK_DARK, n) : mixHex(GRASS, 0x7d9c4c, n);
      cols.push(c, c, c);
    }
    b.painted(pos, cols);
    yield;
  }
  // Sea stacks below the cliff.
  for (let i = 0; i < 5; i++) {
    const s = rng.range(L * 0.25, L * 0.75);
    const p = at(piece, s, outward(side * rng.range(24, 44)), 0);
    const h = rng.range(5, 12);
    const r = rng.range(2.2, 3.6);
    b.cyl(r * 0.7, r, h, i % 2 ? ROCK : ROCK_DARK, { x: p.x, y: h / 2 - 0.5, z: p.z, ry: rng.next() * 3 }, 7);
    b.cone(r * 0.75, 1.4, GRASS, { x: p.x, y: h + 0.1, z: p.z }, 7);
  }
  yield;
  // The point: a rock out in the water, joined to the cliff, with the lighthouse on top.
  const sPt = path.indexToS(POINT_AT);
  const top = path.heightAt(sPt) - 0.2;
  const pt = at(piece, sPt, outward(side * POINT_OUT), 0);
  b.cyl(6.2, 7.6, top + 0.6, ROCK_DARK, { x: pt.x, y: top / 2 - 0.3, z: pt.z }, 9);
  b.cyl(6.3, 6.3, 0.3, GRASS, { x: pt.x, y: top + 0.1, z: pt.z }, 9);
  const neck = at(piece, sPt, outward(side * (CLIFF_SEA + 1.5)), 0);
  b.box(9, top + 0.6, 5, ROCK, {
    x: neck.x,
    y: top / 2 - 0.3,
    z: neck.z,
    ry: -path.headingAt(sPt) + Math.PI / 2,
  });
  const lh = P.makeObject((bb, gl) => P.lighthouseBody(bb, gl));
  lh.scale.setScalar(1.3);
  lh.position.set(pt.x, top, pt.z);
  const beamMat = lighthouseBeamMaterial();
  ctx.materials.push(beamMat);
  const beam = new Mesh(lighthouseBeamGeo(), beamMat);
  beam.position.y = 11;
  beam.scale.set(1.6, 1.2, 1.2);
  lh.add(beam);
  // A glow round the lamp, seen from far off in the dusk.
  const haloMat = SPRAY_MAT.clone();
  haloMat.color.setHex(0xfff1b0);
  const haloGeo = new SphereGeometry(1.3, 10, 8);
  ctx.materials.push(haloMat, haloGeo);
  const halo = new Mesh(haloGeo, haloMat);
  halo.position.y = 11;
  lh.add(halo);
  ctx.group.add(lh);
  landmark(ctx, lh, 'lighthouse', 6);
  const h = (s: number) => path.heightAt(s);
  const film: FilmScript = {
    kind: 'scenic',
    end: 7.6,
    shots: [
      {
        // Out at sea, low over the water: the cliff, the lighthouse and the train running along the top.
        t: 0,
        eyeIn: 'piece',
        lookIn: 'mid',
        eye: [
          [sPt - 44, side * 78, 4 - h(sPt - 44)],
          [sPt - 36, side * 72, 5 - h(sPt - 36)],
        ],
        look: [
          [8, side * 10, -1],
          [10, side * 10, 0],
        ],
        fov: 50,
        cue: 'word',
      },
      {
        // Up by the lamp: its beam sweeping past, the train coming along the cliff below.
        t: 3.8,
        eyeIn: 'piece',
        lookIn: 'mid',
        eye: [
          [sPt + 34, outward(side * (POINT_OUT + 14)), top + 20 - h(sPt + 34)],
          [sPt + 28, outward(side * (POINT_OUT + 12)), top + 18 - h(sPt + 28)],
        ],
        look: [
          [-6, side * 6, 0],
          [-2, side * 6, 1],
        ],
        fov: 54,
        cue: 'foghorn',
      },
    ],
  };
  let bright = 0;
  return {
    film,
    holes: [],
    cue(c: FilmCue) {
      if (c === 'word' || c === 'foghorn') bright = 4;
    },
    update(dt) {
      bright = Math.max(0, bright - dt);
      beam.rotation.y += dt * (0.9 + bright * 0.3);
      beamMat.opacity = 0.3 + Math.min(1, bright) * 0.3;
      haloMat.opacity = 0.3 + 0.1 * Math.sin(beam.rotation.y * 2);
    },
    dispose() {},
  };
}

// ---------- the harbour's lift bridge ----------

/** The canal: its half width, how far inland its dock reaches and that dock's radius. */
const CANAL = 8;
const DOCK_AT = 46;
const DOCK_R = 13;
/** How high the span lifts above the deck's own level, its towers' height. */
const LIFT = 17;
const TOWER = 26;

interface LiftPlan {
  sMid: number;
  /** Unit vector across the line towards the basin, and the dock's middle. */
  out: [number, number];
  dock: Vector3;
}
const LIFTS = new WeakMap<Piece, LiftPlan>();

function liftPlan(piece: Piece): LiftPlan {
  let p = LIFTS.get(piece);
  if (p) return p;
  const r = piece.viaduct!;
  const sMid = (r.s0 + r.s1) / 2;
  const h = piece.path.headingAt(sMid);
  const side = piece.spec.side;
  const out: [number, number] = [-Math.sin(h) * side, Math.cos(h) * side];
  const c = piece.path.pointAt(sMid);
  const dock = new Vector3(c.x - out[0] * (DOCK_AT + 4), 0, c.z - out[1] * (DOCK_AT + 4));
  p = { sMid, out, dock };
  LIFTS.set(piece, p);
  return p;
}

/** The canal and its inner dock (a junction's other branch keeps off it). */
export function liftCore(piece: Piece): [number, number, number][] {
  const { dock } = liftPlan(piece);
  return [[dock.x, dock.z, DOCK_R + 3]];
}

/** Lay the canal and the dock on the ground plan: water, nothing stands there. */
export function layLift(piece: Piece, site: SiteMap, owner: number): void {
  const { sMid, out, dock } = liftPlan(piece);
  const c = piece.path.pointAt(sMid);
  for (let u = -DOCK_AT; u <= 18; u += 6)
    site.add(owner, 'water', c.x + out[0] * u, c.z + out[1] * u, CANAL + 1);
  site.add(owner, 'water', dock.x, dock.z, DOCK_R + 2);
}

/** Room under a lift span (local arc lengths along the canal's crossing): the harbour's decor keeps its quay off it. */
export function liftOpening(piece: Piece): [number, number] | null {
  if (piece.scenic?.id !== 'lift' || !piece.viaduct) return null;
  const { sMid } = liftPlan(piece);
  return [sMid - CANAL - 2, sMid + CANAL + 2];
}

export function* buildLift(ctx: MomentCtx): Generator<void, MomentView | null, void> {
  const { piece, b, rng } = ctx;
  if (!piece.viaduct) return null;
  const path = piece.path;
  const { sMid, out, dock } = liftPlan(piece);
  const side = piece.spec.side;
  const r = piece.viaduct;
  const c = path.pointAt(sMid);
  const heading = path.headingAt(sMid);
  // The canal from under the line out to the basin, and in to its dock.
  const water = new GeoWater();
  const line: [number, number][] = [];
  for (let u = 30; u >= -DOCK_AT; u -= 4) line.push([c.x + out[0] * u, c.z + out[1] * u]);
  water.ribbon(line, CANAL, 0.07);
  water.disc(dock.x, dock.z, DOCK_R, 0.071, 20);
  const canal = water.mesh(WORLDS[piece.spec.world].env.water);
  ctx.group.add(canal);
  // Quay walls along it and round the dock, with bollards.
  for (const e of [-1, 1]) {
    for (let u = -DOCK_AT + DOCK_R; u <= 12; u += 4) {
      const x = c.x + out[0] * u + out[1] * e * (CANAL + 0.4);
      const z = c.z + out[1] * u - out[0] * e * (CANAL + 0.4);
      // Not on the line itself.
      if (Math.abs(u) < 9) continue;
      b.box(4.1, 0.5, 0.8, 0x9aa1a8, { x, y: 0.12, z, ry: -Math.atan2(out[1], out[0]) });
    }
  }
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    const x = dock.x + Math.cos(a) * (DOCK_R + 0.4);
    const z = dock.z + Math.sin(a) * (DOCK_R + 0.4);
    const toLine = (x - c.x) * out[0] + (z - c.z) * out[1];
    if (toLine > -DOCK_AT + DOCK_R - 2) continue;
    b.box(4.6, 0.5, 0.8, 0x9aa1a8, { x, y: 0.12, z, ry: -a + Math.PI / 2 });
  }
  yield;
  // The two towers, one at each end of the span, over both tracks.
  const legs = [DECK_EDGE.left - 1.2, DECK_EDGE.right + 1.2];
  const steel = 0x3f6a8a;
  const v = new Vector3();
  const lights: Mesh[] = [];
  const lightMat = new MeshBasicMaterial({ color: 0xff3b30 });
  const lightGeo = new SphereGeometry(0.5, 8, 6);
  ctx.materials.push(lightMat, lightGeo);
  const weights: Mesh[] = [];
  for (const s of [r.s0 - 0.6, r.s1 + 0.6]) {
    const ry = -path.headingAt(s);
    for (const lat of legs) {
      const p = at(piece, s, lat, 0);
      b.box(1.4, TOWER, 1.4, steel, { x: p.x, y: TOWER / 2, z: p.z, ry });
      b.box(2.6, 0.8, 2.6, 0x8d949c, { x: p.x, y: 0.4, z: p.z, ry });
      // A sheave on top for the ropes.
      b.cyl(1.3, 1.3, 0.5, 0x2b2f36, { x: p.x, y: TOWER + 0.6, z: p.z, rz: Math.PI / 2, ry }, 12);
      const l = new Mesh(lightGeo, lightMat);
      l.position.set(p.x, TOWER + 1.6, p.z);
      lights.push(l);
      ctx.group.add(l);
    }
    for (const y of [TOWER - 0.4, TOWER * 0.62])
      b.rod(at(piece, s, legs[0]!, y), at(piece, s, legs[1]!, y, v), 0.9, steel);
    // Diagonals in the towers' sides.
    for (const lat of legs) {
      const a0 = at(piece, s, lat, 2);
      b.rod(a0, at(piece, s, lat, TOWER * 0.6, v), 0.25, steel);
    }
  }
  // Counterweights hanging inside the towers (they go down as the span goes up).
  const cwGeo = new GeoBuilder();
  cwGeo.box(1.1, 3.2, 1.1, 0x5d6670);
  const cw = cwGeo.build()!;
  ctx.materials.push(cw);
  for (const s of [r.s0 - 0.6, r.s1 + 0.6])
    for (const lat of legs) {
      const p = at(piece, s, lat + Math.sign(lat - legs[0]! - 0.1) * 1.3, 0);
      const m = new Mesh(cw, MAT.scenery);
      m.position.set(p.x, TOWER - 3, p.z);
      weights.push(m);
      ctx.group.add(m);
    }
  yield;
  // The span: a deck with both tracks' rails, sleepers and wires, that goes up and down as one.
  const span = new Group();
  const sb = new GeoBuilder();
  const origin = at(piece, sMid, 0, 0);
  const local = (s: number, lat: number, up: number) => at(piece, s, lat, up).sub(origin);
  const deckW = DECK_EDGE.right - DECK_EDGE.left;
  const dm = (DECK_EDGE.right + DECK_EDGE.left) / 2;
  const len = r.s1 - r.s0;
  const ry = -heading;
  const ctr = local(sMid, dm, -0.6);
  sb.box(len, 1.1, deckW, 0x4d5560, { x: ctr.x, y: ctr.y, z: ctr.z, ry });
  for (const lat of [DECK_EDGE.left + 0.2, DECK_EDGE.right - 0.2]) {
    const q = local(sMid, lat, 1.4);
    sb.box(len, 2.6, 0.3, steel, { x: q.x, y: q.y, z: q.z, ry });
  }
  for (const tr of [0, SECOND_LAT]) {
    for (const e of [-1, 1]) {
      const q = local(sMid, tr + e * GAUGE_HALF, RAIL_TOP - 0.06);
      sb.box(len, 0.12, 0.13, 0xc9d0d8, { x: q.x, y: q.y, z: q.z, ry });
    }
    for (let s = r.s0 + 0.3; s < r.s1; s += 0.62) {
      const q = local(s, tr, 0.29);
      sb.box(0.26, 0.14, 2.6, 0x7a6a58, { x: q.x, y: q.y, z: q.z, ry });
    }
    // Its piece of contact wire and messenger, hung from portal beams at its ends.
    const cy = contactY(piece, sMid);
    for (const [y, t] of [
      [cy, 0.07],
      [cy + SYSTEM_HEIGHT, 0.06],
    ] as const) {
      const q = local(sMid, tr, y);
      sb.box(len + 0.6, t, t, 0x2b2622, { x: q.x, y: q.y, z: q.z, ry });
    }
  }
  for (const s of [r.s0 + 0.4, r.s1 - 0.4]) {
    const a0 = local(s, DECK_EDGE.left + 0.2, contactY(piece, s) + SYSTEM_HEIGHT + 0.5);
    const a1 = local(s, DECK_EDGE.right - 0.2, contactY(piece, s) + SYSTEM_HEIGHT + 0.5);
    sb.rod(a0, a1, 0.3, steel);
    for (const lat of [DECK_EDGE.left + 0.2, DECK_EDGE.right - 0.2])
      sb.rod(local(s, lat, 0.5), local(s, lat, contactY(piece, s) + SYSTEM_HEIGHT + 0.5), 0.3, steel);
  }
  const spanGeo = sb.build()!;
  const spanMesh = new Mesh(spanGeo, MAT.scenery);
  spanMesh.castShadow = true;
  span.add(spanMesh);
  span.position.copy(origin);
  ctx.group.add(span);
  landmark(ctx, spanMesh, 'liftBridge', 10);
  yield;
  // The ship: it waits in the dock and sails out under the raised span to the basin.
  const ship = P.makeObject((bb) => P.ship(bb, rng));
  ship.scale.setScalar(0.85);
  ctx.group.add(ship);
  ctx.owned.push(ctx.taps.add(ship, 'ship', { radius: 5, motion: 'none', duration: 1.5 }));
  const shipAt = (u: number) => {
    ship.position.set(c.x + out[0] * u, 0.08, c.z + out[1] * u);
    ship.rotation.y = -Math.atan2(out[1], out[0]);
  };
  shipAt(-DOCK_AT);
  keepCamera(ctx, sMid - 44, -side * 38, 7);
  keepCamera(ctx, sMid + 15, -side * 15.5, 6);
  /**
   * The span lies down. As the train comes within `RISE_AT` of it, it goes up
   * for the ship (only if no train coming the other way will reach it
   * meanwhile, else the ship waits), the ship sails out under it, and the
   * span comes down again, locked `LOCKED_AT` before the train. Everything
   * goes by how far the train still is, so it is always down in time.
   */
  const RISE_AT = 182;
  const UP_AT = 166;
  const LOWER_AT = 112;
  const LOCKED_AT = 76;
  const lift = { s: sMid, allowed: true, busy: false };
  let state: 'down' | 'cycle' | 'done' = 'down';
  let sailed = false;
  const film: FilmScript = {
    kind: 'scenic',
    end: 7.6,
    shots: [
      {
        // On the quay by the canal: the ship slides out under the raised span.
        t: 0,
        eyeIn: 'piece',
        lookIn: 'piece',
        eye: [
          [sMid - 46, -side * 40, 4],
          [sMid - 42, -side * 37, 4.6],
        ],
        look: [
          [sMid, side * 2, 9],
          [sMid + 2, side * 8, 8],
        ],
        fov: 54,
        cue: 'word',
      },
      {
        // Past the bridge, looking back: the span comes down, its lights turn green, the train comes.
        t: 3.8,
        eyeIn: 'piece',
        lookIn: 'piece',
        eye: [
          [sMid + 16, -side * 16, 5],
          [sMid + 14, -side * 15, 4.6],
        ],
        look: [
          [sMid - 30, 0, 4],
          [sMid - 40, 0, 2.5],
        ],
        fov: 52,
        cue: 'bell',
      },
    ],
  };
  const smooth = (a: number, b: number, d: number) => {
    const k = Math.min(1, Math.max(0, (a - d) / (a - b)));
    return k * k * (3 - 2 * k);
  };
  return {
    film,
    holes: [],
    lift,
    update(_dt, time, front) {
      const d = front === null ? Infinity : sMid - front;
      if (state === 'down' && d <= RISE_AT && d > LOCKED_AT) state = lift.allowed ? 'cycle' : 'done';
      if (state === 'cycle' && d <= LOCKED_AT) {
        state = 'done';
        sailed = true;
      }
      let up = 0;
      // In the dock, or out in the basin once it has sailed.
      let u = sailed ? 34 : -DOCK_AT;
      if (state === 'cycle') {
        up = smooth(RISE_AT, UP_AT, d) * (1 - smooth(LOWER_AT, LOCKED_AT, d));
        // Out of the dock under the span, and away into the basin.
        u = -DOCK_AT + smooth(UP_AT - 4, LOWER_AT + 2, d) * (DOCK_AT + 34);
      }
      lift.busy = state === 'cycle';
      shipAt(u);
      ship.position.y = 0.08 + Math.sin(time * 1.3) * 0.06;
      span.position.y = origin.y + up * LIFT;
      for (const w of weights) w.position.y = TOWER - 3 - up * LIFT * 0.9;
      lightMat.color.setHex(up < 0.01 ? 0x34c759 : 0xff3b30);
    },
    dispose() {
      canal.geometry.dispose();
      spanGeo.dispose();
    },
  };
}

// ---------- the rain's rainbow ----------

const BANDS = [0xff3b30, 0xff9500, 0xffcc00, 0x34c759, 0x32ade6, 0x3f51b5, 0x8e44ad];

/** A rainbow's bands as triangles round a half circle of radius `r`, `w` wide per band (in a plane). */
function rainbowArc(r: number, w: number, seg: number): { pos: number[]; col: number[] } {
  const pos: number[] = [];
  const col: number[] = [];
  BANDS.forEach((hex, k) => {
    const r0 = r - k * w;
    const r1 = r0 - w;
    const c = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI;
      const a1 = ((i + 1) / seg) * Math.PI;
      const p = (a: number, rr: number) => [Math.cos(a) * rr, Math.sin(a) * rr, 0];
      pos.push(...p(a0, r0), ...p(a1, r0), ...p(a0, r1), ...p(a0, r1), ...p(a1, r0), ...p(a1, r1));
      for (let q = 0; q < 6; q++) col.push(c[0]!, c[1]!, c[2]!);
    }
  });
  return { pos, col };
}

export function* buildArch(ctx: MomentCtx): Generator<void, MomentView | null, void> {
  const { piece, rng } = ctx;
  const path = piece.path;
  const sArch = path.indexToS(8);
  const R = 44;
  // The rainbow, standing over the line across it.
  const arc = rainbowArc(R, 2, 32);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(arc.pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(arc.col, 3));
  g.computeBoundingSphere();
  const bow = new Mesh(g, BOW_MAT);
  const c = path.pointAt(sArch);
  bow.position.set(c.x, -3, c.z);
  bow.rotation.y = -path.headingAt(sArch) + Math.PI / 2;
  ctx.group.add(bow);
  yield;
  // Puddles beside the line, each with the rainbow mirrored in it and rings from the rain.
  const puddleMat = PUDDLE_MAT;
  const reflectMat = REFLECT_MAT;
  const ringMat = SPRAY_MAT;
  const ringGeo = new TorusGeometry(1, 0.04, 3, 18);
  const discGeo = new SphereGeometry(1, 16, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  const small = rainbowArc(1.4, 0.12, 12);
  const smallGeo = new BufferGeometry();
  smallGeo.setAttribute('position', new Float32BufferAttribute(small.pos, 3));
  smallGeo.setAttribute('color', new Float32BufferAttribute(small.col, 3));
  ctx.materials.push(ringGeo, discGeo, smallGeo);
  const rings: { m: Mesh; at: Vector3; r: number; t: number }[] = [];
  const puddles: Vector3[] = [];
  keepCamera(ctx, sArch + 59, 7, 3);
  for (let i = 0; i < 12; i++) {
    // The first one just in front of the film's camera, the rest beside the line round the rainbow.
    const s = i === 0 ? sArch + 50 : sArch + rng.range(-46, 30);
    const lat = i === 0 ? 7.5 : rng.sign() * rng.range(5.5, 16);
    const p = at(piece, s, outward(lat), 0);
    const r = rng.range(1.4, 3.2);
    if (!ctx.site.free(p.x, p.z, r * 1.4) || !ctx.offOtherTracks(p.x, p.z, r + 4)) continue;
    const disc = new Mesh(discGeo, puddleMat);
    disc.scale.set(r * 1.4, 0.02, r);
    disc.position.set(p.x, 0.02, p.z);
    disc.rotation.y = rng.next() * 3;
    ctx.group.add(disc);
    // The rainbow mirrored: flat on the water, its bow towards the line.
    const refl = new Mesh(smallGeo, reflectMat);
    refl.position.set(p.x, 0.045, p.z);
    refl.rotation.set(-Math.PI / 2, 0, path.headingAt(s));
    refl.scale.setScalar(r * 0.7);
    ctx.group.add(refl);
    ctx.block(p.x, p.z, r * 1.3, 'prop');
    puddles.push(p);
    if (puddles.length === 1) landmark(ctx, disc, 'puddle', r * 1.6);
    for (let k = 0; k < 2; k++) {
      const m = new Mesh(ringGeo, ringMat);
      m.rotation.x = Math.PI / 2;
      ctx.group.add(m);
      rings.push({ m, at: p, r, t: rng.next() * 2 });
    }
  }
  yield;
  const film: FilmScript = {
    kind: 'scenic',
    end: 7.6,
    shots: [
      {
        // Low by a puddle past the rainbow, looking back: the train coming on under the bow.
        t: 0,
        eyeIn: 'piece',
        lookIn: 'piece',
        eye: [
          [sArch + 62, 7, 1.1],
          [sArch + 56, 6.5, 1.4],
        ],
        look: [
          [sArch - 6, -2, 15],
          [sArch - 2, -2, 16],
        ],
        fov: 62,
        cue: 'word',
      },
      {
        // High behind the train: it runs on under the rainbow.
        t: 3.8,
        eyeIn: 'train',
        lookIn: 'train',
        eye: [
          [-36, 8, 15],
          [-24, 6, 12],
        ],
        look: [
          [26, 0, 5],
          [36, 0, 7],
        ],
        fov: 58,
      },
    ],
  };
  return {
    film,
    holes: [],
    wetRails: true,
    update(dt) {
      for (const r of rings) {
        r.t += dt;
        const k = (r.t % 1.6) / 1.6;
        r.m.position.set(
          r.at.x + Math.sin(r.t * 7) * r.r * 0.3,
          0.05,
          r.at.z + Math.cos(r.t * 5) * r.r * 0.3,
        );
        r.m.scale.setScalar(0.2 + k * r.r * 0.6);
      }
    },
    dispose() {
      g.dispose();
    },
  };
}
