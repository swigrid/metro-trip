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
  b.triangles(sweep(path, rectProfile(DECK_W, 1.1, MID, -0.55), { s0: r.s0 - 3, s1: r.s1 + 3, step: 1.5 }), stone);
  for (const side of [-1, 1])
    b.triangles(
      sweep(path, rectProfile(0.45, 0.85, outward(side * 2.9), 0.25), { s0: r.s0 - 3, s1: r.s1 + 3, step: 1.5 }),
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
      sweep(path, rectProfile(0.08, 1.0, MID + side * (DECK_W / 2), 0.5), { s0: r.s0 - 2, s1: r.s1 + 2, step: 2 }),
      0x6b3a28,
    );
  }
  b.mat = M.planks;
  b.triangles(sweep(path, rectProfile(DECK_W, 0.22, MID, -0.05), { s0: r.s0 - 2, s1: r.s1 + 2, step: 2 }), 0x9a8a78);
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
      at(piece, s + ds * (1 + h * 0.02), lat + Math.sign(lat - MID) * h * 0.08, base - path.heightAt(s), new Vector3());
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
    const lerp = (lat: number, ds: number, k: number, out: Vector3) => out.lerpVectors(foot(lat, ds), head(lat, ds), k);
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

/** The lining inside a tunnel, its portals: stone headwalls with wing walls, and lamps. */
export function buildRealTunnel(piece: Piece, b: GeoBuilder, glow: GeoBuilder): void {
  const r = piece.tunnel;
  if (!r) return;
  const path = piece.path;
  const half = TRACK_GAP / 2 + 3.4;
  const lining: ProfilePoint[] = [
    [MID + half, -0.1],
    [MID + half, 2.7],
    [MID + half - 0.8, 4.9],
    [MID + 1.2 + TRACK_GAP / 2 - 2, TUNNEL_CEILING + 0.1],
    [MID - 1.2 - TRACK_GAP / 2 + 2, TUNNEL_CEILING + 0.1],
    [MID - half + 0.8, 4.9],
    [MID - half, 2.7],
    [MID - half, -0.1],
  ];
  b.mat = M.concrete;
  b.triangles(sweep(path, [...lining].reverse(), { s0: r.s0, s1: r.s1, step: 1.5 }), 0xa8a49c);
  b.mat = M.masonry;
  for (const [s, dir] of [
    [r.s0, -1],
    [r.s1, 1],
  ] as const) {
    const ry = -path.headingAt(s);
    const W = half * 2 + 9;
    const H = TUNNEL_CEILING + 5.6;
    // Its outline follows the rock over the tunnel: high in the middle, lower at its ends.
    const shape = new Shape();
    shape.moveTo(-W / 2, -1.5);
    shape.lineTo(W / 2, -1.5);
    shape.lineTo(W / 2, H - 4.2);
    shape.lineTo(W / 2 - 3.6, H);
    shape.lineTo(-W / 2 + 3.6, H);
    shape.lineTo(-W / 2, H - 4.2);
    shape.closePath();
    // The opening: straight sides, an arched top over both tracks.
    const hw = half + 0.05;
    const spring = 2.9;
    const hole = new Path();
    hole.moveTo(hw, -1.5);
    hole.lineTo(hw, spring);
    hole.quadraticCurveTo(hw, TUNNEL_CEILING + 0.6, 0, TUNNEL_CEILING + 0.6);
    hole.quadraticCurveTo(-hw, TUNNEL_CEILING + 0.6, -hw, spring);
    hole.lineTo(-hw, -1.5);
    hole.closePath();
    shape.holes.push(hole);
    const depth = 1.6;
    const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
    // Its face looks out of the tunnel: shape's x across the line, extruded along it.
    g.rotateY(Math.PI / 2);
    g.translate(dir > 0 ? 0 : -depth, 0, 0);
    const p = at(piece, s + dir * 0.4, MID, 0);
    b.addAt(g, 0xd2ccc2, { x: p.x, y: p.y, z: p.z, ry });
    // A cornice on top and the keystone.
    const c = at(piece, s + dir * 1.0, MID, H + 0.3);
    b.box(2.4, 0.6, W - 6.4, 0xe0dbd2, { x: c.x, y: c.y, z: c.z, ry });
    const k = at(piece, s + dir * 1.2, MID, TUNNEL_CEILING + 0.9);
    b.box(0.6, 1.4, 1.3, 0xebe6de, { x: k.x, y: k.y, z: k.z, ry });
    // Wing walls running back into the cut, lower towards their ends.
    for (const side of [-1, 1]) {
      for (let kk = 0; kk < 3; kk++) {
        const off = dir * (2.5 + kk * 2.6);
        const hgt = (H - 4.2) * (0.95 - kk * 0.26);
        const q = at(piece, s + off, MID + side * (W / 2 - 0.6), hgt / 2 - 1.5);
        b.box(2.8, hgt, 1.2, 0xcfc8bd, { x: q.x, y: q.y, z: q.z, ry });
      }
    }
  }
  b.mat = 0;
  for (let s = r.s0 + 4, k = 0; s < r.s1 - 2; s += 7, k++) {
    const p = at(piece, s, outward((k % 2 ? 1 : -1) * 3.25), 3.1);
    glow.sphere(0.2, 0xffe2a0, { x: p.x, y: p.y, z: p.z }, 6, 4);
  }
}
