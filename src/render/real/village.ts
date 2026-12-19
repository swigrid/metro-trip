/*
 * A village by the station in the realistic look (ukážka krajiny): in the
 * mountains chalets with a plastered ground floor on a stone plinth, a
 * wooden upper floor with a balcony, wide slate roofs and a chimney, and a
 * little white church with a tall spire; in the desert flat-roofed adobe
 * houses with their roof beams sticking out, and a water tower for the
 * engines. Every house stands on the land where it is (a plinth takes up a
 * slope), off the line and off everything else on the ground plan.
 */
import { Vector3 } from 'three';
import { PLATFORM_SIDE } from '../../core/doubleTrack';
import type { Piece } from '../../core/path';
import type { Rng } from '../../core/rng';
import type { GeoBuilder } from '../kit';
import * as P from '../props';
import { LAND } from './index';
import { M } from './scenery';

export interface VillageCtx {
  piece: Piece;
  b: GeoBuilder;
  rng: Rng;
  /** May something `r` metres round stand at (x, z)? */
  clear: (x: number, z: number, r: number) => boolean;
  /** It stands there now. */
  block: (x: number, z: number, r: number) => void;
}

const v = new Vector3();

/** The lowest and highest land under a w x d footprint turned by `ry`. */
function landUnder(x: number, z: number, w: number, d: number, ry: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  for (const [a, bb] of [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
    [0, 0],
  ] as const) {
    const y = LAND.heightAt(x + a * c + bb * s, z - a * s + bb * c);
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
  }
  return [lo, hi];
}

/** A gable roof of two slabs over a w x d box whose eaves are at y, ridge along x. */
function gableRoof(
  b: GeoBuilder,
  w: number,
  d: number,
  y: number,
  pitch: number,
  overhang: number,
  colour: number,
): void {
  const half = d / 2 + overhang;
  const len = half / Math.cos(pitch);
  const rise = half * Math.tan(pitch);
  for (const side of [-1, 1])
    b.box(w + overhang * 2, 0.28, len, colour, {
      y: y + rise / 2 + 0.1,
      z: (side * half) / 2,
      rx: side * pitch,
    });
  // The gable ends: two triangles' worth of wall, as a squashed box under the roof.
  b.mat = M.planks;
  for (const side of [-1, 1])
    b.box(0.2, rise * 0.95, d * 0.6, 0x7a5236, { x: (side * w) / 2, y: y + rise * 0.45, sz: 1 });
}

export function chalet(b: GeoBuilder, rng: Rng, foundation: number): number {
  const w = rng.range(8, 11);
  const d = rng.range(7, 9);
  const g = 2.9;
  const u = 2.7;
  b.mat = M.stone;
  b.box(w + 0.3, foundation + 0.6, d + 0.3, 0xcfc6b8, { y: (foundation + 0.6) / 2 - foundation });
  b.mat = M.plaster;
  b.box(w, g, d, 0xf1ece2, { y: 0.6 + g / 2 });
  b.mat = M.planks;
  const wood = rng.pick([0x8a5a3a, 0x7a4c30, 0x9a6a44]);
  b.box(w + 0.1, u, d + 0.1, wood, { y: 0.6 + g + u / 2 });
  // A balcony along the front, its railing of boards.
  b.box(w + 0.6, 0.18, 1.3, wood, { y: 0.6 + g + 0.1, z: d / 2 + 0.6 });
  b.box(w + 0.6, 0.9, 0.08, 0x6a4128, { y: 0.6 + g + 0.65, z: d / 2 + 1.2 });
  for (const sx of [-1, 1])
    b.box(0.08, 0.9, 1.3, 0x6a4128, { x: (sx * (w + 0.6)) / 2, y: 0.6 + g + 0.65, z: d / 2 + 0.6 });
  // Windows with shutters on the front and the sides.
  const shutters = rng.pick([0x2f6b3a, 0x8a2a22, 0x2f4f7a]);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * (w / 3.2);
    for (const [y0, z0] of [
      [0.6 + 1.6, d / 2 + 0.03],
      [0.6 + g + 1.3, d / 2 + 0.06],
    ] as const) {
      b.mat = M.glass;
      b.box(0.9, 1.0, 0.06, 0x1c2630, { x, y: y0, z: z0 });
      b.mat = M.planks;
      for (const sx of [-1, 1]) b.box(0.42, 1.05, 0.05, shutters, { x: x + sx * 0.72, y: y0, z: z0 + 0.02 });
    }
  }
  b.mat = M.slates;
  gableRoof(b, w, d, 0.6 + g + u, 0.48, 1.3, 0x5c5854);
  b.mat = M.stone;
  b.box(0.9, 2.2, 0.9, 0xb9b0a2, { x: w * 0.25, y: 0.6 + g + u + 2.1, z: -d * 0.15 });
  b.mat = 0;
  return Math.max(w, d) / 2 + 1.6;
}

export function church(b: GeoBuilder, foundation: number): number {
  const w = 15;
  const d = 8;
  const h = 7;
  b.mat = M.stone;
  b.box(w + 0.4, foundation + 0.5, d + 0.4, 0xcfc6b8, { y: (foundation + 0.5) / 2 - foundation });
  b.mat = M.plaster;
  b.box(w, h, d, 0xf6f2ea, { y: 0.5 + h / 2 });
  // The apse at the back, the tower at the front.
  b.cyl(d / 2 - 0.3, d / 2 - 0.3, h - 0.6, 0xf6f2ea, { x: w / 2, y: 0.5 + (h - 0.6) / 2 }, 12);
  b.box(4, 17, 4, 0xf6f2ea, { x: -w / 2 - 1.6, y: 0.5 + 8.5 });
  b.mat = M.slates;
  gableRoof(b, w, d, 0.5 + h, 0.62, 0.6, 0x4f4c49);
  b.cone(d / 2 + 0.2, 2.2, 0x4f4c49, { x: w / 2, y: 0.5 + h - 0.6 + 1.1 }, 12);
  // The spire: a tall slate cone over a little copper-green drum, a gilded ball on top.
  b.cyl(1.9, 2.2, 1.2, 0x5f8f7a, { x: -w / 2 - 1.6, y: 0.5 + 17.6 }, 8);
  b.cone(2.0, 9, 0x4a4846, { x: -w / 2 - 1.6, y: 0.5 + 18.2 + 4.5 }, 8);
  b.mat = M.steel;
  b.sphere(0.35, 0xd9b24a, { x: -w / 2 - 1.6, y: 0.5 + 27.6 }, 8, 6);
  // Tall arched windows (dark) and a clock face without numbers on the tower.
  b.mat = M.glass;
  for (let i = 0; i < 4; i++)
    for (const z of [-1, 1])
      b.box(1.1, 2.8, 0.06, 0x1a222c, { x: -w / 2 + 2.5 + i * 3.4, y: 0.5 + 3.8, z: z * (d / 2 + 0.03) });
  b.mat = M.plaster;
  b.cyl(0.9, 0.9, 0.1, 0x2a2a2a, { x: -w / 2 - 1.6, y: 0.5 + 14, z: 2.05, rx: Math.PI / 2 }, 16);
  b.mat = 0;
  return w / 2 + 4;
}

export function adobe(b: GeoBuilder, rng: Rng, foundation: number): number {
  const w = rng.range(6, 9);
  const d = rng.range(5, 7);
  const h = rng.range(3.2, 4.4);
  b.mat = M.adobe;
  const tone = rng.pick([0xe0b082, 0xd8a273, 0xe8bf92]);
  b.box(w, h + foundation, d, tone, { y: (h - foundation) / 2 });
  // A parapet round the flat roof and the roof beams (vigas) sticking out of the walls.
  b.box(w + 0.2, 0.5, d + 0.2, tone, { y: h + 0.25 });
  b.mat = M.planks;
  for (let x = -w / 2 + 0.6; x < w / 2; x += 0.9)
    for (const z of [-1, 1])
      b.cyl(0.09, 0.09, 0.7, 0x6a4a30, { x, y: h - 0.4, z: z * (d / 2 + 0.25), rx: Math.PI / 2 }, 6);
  b.box(1.1, 2.0, 0.08, 0x5a3a24, { x: -w * 0.2, y: 1.0, z: d / 2 + 0.04 });
  b.mat = M.glass;
  b.box(0.8, 0.8, 0.06, 0x1c2630, { x: w * 0.22, y: 1.9, z: d / 2 + 0.03 });
  b.mat = 0;
  return Math.max(w, d) / 2 + 1.2;
}

export function waterTower(b: GeoBuilder, foundation: number): number {
  b.mat = M.steel;
  for (const [x, z] of [
    [-1.6, -1.6],
    [1.6, -1.6],
    [1.6, 1.6],
    [-1.6, 1.6],
  ] as const)
    b.rod(new Vector3(x * 1.2, -foundation, z * 1.2), new Vector3(x, 8, z), 0.25, 0x3a3634);
  b.mat = M.planks;
  b.cyl(2.6, 2.6, 4.2, 0x7a5a3e, { y: 10.1 }, 14);
  b.mat = M.steel;
  for (const y of [8.6, 10.1, 11.6]) b.cyl(2.65, 2.65, 0.12, 0x2e2a28, { y }, 14);
  b.cone(2.9, 1.4, 0x5a3e2a, { y: 12.9 }, 14);
  b.rod(new Vector3(0, 9, 2.4), new Vector3(0, 6, 4.2), 0.18, 0x2e2a28);
  b.mat = 0;
  return 3.5;
}

/** Houses round the station on the platform's side, a few metres up the land. */
export function buildVillage(ctx: VillageCtx, station: number): void {
  const { piece, b, rng } = ctx;
  const desert = piece.spec.world === 'desert';
  const path = piece.path;
  const L = path.length;
  const wanted = desert ? 5 : 7;
  let built = 0;
  let churchBuilt = false;
  for (let attempt = 0; attempt < 70 && built < wanted; attempt++) {
    const s = Math.max(4, Math.min(L - 4, station + rng.range(-55, 55)));
    // Behind the platform, or up the slope across the line where the cameras see them.
    const across = rng.chance(0.5);
    const lat = across ? -PLATFORM_SIDE * rng.range(26, 70) : PLATFORM_SIDE * rng.range(24, 62);
    path.pointAt(s, v);
    const h = path.headingAt(s);
    const x = v.x - Math.sin(h) * lat;
    const z = v.z + Math.cos(h) * lat;
    // Facing the line, a little turned each.
    const ry = -h + rng.range(-0.25, 0.25);
    const isChurch = !desert && !churchBuilt && built >= 2;
    const tower = desert && built === 1;
    const r = isChurch ? 11 : tower ? 4 : desert ? 5.5 : 7;
    if (!ctx.clear(x, z, r)) continue;
    const [lo, hi] = landUnder(x, z, r * 1.6, r * 1.2, ry);
    // Not on a cliff: a plinth takes up at most a storey.
    if (hi - lo > 4.5) continue;
    const foundation = hi - lo + 0.3;
    let rr = 0;
    P.placed(b, { x, z, y: hi, ry: ry + (isChurch ? Math.PI / 2 : 0) }, (bb) => {
      rr = isChurch
        ? church(bb, foundation)
        : tower
          ? waterTower(bb, foundation)
          : desert
            ? adobe(bb, rng, foundation)
            : chalet(bb, rng, foundation);
    });
    ctx.block(x, z, rr);
    if (isChurch) churchBuilt = true;
    built++;
  }
}
