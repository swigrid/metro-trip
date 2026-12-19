/*
 * The mountains' big moment: the line climbs gently round a snowy peak in a
 * loop to the left and crosses over its own track on a stone viaduct (a
 * train coming the other way may pass underneath), then runs down under an
 * avalanche gallery: a roof against the mountainside, open to the valley
 * through arched windows. In the film, snow slides off the slope over its
 * roof just as the train ducks in.
 */
import {
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { outward, SECOND_LAT } from '../../core/doubleTrack';
import type { Piece } from '../../core/path';
import type { SiteMap } from '../../core/site';
import type { FilmCue, FilmScript } from '../film';
import * as P from '../props';
import { rectProfile, sweep, type ProfilePoint } from '../sweep';
import { buildHill, hash2, mixHex } from '../terrain';
import { TUNNEL_CEILING } from '../structures';
import { archViaduct, at, keepCamera, SNOW_MAT, TRACK_KEEP, type MomentCtx, type MomentView } from './common';
import { isReal } from '../real/flags';
import { LAND } from '../real';
import { M } from '../real/scenery';

interface LoopPlan {
  /** Middle of the loop and the radius of the peak's foot inside it. */
  centre: Vector3;
  foot: number;
  /** Where the line crosses over itself: below (first time round) and above (local arc lengths). */
  below: number;
  above: number;
}

const PLANS = new WeakMap<Piece, LoopPlan>();
/** The peak inside the loop: its height and how far inside the inner (second) track its foot stays. */
const PEAK = 54;
const FOOT_IN = 12;

function planLoop(piece: Piece): LoopPlan {
  const cached = PLANS.get(piece);
  if (cached) return cached;
  const path = piece.path;
  // The loop's control points (see scenic.ts: 13 steps of turning after the fifth).
  const pts = piece.spec.points.slice(5, 18);
  const centre = new Vector3();
  for (const p of pts) centre.add(new Vector3(p.x, 0, p.z));
  centre.multiplyScalar(1 / pts.length);
  let r = 0;
  for (const p of pts) r += Math.hypot(p.x - centre.x, p.z - centre.z);
  r /= pts.length;
  let best = { d: Infinity, below: 0, above: 0 };
  const a = new Vector3();
  const b = new Vector3();
  for (let s1 = 0; s1 < path.length * 0.4; s1 += 1)
    for (let s2 = s1 + 150; s2 < path.length; s2 += 1) {
      path.pointAt(s1, a);
      path.pointAt(s2, b);
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d < best.d) best = { d, below: s1, above: s2 };
    }
  const plan = { centre, foot: r - Math.abs(SECOND_LAT) - FOOT_IN, below: best.below, above: best.above };
  PLANS.set(piece, plan);
  return plan;
}

/** The ground the loop takes: all of it, so a junction's other branch keeps off it. */
export function loopCore(piece: Piece): [number, number, number][] {
  const { centre, foot } = planLoop(piece);
  return [[centre.x, centre.z, foot + Math.abs(SECOND_LAT) + FOOT_IN + 8]];
}

/**
 * The realistic land's peak inside the loop (landscape preview): far higher and
 * broader than the line, which runs round it on a ledge cut into its flanks.
 */
export function loopPeak(piece: Piece): { x: number; z: number; radius: number; height: number } {
  const { centre, foot } = planLoop(piece);
  return { x: centre.x, z: centre.z, radius: foot + 100, height: 135 };
}

/** Lay the peak inside the loop on the ground plan (nothing else stands there). */
export function layLoop(piece: Piece, site: SiteMap, owner: number): void {
  const { centre, foot, above } = planLoop(piece);
  site.add(owner, 'relief', centre.x, centre.z, foot);
  // No mast of the line below stands under the viaduct over it (nor one on its deck there).
  for (let s = above - 26; s <= above + 26; s += 4) {
    const p = at(piece, s, SECOND_LAT / 2, 0);
    site.add(owner, 'relief', p.x, p.z, 7);
  }
}

const ROCK = 0x7f8792;
const ROCK_DARK = 0x626a75;
const SNOW = 0xf2f6fb;
const SNOW_SHADE = 0xdfe7f0;

const paintRock = (y: number, steep: number, x: number, z: number): number => {
  const n = hash2(Math.floor(x / 4), Math.floor(z / 4), 3);
  // Snow lies on gentler slopes and everywhere high up.
  if (y > 30 || (steep < 0.5 && y > 6) || (steep < 0.3 && y > 1)) return mixHex(SNOW, SNOW_SHADE, n);
  return mixHex(ROCK, ROCK_DARK, n);
};

export function* buildLoop(ctx: MomentCtx): Generator<void, MomentView | null, void> {
  const { piece, b, rng } = ctx;
  const plan = planLoop(piece);
  const { centre, foot, below, above } = plan;
  const path = piece.path;
  const real = isReal(piece.spec.world);
  // The peak in the loop: ridges running down from it, rough with snow.
  const phase = rng.next() * 6;
  if (!real)
    buildHill(
      b,
      {
        x: centre.x,
        z: centre.z,
        radius: foot,
        rings: 10,
        sectors: 22,
        height: (x, z) => {
          const dx = x - centre.x;
          const dz = z - centre.z;
          const d = Math.hypot(dx, dz) / foot;
          if (d >= 1) return 0;
          const ang = Math.atan2(dz, dx);
          const ridge = 1 + 0.18 * Math.sin(ang * 3 + phase) + 0.08 * Math.sin(ang * 7 + phase * 2);
          const rough = (hash2(Math.round(x / 3), Math.round(z / 3), 11) - 0.5) * 2.4;
          return PEAK * Math.pow(1 - d, 1.35) * ridge + rough * (1 - d);
        },
      },
      paintRock,
    );
  yield;
  // Firs round the peak's foot, inside the loop.
  for (let i = 0; i < (real ? 0 : 26); i++) {
    const a = rng.next() * Math.PI * 2;
    const d = foot * rng.range(0.82, 1.05);
    const x = centre.x + Math.cos(a) * d;
    const z = centre.z + Math.sin(a) * d;
    if (nearOwn(piece, x, z, 7.5)) continue;
    const y = Math.max(0, PEAK * Math.pow(Math.max(0, 1 - d / foot), 1.35) - 0.6);
    P.placed(b, { x, z, y, s: rng.range(0.8, 1.3) }, (bb) => P.firTree(bb, rng, 0x2f6b4a, true));
  }
  yield;
  // The viaduct where the line crosses over itself; no pier on the track below.
  const keepOff = (x: number, z: number) => {
    for (let s = Math.max(0, below - 60); s <= below + 60; s += 2) {
      const p = path.pointAt(s);
      const q = piece.path2.pointAt(piece.path2.length * (s / path.length));
      if (Math.hypot(p.x - x, p.z - z) < TRACK_KEEP || Math.hypot(q.x - x, q.z - z) < TRACK_KEEP) return true;
    }
    return false;
  };
  if (real) b.mat = M.masonry;
  if (piece.viaduct)
    archViaduct(
      piece,
      b,
      piece.viaduct,
      { stone: 0x9a9690, arch: 0x83807a, cap: 0x76736d, truss: 0x5b6470 },
      () => 0,
      keepOff,
      9,
    );
  b.mat = 0;
  yield;
  // The avalanche gallery.
  const gal = piece.tunnel;
  // Soft white puffs of snow (lit a little from within, so they never look like rocks).
  const snowGeo = new IcosahedronGeometry(0.6, 1);
  ctx.materials.push(snowGeo);
  const chunks = new InstancedMesh(snowGeo, SNOW_MAT, 70);
  chunks.visible = false;
  chunks.frustumCulled = false;
  ctx.group.add(chunks);
  const slide: { s: number; delay: number; u0: number; speed: number; size: number }[] = [];
  let avalanche = -1;
  if (gal) {
    const back = outward(-3.6);
    const right = 4.2;
    const roofLow = TUNNEL_CEILING + 0.4;
    // Back wall against the mountain, and the roof sloping out over both tracks.
    b.triangles(
      sweep(path, rectProfile(0.9, roofLow + 0.5, back - 0.45, roofLow / 2 - 0.2), {
        s0: gal.s0,
        s1: gal.s1,
        step: 2,
      }),
      0x9b968c,
    );
    const roof: ProfilePoint[] = [
      [right + 0.9, roofLow + 0.75],
      [back - 0.9, roofLow + 1.45],
      [back - 0.9, roofLow],
      [right + 0.9, roofLow],
    ];
    b.triangles(sweep(path, roof, { s0: gal.s0 - 0.4, s1: gal.s1 + 0.4, step: 2 }), 0x8d887d);
    const snowRoof: ProfilePoint[] = [
      [right + 0.8, roofLow + 1.0],
      [back - 0.9, roofLow + 1.75],
      [back - 0.9, roofLow + 1.4],
      [right + 0.8, roofLow + 0.74],
    ];
    b.triangles(sweep(path, snowRoof, { s0: gal.s0, s1: gal.s1, step: 2 }), SNOW);
    // Columns on the valley side with round arches between them: the windows.
    const n = Math.round((gal.s1 - gal.s0) / 5);
    const w = (gal.s1 - gal.s0) / n;
    for (let i = 0; i <= n; i++) {
      const s = gal.s0 + i * w;
      const p = at(piece, s, right, 0);
      const ry = -path.headingAt(s);
      b.box(1.1, roofLow + 1.6, 1.0, 0x9b968c, { x: p.x, y: p.y + roofLow / 2 - 0.8, z: p.z, ry });
      if (i < n) {
        const m = at(piece, s + w / 2, right, 0);
        const rad = w / 2 - 0.55;
        b.torus(
          rad,
          0.42,
          0x8d887d,
          { x: m.x, y: m.y + roofLow - rad - 0.05, z: m.z, ry, sz: 2.2 },
          Math.PI,
          3,
          10,
        );
        // A parapet at the foot of each window.
        b.box(w - 1.1, 1.0, 0.7, 0x9b968c, { x: m.x, y: m.y + 0.5, z: m.z, ry });
      }
    }
    // The mountainside above the gallery: rock and snow up to a ridge, and down behind it.
    const ridge = (s: number): ProfilePoint[] => {
      const k = Math.floor(s / 6);
      const j = (q: number) => (hash2(k, q, 5) - 0.5) * 2.5;
      return [
        [back - 0.9, roofLow + 1.5],
        [back - 5, roofLow + 6 + j(1)],
        [back - 10, roofLow + 13 + j(2)],
        [back - 15, roofLow + 17 + j(3)],
        [back - 21, roofLow + 14 + j(4)],
        [back - 30, -path.heightAt(s) - 0.5],
      ];
    };
    const ridgePos = sweep(path, [], { s0: gal.s0 - 14, s1: gal.s1 + 10, step: 3, profileAt: ridge });
    const cols: number[] = [];
    for (let i = 0; i < ridgePos.length; i += 9) {
      const y = Math.max(ridgePos[i + 1]!, ridgePos[i + 4]!, ridgePos[i + 7]!);
      const n0 = hash2(Math.floor(ridgePos[i]! / 4), Math.floor(ridgePos[i + 2]! / 4), 9);
      const c = y > 12 && n0 > 0.3 ? mixHex(SNOW, SNOW_SHADE, n0) : mixHex(ROCK, ROCK_DARK, n0);
      cols.push(c, c, c);
    }
    if (!real) b.painted(ridgePos, cols);
    for (let i = 0; i < chunks.count; i++)
      slide.push({
        s: rng.range(gal.s0 - 4, gal.s0 + 30),
        delay: rng.range(0, 1.6),
        u0: rng.range(0, 1),
        speed: rng.range(0.85, 1.25),
        size: rng.range(0.45, 1.05),
      });
  }
  yield;
  // Tap the peak: its word.
  const marker = new Mesh(new SphereGeometry(foot * 0.6, 8, 6), new MeshBasicMaterial({ visible: false }));
  marker.position.set(centre.x, real ? LAND.heightAt(centre.x, centre.z) * 0.4 : PEAK * 0.35, centre.z);
  marker.userData.moment = true;
  ctx.materials.push(marker.geometry, marker.material as MeshBasicMaterial);
  ctx.group.add(marker);
  ctx.owned.push(ctx.taps.add(marker, 'mountain', { radius: foot * 0.6, motion: 'none', duration: 1 }));

  const h = (s: number) => path.heightAt(s);
  const g0 = gal ? gal.s0 : above + 40;
  keepCamera(ctx, below - 30, 17, 6);
  keepCamera(ctx, g0 + 14, 20, 6);
  const film: FilmScript = real
    ? aerialLoopFilm(piece, plan, g0)
    : {
        kind: 'scenic',
        end: 7.6,
        shots: [
          {
            // Low beside the track below, looking up at the viaduct as the train crosses over it.
            t: 0,
            eyeIn: 'piece',
            lookIn: 'piece',
            eye: [
              [below - 34, 18, 2.2],
              [below - 27, 16, 3],
            ],
            look: [
              [below + 2, -2, 7.5],
              [below + 4, -2, 8.5],
            ],
            fov: 58,
            cue: 'word',
          },
          {
            // Out in the valley by the gallery: the train ducks in as snow slides over its roof.
            t: 4.2,
            eyeIn: 'piece',
            lookIn: 'piece',
            eye: [
              [g0 + 16, 21, 3.4 - h(g0 + 16)],
              [g0 + 12, 19, 3.8 - h(g0 + 12)],
            ],
            look: [
              [g0 - 10, 0, 3],
              [g0 + 6, 0, 3.5],
            ],
            fov: 56,
            cue: 'avalanche',
          },
        ],
      };
  if (real) liftFilm(piece, film);
  const m4 = new Matrix4();
  const tmp = new Vector3();
  return {
    film,
    holes: [],
    cue(c: FilmCue) {
      if (c === 'avalanche' && gal) avalanche = 0;
    },
    update(dt) {
      if (avalanche < 0 || !gal) return;
      avalanche += dt;
      chunks.visible = true;
      const back = outward(-3.6);
      const roofLow = TUNNEL_CEILING + 0.4;
      slide.forEach((c, i) => {
        const t = Math.max(0, (avalanche - c.delay) * c.speed);
        // Down the slope (from 12 m back), over the roof, off its edge and down to the ground.
        const startU = back - 8 - c.u0 * 6;
        let u: number;
        let y: number;
        const slopeT = 1.3;
        if (t < slopeT) {
          const k = t / slopeT;
          u = startU + (back - 0.9 - startU) * k * k;
          y = roofLow + 1.5 + (1 - k * k) * (8 + c.u0 * 5);
        } else {
          const t2 = t - slopeT;
          u = back - 0.9 + t2 * 8;
          const edge = 4.2 + 0.9;
          if (u < edge) y = roofLow + 1.45 - ((u - back + 0.9) / (edge - back + 0.9)) * 0.7;
          else {
            const tf = (u - edge) / 8;
            y = roofLow + 0.75 - 4.9 * tf * tf * 3;
          }
        }
        const ground = -h(c.s);
        const hidden = t <= 0 || y < ground - 1;
        at(piece, c.s, u, Math.max(ground, y), tmp);
        const sz = hidden ? 0 : c.size;
        m4.makeScale(sz, sz * 0.8, sz).setPosition(tmp);
        chunks.setMatrixAt(i, m4);
      });
      chunks.instanceMatrix.needsUpdate = true;
      if (avalanche > 6) {
        avalanche = -1;
        chunks.visible = false;
      }
    },
    dispose() {
      chunks.dispose();
    },
  };
}

/** A world spot as the piece's own (arc length, to the right, up from its formation). */
function pieceSpot(piece: Piece, x: number, y: number, z: number): [number, number, number] {
  const q = piece.path.nearest(x, z);
  return [q.s, q.lateral, y - piece.path.heightAt(q.s)];
}

/**
 * The landscape preview's film of the loop: first from high above, the whole
 * spiral round the peak with the train crossing its own track on the viaduct;
 * then from the valley as it ducks into the gallery under the sliding snow.
 */
function aerialLoopFilm(piece: Piece, plan: LoopPlan, g0: number): FilmScript {
  const { centre, below } = plan;
  const bp = piece.path.pointAt(below);
  const dx = bp.x - centre.x;
  const dz = bp.z - centre.z;
  const r = Math.hypot(dx, dz) || 1;
  const out = (k: number, turn: number, y: number) => {
    const a = Math.atan2(dz, dx) + turn;
    return pieceSpot(piece, centre.x + Math.cos(a) * r * k, y, centre.z + Math.sin(a) * r * k);
  };
  const aim = pieceSpot(piece, centre.x + dx * 0.45, 6, centre.z + dz * 0.45);
  const h = (s: number) => piece.path.heightAt(s);
  return {
    kind: 'scenic',
    end: 7.6,
    shots: [
      {
        t: 0,
        eyeIn: 'piece',
        lookIn: 'piece',
        eye: [out(2.6, -0.5, 115), out(2.5, -0.32, 105)],
        look: [aim, [aim[0] + 6, aim[1], aim[2]]],
        fov: 50,
        cue: 'word',
      },
      {
        t: 4.2,
        eyeIn: 'piece',
        lookIn: 'piece',
        eye: [
          [g0 + 18, 24, 4.4 - h(g0 + 18)],
          [g0 + 13, 22, 4.8 - h(g0 + 13)],
        ],
        look: [
          [g0 - 10, 0, 3],
          [g0 + 6, 0, 3.5],
        ],
        fov: 56,
        cue: 'avalanche',
      },
    ],
  };
}

/** Every film spot of a moment kept above the realistic land (a camera never in the rock). */
export function liftFilm(piece: Piece, film: FilmScript): void {
  const p = new Vector3();
  for (const shot of film.shots) {
    if (shot.eyeIn !== 'piece') continue;
    for (const e of shot.eye as unknown as [number, number, number][]) {
      at(piece, e[0], e[1], e[2], p);
      const ground = LAND.heightAt(p.x, p.z);
      if (p.y < ground + 2.5) e[2] += ground + 2.5 - p.y;
    }
  }
}

/** Is (x, z) within `r` of either track of `piece`? */
function nearOwn(piece: Piece, x: number, z: number, r: number): boolean {
  return piece.path.distanceXZ(x, z, 2) < r || piece.path2.distanceXZ(x, z, 2) < r;
}
