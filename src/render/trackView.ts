import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Mesh,
  Object3D,
  Vector3,
} from 'three';
import {
  messengerOffsetAt,
  sectionInsulators,
  spanLayout,
  staggerAt,
  supportPositions,
  wireHeightAt,
  wireSpan,
} from '../core/catenary';
import { PLATFORM_HALF, PLATFORM_SIDE, SECOND_LAT, SECOND_SIDE } from '../core/doubleTrack';
import { inRange, type Piece } from '../core/path';
import type { GeoBuilder } from './kit';
import { MAT } from './materials';
import { rectProfile, sweep, wireProfile, type ProfilePoint } from './sweep';

/** Rail head height above the formation (path) level. */
export const RAIL_TOP = 0.46;
export const GAUGE_HALF = 0.72;
/** A mast stands this far from the centre of the track next to it (metres). */
const MAST_OFFSET = 3.0;
/** Both tracks, as lateral offsets from ours: ours and the second one. */
const TRACKS = [0, SECOND_LAT] as const;
/** The second track's rails are merged into the scenery (they never light up at a junction). */
const RAIL2_COLOR = 0xb9c1cb;

const sleeperGeo = new BoxGeometry(0.26, 0.14, 2.6);
sleeperGeo.userData.shared = true;

const STEEL = 0x6c7582;
const POLE = 0x8d949c;
const INSULATOR = 0x8a3b26;
const CLAMP = 0x3a3f46;

export interface TrackMeshes {
  rails: Mesh;
  sleepers: InstancedMesh;
}

/** Extent of the depot hall around the depot stop (local arc lengths). */
export const depotHall = (piece: Piece): { s0: number; s1: number } | null =>
  piece.depotS === undefined
    ? null
    : { s0: piece.depotS - 28, s1: Math.min(piece.path.length - 1, piece.depotS + 20) };

/** Height of the contact wire above the formation at local `s`. */
export const contactY = (piece: Piece, s: number): number => RAIL_TOP + wireHeightAt(piece, s);

const isElevatedStructure = (piece: Piece, s: number, margin = 0): boolean =>
  inRange(piece.bridge, s, margin) || inRange(piece.viaduct, s, margin);

/**
 * The span of a lift bridge (the harbour's big moment, see core/scenic.ts):
 * its rails, sleepers, ballast and wires go up and down with it, so the
 * piece's own leave a gap there (local arc lengths).
 */
export function liftGap(piece: Piece): [number, number] | null {
  return piece.scenic?.id === 'lift' && piece.viaduct ? [piece.viaduct.s0, piece.viaduct.s1] : null;
}

/** The stretches of a piece outside its lift span (all of it on any other piece). */
function solid(piece: Piece, s0 = 0, s1 = piece.path.length): [number, number][] {
  const g = liftGap(piece);
  if (!g || g[1] <= s0 || g[0] >= s1) return [[s0, s1]];
  const out: [number, number][] = [];
  if (g[0] > s0) out.push([s0, g[0]]);
  if (g[1] < s1) out.push([g[1], s1]);
  return out;
}

/** Ranges of `s` where `pred` holds, sampled every `step` metres. */
export function rangesWhere(length: number, pred: (s: number) => boolean, step = 1): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  for (let s = 0; s <= length + 1e-6; s += step) {
    const ok = pred(Math.min(s, length));
    if (ok && start < 0) start = s;
    if (!ok && start >= 0) {
      out.push([start, s]);
      start = -1;
    }
  }
  if (start >= 0) out.push([start, length]);
  return out;
}

/** One ballast bed under both tracks and, where the line is raised on earth, the embankment. */
export function buildBallast(piece: Piece, b: GeoBuilder, embankColor: number): void {
  const path = piece.path;
  // Profiles run from right to left: from our track's outer edge to the second track's.
  const lo = Math.min(0, SECOND_LAT);
  const hi = Math.max(0, SECOND_LAT);
  const ballast: ProfilePoint[] = [
    [hi + 2.3, -0.06],
    [hi + 1.7, 0.22],
    [lo - 1.7, 0.22],
    [lo - 2.3, -0.06],
  ];
  for (const [s0, s1] of solid(piece)) b.triangles(sweep(path, ballast, { s0, s1, step: 1.5 }), 0x8f9196);

  // Embankment wherever the track is raised but not carried by a structure (on the sea's
  // headland its land is there already, see scenic/coast.ts).
  const raised =
    piece.scenic?.id === 'cliff'
      ? []
      : rangesWhere(path.length, (s) => path.heightAt(s) > 0.08 && !isElevatedStructure(piece, s, 1));
  for (const [s0, s1] of raised) {
    b.triangles(
      sweep(path, [], {
        s0,
        s1,
        step: 2,
        profileAt: (s) => {
          const h = path.heightAt(s);
          const w = 2.4 + h * 1.6;
          return [
            [hi + w, -h - 0.02],
            [hi + 2.35, -0.04],
            [lo - 2.35, -0.04],
            [lo - w, -h - 0.02],
          ];
        },
      }),
      embankColor,
    );
  }
}

/**
 * Our rails (one merged mesh, so the junction highlight can swap its material),
 * the second track's rails (into the scenery `b`) and the sleepers of both tracks.
 */
export function buildRails(piece: Piece, b: GeoBuilder): TrackMeshes {
  const path = piece.path;
  const railPos: number[] = [];
  const gap = liftGap(piece);
  for (const side of [-1, 1])
    for (const [s0, s1] of solid(piece)) {
      railPos.push(
        ...sweep(path, rectProfile(0.13, 0.12, side * GAUGE_HALF, RAIL_TOP - 0.06), { s0, s1, step: 1 }),
      );
      // The second track's arc length is its own (see PiecePath.offset): map the gap onto it.
      const k = piece.path2.length / path.length;
      b.triangles(
        sweep(piece.path2, rectProfile(0.13, 0.12, side * GAUGE_HALF, RAIL_TOP - 0.06), {
          s0: s0 * k,
          s1: s1 * k,
          step: 1,
        }),
        RAIL2_COLOR,
      );
    }
  const railGeo = new BufferGeometry();
  railGeo.setAttribute('position', new Float32BufferAttribute(railPos, 3));
  railGeo.computeVertexNormals();
  const rails = new Mesh(railGeo, MAT.rail);

  const counts = [path, piece.path2].map((pp) => Math.floor(pp.length / 0.62));
  const sleepers = new InstancedMesh(sleeperGeo, MAT.sleeper, counts[0]! + counts[1]!);
  const d = new Object3D();
  const p = new Vector3();
  let i = 0;
  for (const [k, pp] of [path, piece.path2].entries()) {
    const n = counts[k]!;
    for (let j = 0; j < n; j++, i++) {
      const s = (j + 0.5) * (pp.length / n);
      pp.pointAt(s, p);
      const ours = pp === path ? s : piece.path2.baseS(s);
      // None on a lift span (it has its own); there the instance is put out of sight.
      if (gap && ours > gap[0] - 0.3 && ours < gap[1] + 0.3) p.y = -1000;
      d.position.set(p.x, p.y + 0.29, p.z);
      d.rotation.set(0, -pp.headingAt(s), 0);
      d.updateMatrix();
      sleepers.setMatrixAt(i, d.matrix);
    }
  }
  sleepers.instanceMatrix.needsUpdate = true;
  sleepers.computeBoundingSphere();
  sleepers.receiveShadow = true;

  return { rails, sleepers };
}

/** World position helper: point at `s` shifted sideways and up. */
function at(piece: Piece, s: number, lateral: number, up: number, out = new Vector3()): Vector3 {
  const path = piece.path;
  path.pointAt(s, out);
  const h = path.headingAt(s);
  out.x += -Math.sin(h) * lateral;
  out.z += Math.cos(h) * lateral;
  out.y += up;
  return out;
}

const messengerLateral = (piece: Piece, s: number) => staggerAt(piece.path.length, s) * 0.25;
const messengerUp = (piece: Piece, s: number) => contactY(piece, s) + messengerOffsetAt(piece.path.length, s);

/** Contact wires and messenger wires over both tracks as one thin mesh. */
export function buildWires(piece: Piece): Mesh | null {
  const path = piece.path;
  const L = path.length;
  const pos: number[] = [];
  // Only where the piece is under the overhead line (none in a steam world, see wireSpan).
  const span = wireSpan(piece);
  if (!span) return null;
  const [w0, w1] = span;
  const open = rangesWhere(L, (s) => !inRange(piece.tunnel, s, 1.5) && s >= w0 && s <= w1, 0.5);
  for (const c of TRACKS) {
    for (const [a, z] of solid(piece, w0, w1))
      pos.push(
        ...sweep(path, wireProfile(0.035), {
          s0: a,
          s1: z,
          step: 0.75,
          offset: (s) => [c + staggerAt(L, s), contactY(piece, s)],
        }),
      );
    for (const [s0, s1] of open.flatMap(([a, z]) => solid(piece, a, z))) {
      pos.push(
        ...sweep(path, wireProfile(0.028), {
          s0,
          s1,
          step: 0.75,
          offset: (s) => [c + messengerLateral(piece, s), messengerUp(piece, s)],
        }),
      );
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  return new Mesh(g, MAT.wire);
}

export interface CatenaryOptions {
  tunnelCeiling: number;
  /** Is the ground at (x, z) free for a mast (no other track there)? */
  mastFree?: (x: number, z: number) => boolean;
  /** A mast was put up at (x, z) (it takes the ground there). */
  onMast?: (x: number, z: number) => void;
  /**
   * A mast with its boom at local arc length `s`: the foot of the mast, its
   * top, and the boom from the mast out over both tracks (the Christmas world
   * hangs its lights and garlands there).
   */
  onSupport?: (s: number, foot: Vector3, top: Vector3, boomFrom: Vector3, boomTo: Vector3) => void;
}

/**
 * Masts with cantilevers reaching over both tracks, droppers, tunnel hangers
 * and section insulators. A mast stands beyond the second track; where that
 * spot is taken (another branch at a junction) it stands beyond ours instead,
 * except along a platform, and where neither is free the wires simply span on.
 */
export function buildCatenary(piece: Piece, b: GeoBuilder, opts: CatenaryOptions): void {
  const path = piece.path;
  const L = path.length;
  const A = new Vector3();
  const B = new Vector3();
  const free = opts.mastFree ?? (() => true);
  /** Masts by preference: beyond the second track, then beyond ours. */
  const mastLats = [SECOND_LAT + SECOND_SIDE * MAST_OFFSET, -SECOND_SIDE * MAST_OFFSET];

  const hall = depotHall(piece);
  // Only where the piece is under the overhead line, with a mast where the wire ends or starts.
  const wire = wireSpan(piece);
  if (!wire) return;
  const [w0, w1] = wire;
  const supports = supportPositions(L).filter((s) => s > w0 + 6 && s < w1 - 6);
  if (w1 < L - 0.5) supports.push(w1);
  if (w0 > 0.5) supports.unshift(w0);
  for (const s of supports) {
    const yc = contactY(piece, s);
    const latC = staggerAt(L, s);
    if (hall && s > hall.s0 - 2) {
      // Inside the depot the wires hang from the roof trusses.
      if (s > hall.s1) continue;
      for (const c of TRACKS) {
        b.rod(at(piece, s, c + latC, 10.1, A), at(piece, s, c + latC, yc + 0.05, B), 0.05, CLAMP);
        b.rod(at(piece, s, c + latC, yc + 0.55, A), at(piece, s, c + latC, yc + 0.2, B), 0.11, INSULATOR);
      }
      continue;
    }
    if (inRange(piece.tunnel, s, 2)) {
      // Ceiling hangers with an insulator.
      for (const c of TRACKS) {
        b.rod(
          at(piece, s, c + latC, opts.tunnelCeiling, A),
          at(piece, s, c + latC, yc + 0.05, B),
          0.05,
          CLAMP,
        );
        b.rod(at(piece, s, c + latC, yc + 0.55, A), at(piece, s, c + latC, yc + 0.2, B), 0.11, INSULATOR);
      }
      continue;
    }
    // On a truss bridge the wires hang from its portal beams.
    if (piece.bridge && inRange(piece.bridge, s, 0.5)) continue;
    const atPlatform = piece.stationS !== undefined && Math.abs(s - piece.stationS) < PLATFORM_HALF + 2.5;
    const mastLat = mastLats.find((lat) => {
      if (atPlatform && Math.sign(lat) === PLATFORM_SIDE) return false;
      const p = at(piece, s, lat, 0, A);
      return free(p.x, p.z);
    });
    if (mastLat === undefined) continue;
    const side = Math.sign(mastLat);
    const latM = messengerLateral(piece, s);
    const ym = messengerUp(piece, s);
    const boomY = ym + 0.9;
    const lowY = ym + 0.45;
    const mastTop = boomY + 1.5;
    // The boom reaches just past the track furthest from the mast.
    const farLat = (side === SECOND_SIDE ? 0 : SECOND_LAT) - side * 0.9;
    const base = at(piece, s, mastLat, 0, A).clone();
    opts.onMast?.(base.x, base.z);
    const raisedStructure = isElevatedStructure(piece, s);
    // Mast on its foundation (or on the deck edge of a viaduct), with a cap.
    b.cyl(
      0.14,
      0.21,
      mastTop + 0.15,
      POLE,
      { x: base.x, y: base.y + (mastTop + 0.15) / 2 - 0.15, z: base.z },
      7,
    );
    if (!raisedStructure) b.box(0.7, 0.35, 0.7, 0xb7b3aa, { x: base.x, y: base.y + 0.02, z: base.z });
    b.cyl(0.21, 0.21, 0.12, CLAMP, { x: base.x, y: base.y + mastTop + 0.05, z: base.z }, 7);
    // Lattice boom over both tracks, held by a stay from the top of the mast.
    const mastIn = mastLat - side * 0.18;
    b.rod(at(piece, s, mastIn, boomY, A), at(piece, s, farLat, boomY, B), 0.13, STEEL);
    b.rod(at(piece, s, mastIn, lowY, A), at(piece, s, farLat, lowY, B), 0.09, STEEL);
    const bays = Math.max(3, Math.round(Math.abs(farLat - mastIn) / 1.2));
    for (let k = 0; k < bays; k++) {
      const l0 = mastIn + ((farLat - mastIn) * k) / bays;
      const l1 = mastIn + ((farLat - mastIn) * (k + 1)) / bays;
      b.rod(
        at(piece, s, l0, k % 2 ? boomY : lowY, A),
        at(piece, s, l1, k % 2 ? lowY : boomY, B),
        0.05,
        STEEL,
      );
    }
    b.rod(
      at(piece, s, mastLat, mastTop, A),
      at(piece, s, mastIn + (farLat - mastIn) * 0.7, boomY, B),
      0.05,
      STEEL,
    );
    b.rod(at(piece, s, farLat, boomY + 0.02, A), at(piece, s, farLat, lowY - 0.02, B), 0.07, STEEL);
    opts.onSupport?.(
      s,
      base.clone(),
      at(piece, s, mastLat, mastTop, A).clone(),
      at(piece, s, mastIn, lowY, B).clone(),
      at(piece, s, farLat, lowY, new Vector3()),
    );
    for (const c of TRACKS) {
      // Messenger hanger with an insulator and its clamp.
      b.rod(at(piece, s, c + latM, lowY, A), at(piece, s, c + latM, ym + 0.08, B), 0.05, CLAMP);
      b.rod(at(piece, s, c + latM, ym + 0.38, A), at(piece, s, c + latM, ym + 0.12, B), 0.13, INSULATOR);
      b.box(0.22, 0.12, 0.12, CLAMP, { ...xyz(at(piece, s, c + latM, ym, A)), ry: -path.headingAt(s) });
      // Drop tube and registration arm holding the contact wire in its zig-zag.
      const tube = c + latC + side * 0.9;
      b.rod(at(piece, s, tube, lowY, A), at(piece, s, tube, yc + 0.42, B), 0.06, STEEL);
      b.rod(at(piece, s, tube, lowY - 0.08, A), at(piece, s, tube, lowY - 0.45, B), 0.13, INSULATOR);
      const armStart = at(piece, s, tube, yc + 0.42, A).clone();
      b.rod(armStart, at(piece, s, c + latC, yc + 0.03, B), 0.045, STEEL);
      b.rod(armStart, at(piece, s, c + latC + side * 1.05, yc + 0.62, B), 0.05, STEEL);
    }
  }

  // Droppers between messenger and contact wire.
  const { span } = spanLayout(L);
  for (let k = 0; k * span < w1 - 0.5; k++) {
    const n = Math.max(3, Math.round(span / 4.5));
    for (let i = 1; i < n; i++) {
      const s = k * span + (span * i) / n;
      if (s >= L || s < w0 || s > w1 || inRange(piece.tunnel, s, 2)) continue;
      for (const c of TRACKS)
        b.rod(
          at(piece, s, c + staggerAt(L, s), contactY(piece, s) + 0.02, A),
          at(piece, s, c + messengerLateral(piece, s), messengerUp(piece, s), B),
          0.018,
          0x4a4440,
        );
    }
  }

  // Section insulators on the contact wires.
  for (const s of sectionInsulators(L).filter((x) => x > w0 + 2 && x < w1 - 2)) {
    const yc = contactY(piece, s);
    for (const c of TRACKS) {
      const p = at(piece, s, c + staggerAt(L, s), yc + 0.05, A);
      b.box(1.3, 0.09, 0.09, 0x2d2a28, { ...xyz(p), ry: -path.headingAt(s) });
      b.box(0.5, 0.16, 0.14, INSULATOR, { ...xyz(p), y: p.y + 0.08, ry: -path.headingAt(s) });
    }
  }
}

const xyz = (v: Vector3) => ({ x: v.x, y: v.y, z: v.z });
