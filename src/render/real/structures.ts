/*
 * Built things of the realistic look that have to meet the land: viaducts
 * whose piers go down into the gorge below them (tall stone arches in the
 * mountains, a braced steel trestle in the desert), and tunnel portals, a
 * stone headwall with wing walls set into the rock face the land makes there.
 */
import { CylinderGeometry, ExtrudeGeometry, Path, Shape, Vector3 } from 'three';
import { SECOND_LAT, TRACK_GAP, outward } from '../../core/doubleTrack';
import type { Piece } from '../../core/path';
import type { GeoBuilder } from '../kit';
import { rectProfile, sweep, type ProfilePoint } from '../sweep';
import { TUNNEL_CEILING } from '../structures';
import { LAND } from './index';
import { M } from './scenery';

const MID = SECOND_LAT / 2;
const v = new Vector3();

function at(piece: Piece, s: number, lateral: number, up: number, out = new Vector3()): Vector3 {
  const path = piece.path;
  path.pointAt(s, out);
  const h = path.headingAt(s);
  out.x += -Math.sin(h) * lateral;
  out.z += Math.cos(h) * lateral;
  out.y += up;
  return out;
}

/** The lowest land under a footprint `along` x `across` metres round the line at `s`. */
function groundUnder(piece: Piece, s: number, along: number, across: number): number {
  let y = Infinity;
  for (const ds of [-along / 2, 0, along / 2])
    for (const lat of [-across / 2, 0, across / 2]) {
      const p = at(piece, s + ds, MID + lat, 0, v);
      y = Math.min(y, LAND.heightAt(p.x, p.z));
    }
  return y;
}

/** A box-like frustum `wTop` x `dTop` at its top, `grow` times wider at its foot. */
function frustum(
  b: GeoBuilder,
  colour: number,
  x: number,
  z: number,
  y0: number,
  y1: number,
  along: number,
  across: number,
  grow: number,
  ry: number,
): void {
  const h = y1 - y0;
  if (h <= 0.05) return;
  // A four-sided cylinder turned 45 degrees is a square; scaled, a rectangle.
  const g = new CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * grow, h, 4, 1, false, Math.PI / 4);
  b.addAt(g, colour, { x, y: y0 + h / 2, z, ry, sx: along, sz: across });
}

const DECK_W = 6.6 + TRACK_GAP;

/** Tall stone piers and arches over a gorge (the mountains). */
export function buildStoneViaduct(piece: Piece, b: GeoBuilder): void {
  const r = piece.viaduct;
  if (!r) return;
  const path = piece.path;
  b.mat = M.masonry;
  const stone = 0xd6d0c6;
  b.triangles(
    sweep(path, rectProfile(DECK_W, 1.1, MID, -0.55), { s0: r.s0 - 3, s1: r.s1 + 3, step: 1.5 }),
    stone,
  );
  for (const side of [-1, 1])
    b.triangles(
      sweep(path, rectProfile(0.45, 0.85, outward(side * 2.9), 0.25), {
        s0: r.s0 - 3,
        s1: r.s1 + 3,
        step: 1.5,
      }),
      0xe2ddd4,
    );
  // A cornice along both faces under the parapets.
  for (const side of [-1, 1])
    b.triangles(
      sweep(path, rectProfile(0.4, 0.35, MID + side * (DECK_W / 2 + 0.1), -0.75), {
        s0: r.s0 - 3,
        s1: r.s1 + 3,
        step: 1.5,
      }),
      0xc9c2b6,
    );
  const n = Math.max(3, Math.round((r.s1 - r.s0) / 15));
  const step = (r.s1 - r.s0) / n;
  const deckBottom = (s: number) => path.heightAt(s) - 1.1;
  const pierAlong = 2.8;
  const ground: number[] = [];
  for (let i = 0; i <= n; i++) ground.push(groundUnder(piece, r.s0 + i * step, pierAlong + 2, DECK_W));
  for (let i = 0; i <= n; i++) {
    const s = r.s0 + i * step;
    const top = deckBottom(s);
    const g = ground[i]! - 1.5;
    if (top - g < 0.6) continue;
    const p = at(piece, s, MID, 0, v);
    const ry = -path.headingAt(s);
    // Abutments at the ends are broad; piers taper upwards (wider at the foot, as real ones).
    const end = i === 0 || i === n;
    const h = top - g;
    frustum(b, stone, p.x, p.z, g, top, end ? 6 : pierAlong, DECK_W - 0.6, 1 + Math.min(0.5, h * 0.012), ry);
    // A plinth of bigger blocks at the foot.
    if (!end) frustum(b, 0xc4bdb1, p.x, p.z, g, g + 2.4, pierAlong + 1.2, DECK_W + 0.6, 1.05, ry);
  }
  // Arches between the piers, the walls above them up to the deck.
  for (let i = 0; i < n; i++) {
    const sa = r.s0 + i * step;
    const sm = sa + step / 2;
    const top = deckBottom(sm);
    const rA = step / 2 - pierAlong / 2;
    const spring = top - rA - 1.2;
    const lowest = Math.min(ground[i]!, ground[i + 1]!);
    if (spring - lowest < 1.5) {
      // Too low for an arch: a solid wall down to the land.
      const p = at(piece, sm, MID, 0, v);
      frustum(b, stone, p.x, p.z, lowest - 1, top, step, DECK_W - 0.6, 1, -path.headingAt(sm));
      continue;
    }
    const half = step / 2;
    const shape = new Shape();
    shape.moveTo(-half, spring - 0.6);
    shape.lineTo(half, spring - 0.6);
    shape.lineTo(half, top);
    shape.lineTo(-half, top);
    shape.closePath();
    const hole = new Path();
    hole.moveTo(rA, spring - 0.6);
    hole.lineTo(rA, spring);
    hole.absarc(0, spring, rA, 0, Math.PI, false);
    hole.lineTo(-rA, spring - 0.6);
    hole.closePath();
    shape.holes.push(hole);
    const depth = DECK_W - 0.6;
    const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 });
    g.translate(0, 0, -depth / 2);
    const p = at(piece, sm, MID, 0, v);
    b.addAt(g, stone, { x: p.x, y: p.y - path.heightAt(sm), z: p.z, ry: -path.headingAt(sm) });
    // The arch ring of dressed stones, a little proud of the wall.
    for (const side of [-1, 1]) {
      const ring = new Shape();
      ring.absarc(0, spring, rA + 0.75, 0, Math.PI, false);
      ring.lineTo(-rA, spring);
      ring.absarc(0, spring, rA, Math.PI, 0, true);
      ring.closePath();
      const rg = new ExtrudeGeometry(ring, { depth: 0.25, bevelEnabled: false, curveSegments: 14 });
      rg.translate(0, 0, side > 0 ? depth / 2 : -depth / 2 - 0.25);
      b.addAt(rg, 0xe8e2d8, { x: p.x, y: p.y - path.heightAt(sm), z: p.z, ry: -path.headingAt(sm) });
    }
  }
  b.mat = 0;
}

/** A long braced steel trestle down into a canyon (the desert). */
export function buildSteelTrestle(piece: Piece, b: GeoBuilder): void {
  const r = piece.viaduct;
  if (!r) return;
  const path = piece.path;
  const steel = 0x8a4a32;
  b.mat = M.paint;
  // Two plate girders under the deck, a walkway and railings.
  for (const side of [-1, 1]) {
    b.triangles(
      sweep(path, rectProfile(0.5, 1.9, MID + side * 2.6, -1.6), { s0: r.s0 - 2, s1: r.s1 + 2, step: 2 }),
      steel,
    );
    b.triangles(
      sweep(path, rectProfile(0.08, 1.0, MID + side * (DECK_W / 2), 0.5), {
        s0: r.s0 - 2,
        s1: r.s1 + 2,
        step: 2,
      }),
      0x6b3a28,
    );
  }
  b.mat = M.planks;
  b.triangles(
    sweep(path, rectProfile(DECK_W, 0.22, MID, -0.05), { s0: r.s0 - 2, s1: r.s1 + 2, step: 2 }),
    0x9a8a78,
  );
  b.mat = M.paint;
  let n = Math.max(3, Math.round((r.s1 - r.s0) / 12));
  if (n % 2 === 0) n++;
  const step = (r.s1 - r.s0) / n;
  const legs = [MID - 2.6, MID + 2.6];
  const w = new Vector3();
  for (let i = 0; i <= n; i++) {
    const s = r.s0 + i * step;
    const top = path.heightAt(s) - 2.6;
    const base = groundUnder(piece, s, 5, 7) - 0.8;
    const h = top - base;
    if (h < 1.5) continue;
    const foot = (lat: number, ds: number) =>
      at(
        piece,
        s + ds * (1 + h * 0.02),
        lat + Math.sign(lat - MID) * h * 0.08,
        base - path.heightAt(s),
        new Vector3(),
      );
    const head = (lat: number, ds: number) => at(piece, s + ds, lat, top - path.heightAt(s), new Vector3());
    const corners: [number, number][] = [
      [legs[0]!, -1.8],
      [legs[1]!, -1.8],
      [legs[1]!, 1.8],
      [legs[0]!, 1.8],
    ];
    for (const [lat, ds] of corners) b.rod(foot(lat, ds), head(lat, ds), 0.45, steel);
    // Concrete footings.
    b.mat = M.concrete;
    for (const [lat, ds] of corners) {
      const f = foot(lat, ds);
      b.box(1.4, 1.2, 1.4, 0xb8b0a4, { x: f.x, y: f.y + 0.2, z: f.z });
    }
    b.mat = M.paint;
    const panels = Math.max(1, Math.round(h / 6.5));
    const lerp = (lat: number, ds: number, k: number, out: Vector3) =>
      out.lerpVectors(foot(lat, ds), head(lat, ds), k);
    for (let k = 0; k < panels; k++) {
      const k0 = k / panels;
      const k1 = (k + 1) / panels;
      for (let c = 0; c < 4; c++) {
        const [la, da] = corners[c]!;
        const [lb, db] = corners[(c + 1) % 4]!;
        b.rod(lerp(la, da, k0, v), lerp(lb, db, k1, w), 0.14, steel);
        b.rod(lerp(lb, db, k0, v), lerp(la, da, k1, w), 0.14, steel);
        b.rod(lerp(la, da, k1, v), lerp(lb, db, k1, w), 0.2, steel);
      }
    }
  }
  b.mat = 0;
}

/** The arch of a tunnel's mouth: half its width, where its sides end and its top (metres). */
const MOUTH = { hw: TRACK_GAP / 2 + 3.45, spring: 3.0, top: TUNNEL_CEILING + 0.6 };
/** The circle of that arch: its radius and the height of its centre. */
const ARCH_R = (MOUTH.hw ** 2 + (MOUTH.top - MOUTH.spring) ** 2) / (2 * (MOUTH.top - MOUTH.spring));
const ARCH_C = MOUTH.top - ARCH_R;
const ARCH_A = Math.atan2(MOUTH.spring - ARCH_C, MOUTH.hw);

/** The mouth's outline grown by `grow` metres, as a path (counter-clockwise from the bottom right). */
function mouthPath(target: Path, grow: number, bottom: number): void {
  const hw = MOUTH.hw + grow;
  target.moveTo(hw, bottom);
  target.lineTo(hw, MOUTH.spring);
  target.absarc(0, ARCH_C, ARCH_R + grow, ARCH_A, Math.PI - ARCH_A, false);
  target.lineTo(-hw, bottom);
  target.closePath();
}

/**
 * A tunnel that reads as a tunnel: a dressed-stone portal (a ring of
 * voussoirs round an arched mouth, a big keystone, pilasters and a cornice)
 * set into a high rock face, the mountain rising over it; inside, the lining
 * darkens quickly, so the mouth is a deep black arch; lamps along the walls.
 */
export function buildRealTunnel(piece: Piece, b: GeoBuilder, glow: GeoBuilder): void {
  const r = piece.tunnel;
  if (!r) return;
  const path = piece.path;
  // The lining follows the mouth's arch (its faces look inwards: listed clockwise).
  const arc: ProfilePoint[] = [];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const a = ARCH_A + ((Math.PI - 2 * ARCH_A) * i) / n;
    arc.push([MID + Math.cos(a) * ARCH_R, ARCH_C + Math.sin(a) * ARCH_R]);
  }
  const lining: ProfilePoint[] = [
    [MID + MOUTH.hw, -0.1] as const,
    ...arc,
    [MID - MOUTH.hw, -0.1] as const,
  ].reverse();
  b.mat = M.concrete;
  const L = r.s1 - r.s0;
  // Light only near the mouths, black deep inside.
  const bands: [number, number, number][] = [
    [0, 3, 0x8c877e],
    [3, 8, 0x5c5852],
    [8, 14, 0x3a3835],
  ];
  for (const [a0, a1, c] of bands) {
    b.triangles(sweep(path, lining, { s0: r.s0 + a0, s1: r.s0 + Math.min(a1, L / 2), step: 1 }), c);
    b.triangles(sweep(path, lining, { s0: r.s1 - Math.min(a1, L / 2), s1: r.s1 - a0, step: 1 }), c);
  }
  if (L > 28) b.triangles(sweep(path, lining, { s0: r.s0 + 14, s1: r.s1 - 14, step: 2 }), 0x262523);
  for (const [s, dir] of [
    [r.s0, -1],
    [r.s1, 1],
  ] as const) {
    const ry = -path.headingAt(s);
    const W = MOUTH.hw * 2 + 12;
    const H = MOUTH.top + 6.5;
    // Extruded along the line, its face out of the tunnel (see the transforms below).
    const place = (g: ExtrudeGeometry, depth: number, out: number, colour: number) => {
      g.rotateY(Math.PI / 2);
      g.translate(dir > 0 ? out : -depth - out, 0, 0);
      const p = at(piece, s + dir * 0.4, MID, 0);
      b.addAt(g, colour, { x: p.x, y: p.y, z: p.z, ry });
    };
    b.mat = M.masonry;
    // The headwall: high in the middle, its top following the rock down to both sides.
    const wall = new Shape();
    wall.moveTo(-W / 2, -1.5);
    wall.lineTo(W / 2, -1.5);
    wall.lineTo(W / 2, H - 4.5);
    wall.lineTo(W / 2 - 4, H);
    wall.lineTo(-W / 2 + 4, H);
    wall.lineTo(-W / 2, H - 4.5);
    wall.closePath();
    const hole = new Path();
    mouthPath(hole, 0, -1.5);
    wall.holes.push(hole);
    place(
      new ExtrudeGeometry(wall, { depth: 1.8, bevelEnabled: false, curveSegments: 16 }),
      1.8,
      0,
      0xb9b2a6,
    );
    // The ring of voussoirs and the jambs, in lighter dressed stone, standing proud of the wall.
    const ring = new Shape();
    mouthPath(ring, 1.1, -0.4);
    const inner = new Path();
    mouthPath(inner, 0, -0.4);
    ring.holes.push(inner);
    b.mat = M.stone;
    place(
      new ExtrudeGeometry(ring, { depth: 0.45, bevelEnabled: false, curveSegments: 16 }),
      0.45,
      1.8,
      0xf1ebe0,
    );
    // The joints between the voussoirs: thin dark cuts round the ring.
    for (let k = 1; k < 12; k++) {
      const a = ARCH_A + ((Math.PI - 2 * ARCH_A) * k) / 12;
      const cx = Math.cos(a) * (ARCH_R + 0.55);
      const cy = ARCH_C + Math.sin(a) * (ARCH_R + 0.55);
      const p = at(piece, s + dir * (0.4 + 1.8 + 0.47), MID + cx, cy);
      b.box(0.04, 1.15, 0.08, 0x6d665c, { x: p.x, y: p.y, z: p.z, ry, rx: a - Math.PI / 2 });
    }
    // The keystone, standing out at the top.
    const k = at(piece, s + dir * (0.4 + 1.8 + 0.3), MID, MOUTH.top + 0.5);
    b.box(0.8, 1.7, 1.5, 0xf6f1e8, { x: k.x, y: k.y, z: k.z, ry });
    // Pilasters at both ends of the wall and a cornice over it all.
    b.mat = M.masonry;
    for (const side of [-1, 1]) {
      const q = at(piece, s + dir * (0.4 + 1.8 + 0.25), MID + side * (W / 2 - 0.9), (H - 4.5) / 2 - 1.5);
      b.box(0.5, H - 4.5 + 3, 1.6, 0xd9d2c6, { x: q.x, y: q.y, z: q.z, ry });
    }
    const c = at(piece, s + dir * (0.4 + 1.8 + 0.2), MID, H + 0.25);
    b.box(0.9, 0.6, W - 7.5, 0xe4ded3, { x: c.x, y: c.y, z: c.z, ry });
    const c2 = at(piece, s + dir * (0.4 + 1.8 + 0.2), MID, MOUTH.top + 2.3);
    b.box(0.7, 0.45, MOUTH.hw * 2 + 4, 0xe4ded3, { x: c2.x, y: c2.y, z: c2.z, ry });
    // Wing walls running back into the cutting, stepping down.
    for (const side of [-1, 1]) {
      for (let kk = 0; kk < 3; kk++) {
        const off = dir * (2.6 + kk * 2.7);
        const hgt = (H - 4.5) * (0.95 - kk * 0.27);
        const q = at(piece, s + off, MID + side * (W / 2 - 0.7), hgt / 2 - 1.5);
        b.box(2.9, hgt, 1.3, 0xc9c1b4, { x: q.x, y: q.y, z: q.z, ry });
        const cap = at(piece, s + off, MID + side * (W / 2 - 0.7), hgt - 1.5 + 0.18);
        b.box(3.0, 0.36, 1.5, 0xe0d9cd, { x: cap.x, y: cap.y, z: cap.z, ry });
      }
    }
  }
  b.mat = 0;
  for (let s = r.s0 + 4, k = 0; s < r.s1 - 2; s += 7, k++) {
    const p = at(piece, s, outward((k % 2 ? 1 : -1) * 3.25), 3.1);
    glow.sphere(0.2, 0xffe2a0, { x: p.x, y: p.y, z: p.z }, 6, 4);
  }
}
