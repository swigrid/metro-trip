/*
 * The track in the realistic look: a ballast bed of grey stones with sloping
 * shoulders, concrete sleepers, and rails with a real profile (head, web and
 * foot), bright where the wheels polish them and rusty below. Same places and
 * sizes as the game's own track (trackView.ts), so the trains ride as before.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from 'three';
import { SECOND_LAT } from '../../core/doubleTrack';
import type { Piece } from '../../core/path';
import type { GeoBuilder } from '../kit';
import { sweep, type ProfilePoint } from '../sweep';
import { GAUGE_HALF, liftGap, RAIL_TOP, rangesWhere } from '../trackView';
import { M, makeSceneryMaterial } from './scenery';

/** The rail's cross-section (one side), from the head's top down to the foot (metres). */
const RAIL: ProfilePoint[] = [
  [0.036, 0],
  [0.038, -0.012],
  [0.036, -0.04],
  [0.009, -0.05],
  [0.008, -0.11],
  [0.075, -0.13],
  [0.075, -0.142],
];

/** A closed rail outline at `lat`, its head at `top`, listed for outward faces (see sweep). */
function railProfile(lat: number, top: number): ProfilePoint[] {
  const right = RAIL.map(([x, y]) => [lat + x, top + y] as const);
  const left = RAIL.map(([x, y]) => [lat - x, top + y] as const);
  // Counter-clockwise in (lateral, vertical): from the foot on the right up over the head and down.
  return [...[...right].reverse(), ...left];
}

const RUST = new Color(0x6b4a3a);
const SHINE = new Color(0xd8dde2);

/** The rails of one track as raw triangles with a colour per vertex (shiny head, rusty sides). */
function railTriangles(path: Piece['path'], s0: number, s1: number, out: number[], cols: number[]): void {
  const put = (tris: number[], c: Color) => {
    for (let i = 0; i < tris.length; i += 3) {
      out.push(tris[i]!, tris[i + 1]!, tris[i + 2]!);
      cols.push(c.r, c.g, c.b);
    }
  };
  for (const side of [-1, 1]) {
    const lat = side * GAUGE_HALF;
    put(sweep(path, railProfile(lat, RAIL_TOP), { s0, s1, step: 1, closed: true }), RUST);
    // The running surface, polished by the wheels (a hair above the rail's own top).
    const top: ProfilePoint[] = [
      [lat + 0.033, RAIL_TOP + 0.001],
      [lat - 0.033, RAIL_TOP + 0.001],
    ];
    put(sweep(path, top, { s0, s1, step: 1 }), SHINE);
  }
}

/** The rails' material: steel, polished on top (by the vertex colour), rough and dark below. */
export const RAIL_MAT = new MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.38 });

/** Ballast bed under both tracks, its shoulders sloping down to the land. */
export function buildRealBallast(piece: Piece, b: GeoBuilder): void {
  const path = piece.path;
  const lo = Math.min(0, SECOND_LAT);
  const hi = Math.max(0, SECOND_LAT);
  const bed: ProfilePoint[] = [
    [hi + 3.3, -0.3],
    [hi + 1.95, 0.25],
    [(hi + lo) / 2, 0.27],
    [lo - 1.95, 0.25],
    [lo - 3.3, -0.3],
  ];
  const gap = liftGap(piece);
  const spans = gap ? rangesWhere(path.length, (s) => s < gap[0] || s > gap[1], 0.5) : [[0, path.length]];
  b.mat = M.ballast;
  for (const [s0, s1] of spans) b.triangles(sweep(path, bed, { s0, s1, step: 1.5 }), 0xa29d94);
  b.mat = 0;
}

const sleeperGeo = (() => {
  const g = new BoxGeometry(0.28, 0.2, 2.6).toNonIndexed();
  const n = g.attributes.position!.count;
  const col = new Float32Array(n * 3).fill(0.86);
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.setAttribute('mat', new BufferAttribute(new Float32Array(n).fill(M.concrete), 1));
  g.userData.shared = true;
  return g;
})();
const SLEEPER_MAT = makeSceneryMaterial();

export interface RealTrack {
  rails: Mesh;
  sleepers: InstancedMesh;
}

/** Our rails (one mesh, for the junction's highlight), the second track's into `b`, and all sleepers. */
export function buildRealRails(piece: Piece, b: GeoBuilder): RealTrack {
  const path = piece.path;
  const gap = liftGap(piece);
  const ours = gap
    ? rangesWhere(path.length, (s) => s < gap[0] - 0.01 || s > gap[1] + 0.01, 0.5)
    : [[0, path.length]];
  const pos: number[] = [];
  const cols: number[] = [];
  for (const [s0, s1] of ours) railTriangles(path, s0!, s1!, pos, cols);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const rails = new Mesh(geo, RAIL_MAT);
  rails.castShadow = true;
  rails.receiveShadow = true;
  // The second track's rails go into the scenery (steel, from the colour map).
  const k = piece.path2.length / path.length;
  b.mat = M.rail;
  for (const [s0, s1] of ours) {
    const p2: number[] = [];
    const c2: number[] = [];
    railTriangles(piece.path2, s0! * k, s1! * k, p2, c2);
    b.triangles(p2, 0xb9c1cb);
  }
  b.mat = 0;

  const counts = [path, piece.path2].map((pp) => Math.floor(pp.length / 0.62));
  const sleepers = new InstancedMesh(sleeperGeo, SLEEPER_MAT, counts[0]! + counts[1]!);
  const d = new Object3D();
  const p = new Vector3();
  let i = 0;
  for (const [kk, pp] of [path, piece.path2].entries()) {
    const n = counts[kk]!;
    for (let j = 0; j < n; j++, i++) {
      const s = (j + 0.5) * (pp.length / n);
      pp.pointAt(s, p);
      const own = pp === path ? s : piece.path2.baseS(s);
      if (gap && own > gap[0] - 0.3 && own < gap[1] + 0.3) p.y = -1000;
      d.position.set(p.x, p.y + 0.3, p.z);
      d.rotation.set(0, -pp.headingAt(s), 0);
      d.updateMatrix();
      sleepers.setMatrixAt(i, d.matrix);
    }
  }
  sleepers.instanceMatrix.needsUpdate = true;
  sleepers.computeBoundingSphere();
  sleepers.receiveShadow = true;
  sleepers.castShadow = false;
  return { rails, sleepers };
}
