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
} from '../core/catenary';
import { inRange, type Piece } from '../core/path';
import type { GeoBuilder } from './kit';
import { MAT } from './materials';
import { rectProfile, sweep, wireProfile, type ProfilePoint } from './sweep';

/** Rail head height above the formation (path) level. */
export const RAIL_TOP = 0.46;
export const GAUGE_HALF = 0.72;
const POLE_OFFSET = 3.0;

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

/** Ballast bed and, where the track is raised on earth, the embankment. */
export function buildBallast(piece: Piece, b: GeoBuilder, embankColor: number): void {
  const path = piece.path;
  const ballast: ProfilePoint[] = [
    [2.3, -0.06],
    [1.7, 0.22],
    [-1.7, 0.22],
    [-2.3, -0.06],
  ];
  b.triangles(sweep(path, ballast, { step: 1.5 }), 0x8f9196);

  // Embankment wherever the track is raised but not carried by a structure.
  const raised = rangesWhere(
    path.length,
    (s) => path.heightAt(s) > 0.08 && !isElevatedStructure(piece, s, 1),
  );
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
            [w, -h - 0.02],
            [2.35, -0.04],
            [-2.35, -0.04],
            [-w, -h - 0.02],
          ];
        },
      }),
      embankColor,
    );
  }
}

/** Rails (one merged mesh, so the junction highlight can swap its material) and sleepers. */
export function buildRails(piece: Piece): TrackMeshes {
  const path = piece.path;
  const railPos: number[] = [];
  for (const side of [-1, 1]) {
    railPos.push(...sweep(path, rectProfile(0.13, 0.12, side * GAUGE_HALF, RAIL_TOP - 0.06), { step: 1 }));
  }
  const railGeo = new BufferGeometry();
  railGeo.setAttribute('position', new Float32BufferAttribute(railPos, 3));
  railGeo.computeVertexNormals();
  const rails = new Mesh(railGeo, MAT.rail);

  const n = Math.floor(path.length / 0.62);
  const sleepers = new InstancedMesh(sleeperGeo, MAT.sleeper, n);
  const d = new Object3D();
  const p = new Vector3();
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * (path.length / n);
    path.pointAt(s, p);
    d.position.set(p.x, p.y + 0.29, p.z);
    d.rotation.set(0, -path.headingAt(s), 0);
    d.updateMatrix();
    sleepers.setMatrixAt(i, d.matrix);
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

/** Contact wire and messenger wire as one thin mesh. */
export function buildWires(piece: Piece): Mesh {
  const path = piece.path;
  const L = path.length;
  const pos: number[] = [];
  pos.push(
    ...sweep(path, wireProfile(0.035), {
      step: 0.75,
      offset: (s) => [staggerAt(L, s), contactY(piece, s)],
    }),
  );
  const open = rangesWhere(L, (s) => !inRange(piece.tunnel, s, 1.5), 0.5);
  for (const [s0, s1] of open) {
    pos.push(
      ...sweep(path, wireProfile(0.028), {
        s0,
        s1,
        step: 0.75,
        offset: (s) => [messengerLateral(piece, s), messengerUp(piece, s)],
      }),
    );
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  return new Mesh(g, MAT.wire);
}

/**
 * Poles, cantilevers, droppers, tunnel hangers and section insulators.
 * `skipFirst` leaves out the first support (used where two branches would share it).
 */
export function buildCatenary(piece: Piece, b: GeoBuilder, opts: { tunnelCeiling: number }): void {
  const path = piece.path;
  const L = path.length;
  const side = piece.spec.poleSide;
  const A = new Vector3();
  const B = new Vector3();

  const hall = depotHall(piece);
  for (const s of supportPositions(L)) {
    const yc = contactY(piece, s);
    const latC = staggerAt(L, s);
    if (hall && s > hall.s0 - 2) {
      // Inside the depot the wire hangs from the roof trusses.
      if (s > hall.s1) continue;
      b.rod(at(piece, s, latC, 10.1, A), at(piece, s, latC, yc + 0.05, B), 0.05, CLAMP);
      b.rod(at(piece, s, latC, yc + 0.55, A), at(piece, s, latC, yc + 0.2, B), 0.11, INSULATOR);
      continue;
    }
    if (inRange(piece.tunnel, s, 2)) {
      // Ceiling hanger with an insulator.
      b.rod(at(piece, s, latC, opts.tunnelCeiling, A), at(piece, s, latC, yc + 0.05, B), 0.05, CLAMP);
      b.rod(at(piece, s, latC, yc + 0.55, A), at(piece, s, latC, yc + 0.2, B), 0.11, INSULATOR);
      continue;
    }
    if (isElevatedStructure(piece, s, 0.5) && piece.bridge && inRange(piece.bridge, s, 0.5)) continue;
    const latM = messengerLateral(piece, s);
    const ym = messengerUp(piece, s);
    const poleLat = side * POLE_OFFSET;
    const top = ym + 0.75;
    const base = at(piece, s, poleLat, 0, A).clone();
    const raisedStructure = isElevatedStructure(piece, s);
    // Pole on its foundation (or on the deck edge of a viaduct).
    b.cyl(0.13, 0.19, top + 0.15, POLE, { x: base.x, y: base.y + (top + 0.15) / 2 - 0.15, z: base.z }, 7);
    if (!raisedStructure) b.box(0.62, 0.35, 0.62, 0xb7b3aa, { x: base.x, y: base.y + 0.02, z: base.z });
    b.cyl(0.2, 0.2, 0.12, CLAMP, { x: base.x, y: base.y + top, z: base.z }, 7);
    // Upper stay (horizontal) and inclined cantilever tube.
    const poleIn = poleLat - side * 0.16;
    b.rod(at(piece, s, poleIn, ym + 0.45, A), at(piece, s, latM, ym + 0.08, B), 0.07, STEEL);
    b.rod(at(piece, s, poleIn, yc - 0.15, A), at(piece, s, latM + side * 0.15, ym - 0.05, B), 0.08, STEEL);
    // Insulators close to the pole on both tubes.
    b.rod(
      at(piece, s, poleIn - side * 0.12, ym + 0.43, A),
      at(piece, s, poleIn - side * 0.55, ym + 0.38, B),
      0.13,
      INSULATOR,
    );
    b.rod(
      at(piece, s, poleIn - side * 0.12, yc - 0.12, A),
      at(piece, s, poleIn - side * 0.55, yc + 0.05, B),
      0.14,
      INSULATOR,
    );
    // Messenger clamp and registration arm holding the contact wire in its zig-zag.
    b.box(0.22, 0.12, 0.12, CLAMP, { ...xyz(at(piece, s, latM, ym, A)), ry: -path.headingAt(s) });
    const armStart = at(piece, s, latC + side * 0.9, yc + 0.42, A).clone();
    b.rod(armStart, at(piece, s, latC, yc + 0.03, B), 0.045, STEEL);
    b.rod(armStart, at(piece, s, latC + side * 1.05, yc + 0.62, B), 0.05, STEEL);
  }

  // Droppers between messenger and contact wire.
  const { span } = spanLayout(L);
  for (let k = 0; k * span < L - 0.5; k++) {
    const n = Math.max(3, Math.round(span / 4.5));
    for (let i = 1; i < n; i++) {
      const s = k * span + (span * i) / n;
      if (s >= L || inRange(piece.tunnel, s, 2)) continue;
      b.rod(
        at(piece, s, staggerAt(L, s), contactY(piece, s) + 0.02, A),
        at(piece, s, messengerLateral(piece, s), messengerUp(piece, s), B),
        0.018,
        0x4a4440,
      );
    }
  }

  // Section insulators on the contact wire.
  for (const s of sectionInsulators(L)) {
    const yc = contactY(piece, s);
    const lat = staggerAt(L, s);
    const p = at(piece, s, lat, yc + 0.05, A);
    b.box(1.3, 0.09, 0.09, 0x2d2a28, { ...xyz(p), ry: -path.headingAt(s) });
    b.box(0.5, 0.16, 0.14, INSULATOR, { ...xyz(p), y: p.y + 0.08, ry: -path.headingAt(s) });
  }
}

const xyz = (v: Vector3) => ({ x: v.x, y: v.y, z: v.z });
