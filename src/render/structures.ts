import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { SYSTEM_HEIGHT } from '../core/catenary';
import { inRange, type Piece } from '../core/path';
import type { Rng } from '../core/rng';
import type { GeoBuilder } from './kit';
import { MAT } from './materials';
import { rectProfile, sweep, type ProfilePoint } from './sweep';
import { contactY } from './trackView';

export const TUNNEL_CEILING = 5.9;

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

/** Steel truss bridge over a river; the overhead line hangs from its portal beams. */
export function buildTrussBridge(piece: Piece, b: GeoBuilder, style: BridgeStyle): void {
  const r = piece.bridge;
  if (!r) return;
  const path = piece.path;
  const len = r.s1 - r.s0;
  // Deck under the ballast.
  b.triangles(
    sweep(path, rectProfile(5.4, 0.7, 0, -0.4), { s0: r.s0 - 1, s1: r.s1 + 1, step: 1.5 }),
    0x4b525c,
  );
  const top = contactY(piece, r.s0 + len / 2) + SYSTEM_HEIGHT + 0.95;
  const endIn = Math.min(5, len * 0.12);
  const topY = (s: number) => {
    const d = Math.min(s - r.s0, r.s1 - s);
    return d >= endIn ? top : 0.1 + (top - 0.1) * Math.max(0, d / endIn);
  };
  for (const side of [-1, 1]) {
    const lat = side * 2.85;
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
    b.rod(at(piece, s, -2.85, y), at(piece, s, 2.85, y, v), 0.26, style.steel);
    b.rod(at(piece, s, 0, y), at(piece, s, 0, contactY(piece, s) + SYSTEM_HEIGHT * 0.4, v), 0.05, 0x3a3f46);
  }
  // Piers.
  for (const s of [r.s0, r.s0 + len / 2, r.s1]) {
    const p = path.pointAt(s, v);
    const h = p.y - 0.7;
    if (h > 0.2) b.box(2.2, h, 6.2, style.pier, { x: p.x, y: h / 2, z: p.z, ry: -path.headingAt(s) });
  }
}

export interface RiverResult {
  water: Mesh;
}

/**
 * A meandering river crossing under the middle of the bridge. It stops before
 * reaching any other track (`clear` returns false there).
 */
export function buildRiver(
  piece: Piece,
  b: GeoBuilder,
  rng: Rng,
  clear: (x: number, z: number) => boolean,
  bankColor: number,
): RiverResult | null {
  const r = piece.bridge;
  if (!r) return null;
  const mid = (r.s0 + r.s1) / 2;
  const c = piece.path.pointAt(mid, new Vector3());
  const h = piece.path.headingAt(mid);
  const rx = -Math.sin(h);
  const rz = Math.cos(h);
  const fx = Math.cos(h);
  const fz = Math.sin(h);
  const line: [number, number][] = [];
  for (const dir of [-1, 1]) {
    const pts: [number, number][] = [];
    let wobble = 0;
    for (let d = dir > 0 ? 0 : 4; d <= 120; d += 4) {
      wobble += rng.range(-0.25, 0.25) * (d / 40);
      const along = Math.sin(d * 0.045 + rng.next() * 0.1) * 4 * (d / 60) + wobble;
      const x = c.x + rx * d * dir + fx * along;
      const z = c.z + rz * d * dir + fz * along;
      if (d > 14 && !clear(x, z)) break;
      pts.push([x, z]);
    }
    if (dir < 0) line.push(...pts.reverse());
    else line.push(...pts);
  }
  if (line.length < 3) return null;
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
  b.triangles(ribbon(9.5, 0.025), bankColor);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ribbon(6.5, 0.06), 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  // Reeds and stones along the banks.
  for (let i = 1; i < line.length - 1; i += 2) {
    const [x, z] = line[i]!;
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
  return { water: new Mesh(g, MAT.water) };
}

export interface TunnelStyle {
  lining: number;
  rock: number;
  rockDark: number;
  cap: number | null;
  portal: number;
}

/** Rock mountain with a lined tunnel, stone portals and lamps inside. */
export function buildTunnel(
  piece: Piece,
  b: GeoBuilder,
  glow: GeoBuilder,
  rng: Rng,
  style: TunnelStyle,
): void {
  const r = piece.tunnel;
  if (!r) return;
  const path = piece.path;
  const lining: ProfilePoint[] = [
    [3.4, -0.1],
    [3.4, 2.7],
    [2.6, 4.9],
    [1.2, TUNNEL_CEILING + 0.1],
    [-1.2, TUNNEL_CEILING + 0.1],
    [-2.6, 4.9],
    [-3.4, 2.7],
    [-3.4, -0.1],
  ];
  // Inside faces: the profile is listed clockwise so faces point inwards.
  b.triangles(sweep(path, [...lining].reverse(), { s0: r.s0, s1: r.s1, step: 1.5 }), style.lining);

  const bumps = Array.from({ length: 64 }, () => rng.range(-1, 1));
  const bump = (s: number, k: number) => bumps[(Math.floor(s / 6) * 7 + k * 13) % bumps.length]!;
  const outer = (s: number): ProfilePoint[] => {
    const e = Math.min(s - r.s0, r.s1 - s);
    const swell = Math.min(1, 0.72 + e / 22);
    const pts: ProfilePoint[] = [
      [13, -0.2],
      [10.5, 4.5],
      [7, 8.8],
      [2.5, 11],
      [-2.5, 11.2],
      [-7, 9],
      [-10.5, 4.6],
      [-13, -0.2],
    ];
    return pts.map(([x, y], k) => [
      x * (0.75 + 0.25 * swell) + bump(s, k) * 0.9,
      y <= 0 ? y : y * swell + bump(s, k + 3) * 0.8,
    ]);
  };
  b.triangles(sweep(path, [], { s0: r.s0 - 0.6, s1: r.s1 + 0.6, step: 3, profileAt: outer }), style.rock);
  if (style.cap !== null) {
    const cap = (s: number): ProfilePoint[] =>
      outer(s)
        .slice(2, 6)
        .map(([x, y]) => [x * 1.02, y + 0.35]);
    b.triangles(sweep(path, [], { s0: r.s0 + 1.5, s1: r.s1 - 1.5, step: 3, profileAt: cap }), style.cap);
  }
  // Peaks beside the tunnel make it read as a mountain.
  for (let i = 0; i < 4; i++) {
    const s = r.s0 + (r.s1 - r.s0) * (0.15 + i * 0.23);
    const side = i % 2 ? 1 : -1;
    const p = at(piece, s, side * rng.range(13, 20), 0);
    const hgt = rng.range(14, 24);
    const rad = rng.range(9, 13);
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
  for (const s of [r.s0 - 0.6, r.s1 + 0.6]) {
    const inner = lining.map(([x, y]) => at(piece, s, x, y).toArray());
    const out = outer(s).map(([x, y]) => at(piece, s, x, y).toArray());
    const tris: number[] = [];
    for (let k = 0; k < inner.length - 1; k++) {
      tris.push(...inner[k]!, ...out[k]!, ...inner[k + 1]!, ...inner[k + 1]!, ...out[k]!, ...out[k + 1]!);
      tris.push(...inner[k + 1]!, ...out[k]!, ...inner[k]!, ...out[k + 1]!, ...out[k]!, ...inner[k + 1]!);
    }
    b.triangles(tris, style.portal);
  }
  // Portals.
  for (const [s, dir] of [
    [r.s0, -1],
    [r.s1, 1],
  ] as const) {
    const sp = s + dir * 0.3;
    const ry = -path.headingAt(sp);
    for (const side of [-1, 1]) {
      const p = at(piece, sp, side * 5.6, 0);
      b.box(1.4, 8.2, 4.4, style.portal, { x: p.x, y: p.y + 4.1, z: p.z, ry });
    }
    const p = at(piece, sp, 0, 0);
    b.box(1.4, 2.2, 12.6, style.portal, { x: p.x, y: p.y + TUNNEL_CEILING + 1.25, z: p.z, ry });
    b.box(1.5, 0.7, 1.6, 0xd8d2c4, { x: p.x, y: p.y + TUNNEL_CEILING + 0.55, z: p.z, ry });
  }
  // Lamps along the walls.
  for (let s = r.s0 + 4, k = 0; s < r.s1 - 2; s += 7, k++) {
    const p = at(piece, s, (k % 2 ? 1 : -1) * 3.25, 3.1);
    glow.sphere(0.2, 0xffe2a0, { x: p.x, y: p.y, z: p.z }, 6, 4);
  }
}

export const inTunnel = (piece: Piece, s: number, margin = 0): boolean => inRange(piece.tunnel, s, margin);
