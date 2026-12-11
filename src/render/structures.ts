import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { SYSTEM_HEIGHT } from '../core/catenary';
import { outward, PLATFORM_HALF, PLATFORM_SIDE, SECOND_LAT, TRACK_GAP } from '../core/doubleTrack';
import { inRange, type Piece } from '../core/path';
import { Rng } from '../core/rng';
import { ARM_STEP, HORIZON, roadArm } from '../core/roads';
import type { GeoBuilder } from './kit';
import { MAT, paintWater } from './materials';
import { rectProfile, sweep, type ProfilePoint } from './sweep';
import { placed, stationItem } from './props';
import type { RoofShape, StationItem } from '../core/workshop';
import { contactY, depotHall } from './trackView';

export const TUNNEL_CEILING = 5.9;
/** Lateral middle of the double track (between ours and the second track). */
const MID = SECOND_LAT / 2;

/** A cross-section drawn for one track, widened to hold both: its second-track half moves out by the track gap. */
const widen = (profile: readonly ProfilePoint[]): ProfilePoint[] =>
  profile.map(([x, y]) => [outward(x), y] as const);

const v = new Vector3();
function at(piece: Piece, s: number, lateral: number, up: number, out = new Vector3()): Vector3 {
  piece.path.pointAt(s, out);
  const h = piece.path.headingAt(s);
  out.x += -Math.sin(h) * lateral;
  out.z += Math.cos(h) * lateral;
  out.y += up;
  return out;
}

export interface BridgeStyle {
  steel: number;
  pier: number;
}

/** Steel truss bridge over a river, wide enough for both tracks; the overhead lines hang from its portal beams. */
export function buildTrussBridge(piece: Piece, b: GeoBuilder, style: BridgeStyle): void {
  const r = piece.bridge;
  if (!r) return;
  const path = piece.path;
  const len = r.s1 - r.s0;
  // Deck under the ballast.
  b.triangles(
    sweep(path, rectProfile(5.4 + TRACK_GAP, 0.7, MID, -0.4), { s0: r.s0 - 1, s1: r.s1 + 1, step: 1.5 }),
    0x4b525c,
  );
  const top = contactY(piece, r.s0 + len / 2) + SYSTEM_HEIGHT + 0.95;
  const endIn = Math.min(5, len * 0.12);
  const topY = (s: number) => {
    const d = Math.min(s - r.s0, r.s1 - s);
    return d >= endIn ? top : 0.1 + (top - 0.1) * Math.max(0, d / endIn);
  };
  for (const side of [-1, 1]) {
    const lat = outward(side * 2.85);
    b.triangles(sweep(path, rectProfile(0.32, 0.4, lat, 0.05), { s0: r.s0, s1: r.s1, step: 1 }), style.steel);
    b.triangles(
      sweep(path, rectProfile(0.34, 0.34, lat, 0), {
        s0: r.s0 + endIn * 0.02,
        s1: r.s1 - endIn * 0.02,
        step: 0.8,
        offset: (s) => [0, topY(s)],
      }),
      style.steel,
    );
    // Verticals and diagonals of a Pratt truss.
    const panels = Math.max(4, Math.round(len / 3.6));
    for (let i = 0; i <= panels; i++) {
      const s = r.s0 + (len * i) / panels;
      const t = topY(s);
      if (t > 1) b.rod(at(piece, s, lat, 0.1), at(piece, s, lat, t, v), 0.2, style.steel);
      if (i < panels) {
        const s2 = r.s0 + (len * (i + 1)) / panels;
        const up = i < panels / 2;
        const a = at(piece, up ? s : s2, lat, topY(up ? s : s2));
        const c = at(piece, up ? s2 : s, lat, 0.15, v);
        if (a.y - c.y > 0.8) b.rod(a, c, 0.14, style.steel);
      }
    }
  }
  // Portal beams across the top, messenger hangers below them.
  const beams = Math.max(3, Math.round(len / 7));
  for (let i = 0; i <= beams; i++) {
    const s = r.s0 + endIn + ((len - 2 * endIn) * i) / beams;
    const y = topY(s);
    b.rod(at(piece, s, outward(-2.85), y), at(piece, s, outward(2.85), y, v), 0.26, style.steel);
    for (const c of [0, SECOND_LAT])
      b.rod(at(piece, s, c, y), at(piece, s, c, contactY(piece, s) + SYSTEM_HEIGHT * 0.4, v), 0.05, 0x3a3f46);
  }
  // Piers.
  for (const s of [r.s0, r.s0 + len / 2, r.s1]) {
    const p = at(piece, s, MID, 0, v);
    const h = p.y - 0.7;
    if (h > 0.2)
      b.box(2.2, h, 6.2 + TRACK_GAP, style.pier, { x: p.x, y: h / 2, z: p.z, ry: -path.headingAt(s) });
  }
}

export interface RiverResult {
  water: Mesh;
  /** The ground the river and its banks take, as discs (x, z, radius). */
  discs: [number, number, number][];
  /** How each end of the river ends: beyond the horizon, in a pond, or (no room even for a pond) it stops. */
  ends: ['horizon' | 'pond' | 'stops', 'horizon' | 'pond' | 'stops'];
  /** Its middle line (tests). */
  line: [number, number][];
}

/** Out to here (metres either side) the river passes under the bridge, beside its own tracks. */
const UNDER_BRIDGE = 26;
/** Half the width of the river's water and of its banks; a pond's radius (metres). */
const RIVER_HALF = 6.5;
const BANK_HALF = 9.5;
const POND_R = 11;

/**
 * The river under a truss bridge. It flows away on both sides beyond the
 * horizon, bending away from the way ahead like a road (see roadArm), so the
 * bridge always crosses real water. Where something is in its way (another
 * track, a road, a house) it ends in a pond instead of just stopping.
 * `free(x, z, r)` says whether water `r` metres round may lie at (x, z).
 */
export function* buildRiver(
  piece: Piece,
  b: GeoBuilder,
  rng: Rng,
  free: (x: number, z: number, r: number, underBridge?: boolean) => boolean,
  bankColor: number,
  /** Colour of the water (sRGB components of the piece's world). */
  water: { r: number; g: number; b: number },
  /** Is (x, z) beyond the horizon, far from every track? */
  far: (x: number, z: number) => boolean = () => true,
): Generator<void, RiverResult | null, void> {
  const r = piece.bridge;
  if (!r) return null;
  const mid = (r.s0 + r.s1) / 2;
  const c = piece.path.pointAt(mid, new Vector3());
  const h = piece.path.headingAt(mid);
  const WOBBLE = 4;
  const arms: { pts: [number, number][]; end: 'horizon' | 'pond' | 'stops' }[] = [];
  for (const dir of [-1, 1] as const) {
    const a = h + (dir * Math.PI) / 2;
    const arm = roadArm(
      c.x,
      c.z,
      a,
      20,
      HORIZON + 15,
      (x, z, along) => free(x, z, BANK_HALF + WOBBLE, along < UNDER_BRIDGE),
      far,
    );
    // A gentle meander, none under the bridge.
    let wob = 0;
    const pts: [number, number][] = [];
    for (let i = 0; i < arm.points.length; i += 2) {
      const p = arm.points[i]!;
      const q = arm.points[Math.min(arm.points.length - 1, i + 1)]!;
      const along = i * ARM_STEP;
      wob = Math.max(-1, Math.min(1, wob + rng.range(-0.15, 0.15)));
      const k = Math.min(1, Math.max(0, (along - 14) / 40));
      const off = (Math.sin(along * 0.045) * 0.6 + wob * 0.4) * WOBBLE * k;
      const dx = q.x - p.x || Math.cos(a);
      const dz = q.z - p.z || Math.sin(a);
      const l = Math.hypot(dx, dz) || 1;
      pts.push([p.x - (dz / l) * off, p.z + (dx / l) * off]);
    }
    let end: 'horizon' | 'pond' | 'stops' = arm.complete ? 'horizon' : 'pond';
    if (!pts.length) pts.push([c.x, c.z]);
    if (end === 'pond') {
      // Back off until a pond fits at the end (it may lie right beside the bridge).
      while (pts.length > 1 && !free(pts[pts.length - 1]![0], pts[pts.length - 1]![1], POND_R + 3, true))
        pts.pop();
      if (!free(pts[pts.length - 1]![0], pts[pts.length - 1]![1], POND_R + 3, true)) end = 'stops';
    }
    arms.push({ pts, end });
    yield;
  }
  const line: [number, number][] = [...arms[0]!.pts.slice(1).reverse(), ...arms[1]!.pts];
  if (line.length < 2) return null;
  const ribbon = (halfW: number, y: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < line.length - 1; i++) {
      const [x0, z0] = line[i]!;
      const [x1, z1] = line[i + 1]!;
      const dx = x1 - x0;
      const dz = z1 - z0;
      const l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l;
      const nz = dx / l;
      const w0 = halfW * (0.85 + 0.15 * Math.sin(i * 1.3));
      const w1 = halfW * (0.85 + 0.15 * Math.sin((i + 1) * 1.3));
      const a = [x0 + nx * w0, y, z0 + nz * w0];
      const bb = [x0 - nx * w0, y, z0 - nz * w0];
      const cc = [x1 + nx * w1, y, z1 + nz * w1];
      const dd = [x1 - nx * w1, y, z1 - nz * w1];
      out.push(...a, ...cc, ...bb, ...bb, ...cc, ...dd);
    }
    return out;
  };
  b.triangles(ribbon(BANK_HALF, 0.025), bankColor);
  const waterPos = ribbon(RIVER_HALF, 0.06);
  const discs: [number, number, number][] = [];
  for (let i = 0; i < line.length; i += 2) discs.push([line[i]![0], line[i]![1], BANK_HALF]);
  // Ponds where the river cannot flow on (a disc of water in a disc of bank).
  const ends: RiverResult['ends'] = [arms[0]!.end, arms[1]!.end];
  arms.forEach((arm) => {
    if (arm.end !== 'pond') return;
    const [x, z] = arm.pts[arm.pts.length - 1]!;
    b.cyl(POND_R + 2.5, POND_R + 2.5, 0.03, bankColor, { x, y: 0.012, z }, 14);
    const disc = (rad: number, y: number) => {
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2;
        const a1 = ((i + 1) / n) * Math.PI * 2;
        waterPos.push(
          x,
          y,
          z,
          x + Math.cos(a1) * rad,
          y,
          z + Math.sin(a1) * rad,
          x + Math.cos(a0) * rad,
          y,
          z + Math.sin(a0) * rad,
        );
      }
    };
    disc(POND_R, 0.061);
    discs.push([x, z, POND_R + 2.5]);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(waterPos, 3));
  paintWater(g, water);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  // Reeds and stones along the banks, near the bridge (further out the fog has them).
  for (let i = 1; i < line.length - 1; i += 2) {
    const [x, z] = line[i]!;
    if (Math.hypot(x - c.x, z - c.z) > 110) continue;
    for (const s of [-1, 1]) {
      const [x1, z1] = line[i + 1]!;
      const dx = x1 - x;
      const dz = z1 - z;
      const l = Math.hypot(dx, dz) || 1;
      const px = x + (-dz / l) * 7.6 * s;
      const pz = z + (dx / l) * 7.6 * s;
      if (rng.chance(0.5)) b.cone(0.12, 1.3, 0x6f8f3a, { x: px, y: 0.6, z: pz }, 4);
      else b.dodeca(0.4, 0x9a958c, { x: px, y: 0.15, z: pz, sy: 0.6 });
    }
  }
  return { water: new Mesh(g, MAT.water), discs, ends, line };
}

/** The ground the mountain over a tunnel takes, as discs (x, z, radius) along the line. */
export function tunnelShell(piece: Piece): [number, number, number][] {
  const r = piece.tunnel;
  if (!r) return [];
  const out: [number, number, number][] = [];
  for (let s = r.s0 - 2; s <= r.s1 + 2; s += 5) {
    const p = at(piece, s, MID, 0);
    out.push([p.x, p.z, 15]);
  }
  return out;
}

export interface TunnelStyle {
  lining: number;
  rock: number;
  rockDark: number;
  cap: number | null;
  portal: number;
  /** Not a mountain but giant wrapped presents in a row (the Christmas world). */
  present?: boolean;
}

/** Paper and ribbon of the giant presents a tunnel in the Christmas world runs through. */
const GIANT_WRAPS: readonly [number, number][] = [
  [0xd8342b, 0xf2c230],
  [0x1f8a4c, 0xf7f9fb],
  [0x2e86de, 0xf2c230],
  [0x8e44ad, 0xf7f9fb],
];

/** Cross-section of a giant present over both tracks (one track's half, see `widen`). */
const PRESENT_SHELL: readonly ProfilePoint[] = [
  [11.5, -0.2],
  [11.5, 10.5],
  [-11.5, 10.5],
  [-11.5, -0.2],
];

/**
 * The tunnel's outside in the Christmas world: two or three giant presents
 * one after another, each with a ribbon round it, one along its top and a
 * big bow, and smaller presents stacked beside them.
 */
function presentShell(
  piece: Piece,
  b: GeoBuilder,
  rng: Rng,
  r: { s0: number; s1: number },
  peak: (x: number, z: number, r: number) => boolean,
): [number, number][] {
  const path = piece.path;
  const a = r.s0 - 0.6;
  const z = r.s1 + 0.6;
  const n = z - a > 52 ? 3 : 2;
  const first = rng.int(0, GIANT_WRAPS.length - 1);
  const shell = widen(PRESENT_SHELL);
  const ends: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const sa = a + ((z - a) * k) / n;
    const sb = a + ((z - a) * (k + 1)) / n;
    const [paper, ribbon] = GIANT_WRAPS[(first + k) % GIANT_WRAPS.length]!;
    if (k === 0) ends.push([paper, ribbon]);
    if (k === n - 1) ends.push([paper, ribbon]);
    b.triangles(sweep(path, shell, { s0: sa, s1: sb, step: 3 }), paper);
    // The ribbon round its middle and along its top.
    const m = (sa + sb) / 2;
    const band = shell.map(([x, y]) => [x * 1.012 + Math.sign(x) * 0.05, y <= 0 ? y : y + 0.06] as const);
    b.triangles(sweep(path, band, { s0: m - 1.3, s1: m + 1.3, step: 1.3 }), ribbon);
    b.triangles(
      sweep(path, rectProfile(2.6, 0.14, MID, 10.57), { s0: sa + 0.2, s1: sb - 0.2, step: 3 }),
      ribbon,
    );
    // Seams between two presents.
    if (k > 0) {
      const seam = shell.map(([x, y]) => [x * 1.02 + Math.sign(x) * 0.1, y <= 0 ? y : y + 0.12] as const);
      b.triangles(sweep(path, seam, { s0: sa - 0.35, s1: sa + 0.35, step: 0.7 }), 0xf7f9fb);
    }
    // A big bow on top.
    const top = at(piece, m, MID, 10.6);
    const ry = -path.headingAt(m);
    for (const sgn of [-1, 1])
      b.torus(
        2.1,
        0.55,
        ribbon,
        { x: top.x, y: top.y + 1.4, z: top.z, ry: ry + Math.PI / 2, rz: sgn * 0.55 },
        Math.PI * 2,
        6,
        14,
      );
    b.sphere(0.9, ribbon, { x: top.x, y: top.y + 0.6, z: top.z }, 8, 6);
  }
  // Smaller presents stacked beside the big ones (they take the ground like a mountain's peaks).
  for (let i = 0; i < 4; i++) {
    const s = r.s0 + (r.s1 - r.s0) * (0.15 + i * 0.23);
    const side = i % 2 ? 1 : -1;
    const p = at(piece, s, outward(side * rng.range(15, 19)), 0);
    const w = rng.range(4.5, 7);
    if (!peak(p.x, p.z, w * 0.75)) continue;
    const [paper, ribbon] = GIANT_WRAPS[(first + i + 1) % GIANT_WRAPS.length]!;
    const ry = rng.next() * 3;
    const h = w * rng.range(0.7, 1.1);
    placed(b, { x: p.x, z: p.z, ry }, (bb) => {
      bb.box(w, h, w, paper, { y: h / 2 });
      bb.box(w * 1.02, h * 1.01, w * 0.16, ribbon, { y: h / 2 });
      bb.box(w * 0.16, h * 1.01, w * 1.02, ribbon, { y: h / 2 });
      for (const sgn of [-1, 1])
        bb.torus(
          w * 0.17,
          w * 0.05,
          ribbon,
          { x: sgn * w * 0.16, y: h + w * 0.12, rz: sgn * 0.5 },
          Math.PI * 2,
          5,
          10,
        );
    });
  }
  return ends;
}

/** Rock mountain with a lined double-track tunnel, stone portals and lamps inside. */
export function buildTunnel(
  piece: Piece,
  b: GeoBuilder,
  glow: GeoBuilder,
  rng: Rng,
  style: TunnelStyle,
  /** May a peak this big stand here beside the tunnel? (It takes the ground if so.) */
  peak: (x: number, z: number, r: number) => boolean = () => true,
): void {
  const r = piece.tunnel;
  if (!r) return;
  const path = piece.path;
  const lining = widen([
    [3.4, -0.1],
    [3.4, 2.7],
    [2.6, 4.9],
    [1.2, TUNNEL_CEILING + 0.1],
    [-1.2, TUNNEL_CEILING + 0.1],
    [-2.6, 4.9],
    [-3.4, 2.7],
    [-3.4, -0.1],
  ]);
  // Inside faces: the profile is listed clockwise so faces point inwards.
  b.triangles(sweep(path, [...lining].reverse(), { s0: r.s0, s1: r.s1, step: 1.5 }), style.lining);

  // The giant presents' paper and ribbon at the two ends (their end faces are wrapped too).
  const wraps = style.present ? presentShell(piece, b, rng, r, peak) : [];
  const bumps = Array.from({ length: 64 }, () => rng.range(-1, 1));
  const bump = (s: number, k: number) => bumps[(Math.floor(s / 6) * 7 + k * 13) % bumps.length]!;
  const outer = (s: number): ProfilePoint[] => {
    const e = Math.min(s - r.s0, r.s1 - s);
    const swell = Math.min(1, 0.72 + e / 22);
    const pts = widen([
      [13, -0.2],
      [10.5, 4.5],
      [7, 8.8],
      [2.5, 11],
      [-2.5, 11.2],
      [-7, 9],
      [-10.5, 4.6],
      [-13, -0.2],
    ]);
    return pts.map(([x, y], k) => [
      x * (0.75 + 0.25 * swell) + bump(s, k) * 0.9,
      y <= 0 ? y : y * swell + bump(s, k + 3) * 0.8,
    ]);
  };
  if (!style.present)
    b.triangles(sweep(path, [], { s0: r.s0 - 0.6, s1: r.s1 + 0.6, step: 3, profileAt: outer }), style.rock);
  if (style.cap !== null && !style.present) {
    const cap = (s: number): ProfilePoint[] =>
      outer(s)
        .slice(2, 6)
        .map(([x, y]) => [x * 1.02, y + 0.35]);
    b.triangles(sweep(path, [], { s0: r.s0 + 1.5, s1: r.s1 - 1.5, step: 3, profileAt: cap }), style.cap);
  }
  // Peaks beside the tunnel make it read as a mountain.
  for (let i = 0; i < (style.present ? 0 : 4); i++) {
    const s = r.s0 + (r.s1 - r.s0) * (0.15 + i * 0.23);
    const side = i % 2 ? 1 : -1;
    const p = at(piece, s, outward(side * rng.range(13, 20)), 0);
    const hgt = rng.range(14, 24);
    const rad = rng.range(9, 13);
    if (!peak(p.x, p.z, rad)) continue;
    b.cone(
      rad,
      hgt,
      i % 2 ? style.rock : style.rockDark,
      { x: p.x, y: hgt / 2 - 0.5, z: p.z, ry: rng.next() * 3 },
      6,
    );
    if (style.cap !== null)
      b.cone(rad * 0.36, hgt * 0.36, style.cap, { x: p.x, y: hgt * 0.82 - 0.5, z: p.z }, 6);
  }
  // End faces close the gap between the lining and the rock shell.
  for (const [e, s] of [r.s0 - 0.6, r.s1 + 0.6].entries()) {
    const inner = lining.map(([x, y]) => at(piece, s, x, y).toArray());
    const face = style.present ? endFace(widen(PRESENT_SHELL)) : outer(s);
    const out = face.map(([x, y]) => at(piece, s, x, y).toArray());
    const tris: number[] = [];
    for (let k = 0; k < inner.length - 1; k++) {
      tris.push(...inner[k]!, ...out[k]!, ...inner[k + 1]!, ...inner[k + 1]!, ...out[k]!, ...out[k + 1]!);
      tris.push(...inner[k + 1]!, ...out[k]!, ...inner[k]!, ...out[k + 1]!, ...out[k]!, ...inner[k + 1]!);
    }
    const wrap = wraps[e];
    b.triangles(tris, wrap ? wrap[0] : style.portal);
    if (wrap) {
      // The ribbon down the middle of the end face, above the portal, and across it beside it.
      const dir = e === 0 ? -1 : 1;
      const mid = at(piece, s + dir * 0.08, MID, 0);
      const ry = -path.headingAt(s);
      const low = TUNNEL_CEILING + 2.4;
      b.box(0.1, 10.6 - low, 2.6, wrap[1], { x: mid.x, y: mid.y + (10.6 + low) / 2, z: mid.z, ry });
      for (const side of [-1, 1]) {
        const p = at(piece, s + dir * 0.08, outward(side * 9.2), 0);
        b.box(0.1, 2.2, 4.6, wrap[1], { x: p.x, y: p.y + 5.3, z: p.z, ry });
      }
    }
  }
  // Portals.
  for (const [s, dir] of [
    [r.s0, -1],
    [r.s1, 1],
  ] as const) {
    const sp = s + dir * 0.3;
    const ry = -path.headingAt(sp);
    for (const side of [-1, 1]) {
      const p = at(piece, sp, outward(side * 5.6), 0);
      b.box(1.4, 8.2, 4.4, style.portal, { x: p.x, y: p.y + 4.1, z: p.z, ry });
    }
    const p = at(piece, sp, MID, 0);
    b.box(1.4, 2.2, 12.6 + TRACK_GAP, style.portal, { x: p.x, y: p.y + TUNNEL_CEILING + 1.25, z: p.z, ry });
    b.box(1.5, 0.7, 1.6, 0xd8d2c4, { x: p.x, y: p.y + TUNNEL_CEILING + 0.55, z: p.z, ry });
  }
  // Lamps along the walls.
  for (let s = r.s0 + 4, k = 0; s < r.s1 - 2; s += 7, k++) {
    const p = at(piece, s, outward((k % 2 ? 1 : -1) * 3.25), 3.1);
    glow.sphere(0.2, 0xffe2a0, { x: p.x, y: p.y, z: p.z }, 6, 4);
  }
}

/**
 * A present's box outline as eight points matching the lining's eight (see
 * the end faces in buildTunnel): the bottom corners, up the sides and over the top.
 */
function endFace(shell: readonly ProfilePoint[]): ProfilePoint[] {
  const [br, tr, tl, bl] = shell as [ProfilePoint, ProfilePoint, ProfilePoint, ProfilePoint];
  const lerp = (a: ProfilePoint, b: ProfilePoint, t: number): ProfilePoint => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ];
  return [br, lerp(br, tr, 0.45), tr, lerp(tr, tl, 0.4), lerp(tr, tl, 0.6), tl, lerp(bl, tl, 0.45), bl];
}

export const inTunnel = (piece: Piece, s: number, margin = 0): boolean => inRange(piece.tunnel, s, margin);

// ---------- stations ----------

/** Platform top above the formation (just under the car floor). */
export const PLATFORM_Y = 1.02;
const PLATFORM_EDGE = 1.62;
const PLATFORM_WIDTH = 4.6;
/** Along the back of the platform, by the railing (metres from our track): presents land there. */
export const PLATFORM_BACK_M = PLATFORM_EDGE + PLATFORM_WIDTH - 1.0;
export { PLATFORM_HALF };
/** The pictogram sign hangs this far behind the platform's centre (metres). */
const SIGN_BACK = 8.5;

export interface StationStyle {
  platform: number;
  roof: number;
  column: number;
  wall: number;
}

export interface StationInfo {
  /** Side of the platform (1 = right of travel). */
  side: 1 | -1;
  /** Local arc length of the platform centre. */
  centre: number;
  /** World positions where passengers wait. */
  waiting: Vector3[];
  /** Where passengers leave the platform. */
  exit: Vector3;
  /** Where the traveller waits: near the middle of the platform, by the doors the camera shows. */
  travellerAt: Vector3;
}

/**
 * A platform roof's cross-section, `w` wide around `cx` at height `y`: a flat
 * slab, or for the child's own station an arch or a pointed gable.
 */
function roofProfile(shape: RoofShape, w: number, cx: number, y: number): ProfilePoint[] {
  if (shape === 'flat') return rectProfile(w, 0.22, cx, y);
  const hw = w / 2;
  const t = 0.22;
  if (shape === 'peak')
    return [
      [cx + hw + 0.2, y - 0.1],
      [cx, y + 1.4],
      [cx - hw - 0.2, y - 0.1],
      [cx - hw - 0.2, y - 0.1 - t],
      [cx, y + 1.4 - t],
      [cx + hw + 0.2, y - 0.1 - t],
    ];
  const out: ProfilePoint[] = [];
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI;
    out.push([cx + Math.cos(a) * hw, y - 0.1 + Math.sin(a) * 1.1]);
  }
  for (let i = n; i >= 0; i--) {
    const a = (i / n) * Math.PI;
    out.push([cx + Math.cos(a) * (hw - t), y - 0.1 + Math.sin(a) * (1.1 - t)]);
  }
  return out;
}

/** The child's own station (from the workshop): its roof's shape and the things on its platform. */
export interface OwnStation {
  roof: RoofShape;
  items: readonly StationItem[];
}

/** Where the child's things stand, from the platform's centre (metres): clear of the benches and the doors. */
const OWN_SLOTS = [-14.5, 11.5, -17.5, 14.5, -20.5, -6.5];

/** Platform with a roof, benches, lamps and the world's pictogram sign (or the child's own station). */
export function buildStation(
  piece: Piece,
  b: GeoBuilder,
  glow: GeoBuilder,
  style: StationStyle,
  rng: Rng,
  own: OwnStation | null = null,
): StationInfo | null {
  if (piece.stationS === undefined) return null;
  // Away from the second track: a train coming the other way passes behind ours.
  const side = PLATFORM_SIDE;
  const c = piece.stationS;
  const s0 = c - PLATFORM_HALF;
  const s1 = c + PLATFORM_HALF;
  const path = piece.path;
  const inner = side * PLATFORM_EDGE;
  const outer = side * (PLATFORM_EDGE + PLATFORM_WIDTH);
  const prof = (a: number, bb: number, y0: number, y1: number): ProfilePoint[] => {
    const r = Math.max(a, bb);
    const l = Math.min(a, bb);
    return [
      [r, y0],
      [r, y1],
      [l, y1],
      [l, y0],
    ];
  };
  // Platform slab, edge with the yellow safety line, back wall.
  b.triangles(
    sweep(
      path,
      rectProfile(PLATFORM_WIDTH, PLATFORM_Y + 0.15, (inner + outer) / 2, (PLATFORM_Y - 0.15) / 2),
      { s0, s1, step: 2 },
    ),
    style.platform,
  );
  b.triangles(
    sweep(path, rectProfile(0.25, 0.03, side * (PLATFORM_EDGE + 0.35), PLATFORM_Y + 0.01), {
      s0,
      s1,
      step: 2,
    }),
    0xffd23f,
  );
  // See-through railing at the back so the side camera still sees the passengers.
  b.triangles(
    sweep(path, prof(outer - side * 0.05, outer - side * 0.15, PLATFORM_Y + 1.0, PLATFORM_Y + 1.1), {
      s0,
      s1,
      step: 2,
    }),
    style.column,
  );
  for (let s = s0; s <= s1 + 0.01; s += 3) {
    const p = at(piece, s, outer - side * 0.1, PLATFORM_Y);
    b.box(0.08, 1.05, 0.08, style.column, { x: p.x, y: p.y + 0.52, z: p.z });
  }
  // Roof on columns (the child's station: flat, arched or pointed).
  const roofY = PLATFORM_Y + 3.1;
  const roofX = side * (PLATFORM_EDGE + PLATFORM_WIDTH / 2 + 0.2);
  b.triangles(
    sweep(path, roofProfile(own?.roof ?? 'flat', PLATFORM_WIDTH - 0.4, roofX, roofY), {
      s0: c - 15,
      s1: c + 15,
      step: 2,
      closed: own !== null && own.roof !== 'flat',
    }),
    style.roof,
  );
  // The child's things along the back of the platform, facing the track.
  own?.items.forEach((item, i) => {
    const s = c + OWN_SLOTS[i % OWN_SLOTS.length]!;
    const p = at(piece, s, side * (PLATFORM_EDGE + PLATFORM_WIDTH - 0.9), PLATFORM_Y);
    const h = path.headingAt(s);
    // Facing the track: the thing's +x points from the back of the platform to the rails.
    const spot = { x: p.x, y: p.y, z: p.z, ry: Math.atan2(side * Math.cos(h), side * Math.sin(h)) };
    placed(b, spot, (bb) => placed(glow, spot, (gg) => stationItem(bb, gg, item)));
  });
  for (let s = c - 13; s <= c + 13.1; s += 6.5) {
    const p = at(piece, s, side * (PLATFORM_EDGE + PLATFORM_WIDTH - 0.9), 0);
    b.cyl(
      0.12,
      0.12,
      roofY - PLATFORM_Y,
      style.column,
      { x: p.x, y: p.y + (PLATFORM_Y + roofY) / 2, z: p.z },
      6,
    );
    glow.sphere(0.18, 0xfff1c4, { x: p.x, y: p.y + roofY - 0.25, z: p.z }, 6, 4);
  }
  // Benches, away from the middle of the platform so they do not stand in front of the doors the camera shows.
  for (const s of [c - 11, c + 8]) {
    const p = at(piece, s, side * (PLATFORM_EDGE + PLATFORM_WIDTH - 1.0), PLATFORM_Y);
    const ry = -path.headingAt(s);
    b.box(2.2, 0.12, 0.6, 0x8a5a36, { x: p.x, y: p.y + 0.5, z: p.z, ry });
    b.box(2.2, 0.5, 0.1, 0x8a5a36, {
      ...xyzOf(at(piece, s, side * (PLATFORM_EDGE + PLATFORM_WIDTH - 0.75), PLATFORM_Y)),
      y: p.y + 0.85,
      ry,
    });
    b.box(0.1, 0.5, 0.5, 0x3a3f46, { x: p.x, y: p.y + 0.25, z: p.z, ry });
  }
  // Entrance pavilion at the far end.
  const ex = at(piece, s1 - 3, side * (PLATFORM_EDGE + PLATFORM_WIDTH / 2), PLATFORM_Y);
  b.box(4, 3, PLATFORM_WIDTH - 0.6, style.wall, {
    x: ex.x,
    y: ex.y + 1.5,
    z: ex.z,
    ry: -path.headingAt(s1 - 3),
  });
  b.box(4.4, 0.3, PLATFORM_WIDTH, style.roof, {
    x: ex.x,
    y: ex.y + 3.15,
    z: ex.z,
    ry: -path.headingAt(s1 - 3),
  });
  const door = at(piece, s1 - 5.05, side * (PLATFORM_EDGE + PLATFORM_WIDTH / 2), PLATFORM_Y);
  b.box(0.1, 2.2, 1.6, 0x1d2633, { x: door.x, y: door.y + 1.1, z: door.z, ry: -path.headingAt(s1 - 5) });

  const waiting: Vector3[] = [];
  const n = rng.int(4, 7);
  for (let i = 0; i < n; i++) {
    const s = c + rng.range(-9, 9);
    waiting.push(at(piece, s, side * (PLATFORM_EDGE + rng.range(1.3, 2.8)), PLATFORM_Y));
  }
  // The traveller has a generator of its own, so the rest of the station stays as it was.
  const tr = new Rng((piece.spec.seed ^ 0x5eed7) >>> 0);
  // Beside the roof's middle column, not behind it (the camera shows the doors from in front of it).
  const travellerAt = at(piece, c + tr.sign() * tr.range(1.1, 2.0), side * (PLATFORM_EDGE + 1.5), PLATFORM_Y);
  return {
    side,
    centre: c,
    waiting: waiting.filter((p) => p.distanceTo(travellerAt) > 0.9),
    travellerAt,
    exit: at(piece, s1 - 5.6, side * (PLATFORM_EDGE + PLATFORM_WIDTH / 2), PLATFORM_Y),
  };
}

/** Pictogram sign hanging under the station roof, textured with the world's icon. */
export function stationSign(piece: Piece, info: StationInfo, iconSvg: string): Mesh | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#1d2633';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(128, 64, 56, 0, Math.PI * 2);
  g.fill();
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    g.drawImage(img, 128 - 44, 64 - 44, 88, 88);
    tex.needsUpdate = true;
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" '))}`;
  const mat = new MeshBasicMaterial({ map: tex, side: DoubleSide });
  const mesh = new Mesh(new PlaneGeometry(2.6, 1.3), mat);
  // Towards the back of the platform, so it never hangs in front of the doors the camera shows at a stop.
  const p = at(piece, info.centre - SIGN_BACK, info.side * (PLATFORM_EDGE + 1.3), PLATFORM_Y + 2.45);
  mesh.position.copy(p);
  mesh.rotation.y = -piece.path.headingAt(info.centre - SIGN_BACK);
  mesh.userData.dispose = () => {
    mat.dispose();
    tex.dispose();
  };
  return mesh;
}

// ---------- viaducts ----------

export interface ViaductStyle {
  stone: number;
  arch: number;
  parapet: number;
}

/** Arched viaduct: deck, parapets, piers and arches down to the ground. */
export function buildViaduct(piece: Piece, b: GeoBuilder, style: ViaductStyle): void {
  const r = piece.viaduct;
  if (!r) return;
  const path = piece.path;
  // The deck carries both tracks and the overhead line masts on its edges.
  const deckW = 6.6 + TRACK_GAP;
  const deep = deckW / 6;
  b.triangles(
    sweep(path, rectProfile(deckW, 0.9, MID, -0.5), { s0: r.s0 - 2, s1: r.s1 + 2, step: 1.5 }),
    style.stone,
  );
  for (const side of [-1, 1]) {
    b.triangles(
      sweep(path, rectProfile(0.3, 0.7, outward(side * 2.85), 0.2), { s0: r.s0, s1: r.s1, step: 1.5 }),
      style.parapet,
    );
  }
  const span = 11;
  const n = Math.max(2, Math.round((r.s1 - r.s0) / span));
  const step = (r.s1 - r.s0) / n;
  const pierTop = (s: number) => path.heightAt(s) - 0.95;
  for (let i = 0; i <= n; i++) {
    const s = r.s0 + i * step;
    const top = pierTop(s);
    if (top < 0.4) continue;
    const p = at(piece, s, MID, 0, v);
    b.box(2.6, top, deckW - 1.2, style.stone, { x: p.x, y: top / 2, z: p.z, ry: -path.headingAt(s) });
    if (i < n) {
      const sm = s + step / 2;
      const topM = pierTop(sm);
      const rad = step / 2 - 0.9;
      if (topM > rad * 0.9 + 0.8) {
        const m = at(piece, sm, MID, 0, v);
        b.torus(
          rad,
          0.55,
          style.arch,
          { x: m.x, y: topM - rad - 0.1, z: m.z, ry: -path.headingAt(sm), sz: 4.6 * deep },
          Math.PI,
          4,
          12,
        );
        // Fill above the arch up to the deck.
        if (topM - rad > 0.8)
          b.box(step - 1.6, 0.9, deckW - 0.6, style.stone, {
            x: m.x,
            y: topM - 0.4,
            z: m.z,
            ry: -path.headingAt(sm),
          });
      }
    }
  }
}

// ---------- depot ----------

/** Engine shed where the metro goes to sleep at the end of the day. */
export function buildDepot(piece: Piece, b: GeoBuilder, glow: GeoBuilder): void {
  const hallRange = depotHall(piece);
  if (!hallRange) return;
  const path = piece.path;
  const { s0, s1 } = hallRange;
  // A two-track shed: the second track ends in it too.
  const hall = widen([
    [5.5, -0.1],
    [5.5, 7.5],
    [4.2, 9.4],
    [1.6, 10.4],
    [-1.6, 10.4],
    [-4.2, 9.4],
    [-5.5, 7.5],
    [-5.5, -0.1],
  ]);
  b.triangles(sweep(path, [...hall].reverse(), { s0, s1, step: 2 }), 0xc8c0b2);
  const roof = hall.map(([x, y]) => [x * 1.04, y * 1.03 + 0.05] as const);
  b.triangles(sweep(path, roof, { s0, s1, step: 2 }), 0x8a4b3a);
  // Back wall (a fan over the hall profile) with a round window.
  const centre = at(piece, s1, MID, 4).toArray();
  const ring = roof.map(([x, y]) => at(piece, s1, x, y).toArray());
  const tris: number[] = [];
  for (let k = 0; k < ring.length - 1; k++) {
    tris.push(...centre, ...ring[k]!, ...ring[k + 1]!, ...centre, ...ring[k + 1]!, ...ring[k]!);
  }
  b.triangles(tris, 0x9a4b3a);
  const win = at(piece, s1 - 0.15, MID, 7.4);
  glow.cyl(
    1.1,
    1.1,
    0.1,
    0xffe6a8,
    { x: win.x, y: win.y, z: win.z, rz: Math.PI / 2, ry: -path.headingAt(s1) },
    12,
  );
  // Brick frame around the open gate.
  const ry = -path.headingAt(s0);
  for (const side of [-1, 1]) {
    const p = at(piece, s0, outward(side * 5.0), 0);
    b.box(1.2, 10, 1.4, 0x9a4b3a, { x: p.x, y: p.y + 5, z: p.z, ry });
  }
  const top = at(piece, s0, MID, 0);
  b.box(1.2, 1.6, 11.4 + TRACK_GAP, 0x9a4b3a, { x: top.x, y: top.y + 9.4, z: top.z, ry });
  // Lamps under the roof and a buffer stop at the end of each track.
  for (let s = s0 + 4; s < s1 - 2; s += 7) {
    const p = at(piece, s, MID, 9.4);
    glow.sphere(0.35, 0xfff1c4, { x: p.x, y: p.y, z: p.z }, 8, 5);
  }
  for (const c of [0, SECOND_LAT]) {
    const e = at(piece, s1 - 1.2, c, 0);
    b.box(1, 1.2, 3, 0xd8342b, { x: e.x, y: e.y + 0.9, z: e.z, ry: -path.headingAt(s1 - 1.2) });
    b.box(1.02, 0.25, 3.02, 0xf7f9fb, { x: e.x, y: e.y + 1.2, z: e.z, ry: -path.headingAt(s1 - 1.2) });
  }
}

const xyzOf = (p: Vector3) => ({ x: p.x, y: p.y, z: p.z });
