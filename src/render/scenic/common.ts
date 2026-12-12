/* What the big moments of the worlds share: their context, the stone viaduct, falling water. */
import {
  type BufferGeometry,
  Color,
  DoubleSide,
  type Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  type Object3D,
  Vector3,
} from 'three';
import { outward, SECOND_LAT, TRACK_GAP } from '../../core/doubleTrack';
import type { Piece, Range } from '../../core/path';
import type { Rng } from '../../core/rng';
import type { SiteKind, SiteMap } from '../../core/site';
import type { GeoBuilder } from '../kit';
import { MAT_TIME } from '../materials';
import { SYSTEM_HEIGHT } from '../../core/catenary';
import { contactY } from '../trackView';
import { rectProfile, sweep } from '../sweep';
import type { Tappable, TapRegistry } from '../tappables';
import type { FilmCue, FilmScript } from '../film';

/**
 * Keep the ground of a film camera's spot free (local arc length `s`,
 * `lateral` metres to the right): trees and houses keep off it, so they
 * never stand in front of the shot.
 */
export function keepCamera(ctx: MomentCtx, s: number, lateral: number, r = 6): void {
  const p = at(ctx.piece, s, lateral, 0);
  ctx.block(p.x, p.z, r, 'room');
}

/** Lateral middle of the double track. */
export const MID = SECOND_LAT / 2;

export interface MomentCtx {
  piece: Piece;
  b: GeoBuilder;
  glow: GeoBuilder;
  group: Group;
  rng: Rng;
  taps: TapRegistry;
  owned: Tappable[];
  materials: { dispose(): void }[];
  site: SiteMap;
  owner: number;
  /** Take the ground at (x, z) for this piece. */
  block(x: number, z: number, r: number, kind?: SiteKind): void;
  /** Is (x, z) more than `r` metres from every other piece's track? */
  offOtherTracks(x: number, z: number, r: number): boolean;
}

/** A big moment, built: what moves in it, its film, and its caps over valleys in the ground. */
export interface MomentView {
  film: FilmScript;
  /** Caps over its valleys (they cut the ground plane, see terrain.ts); shown once the piece is ready. */
  holes: Mesh[];
  /** Where something loud is (a waterfall): the game makes it heard by distance. */
  roar?: Vector3;
  /** Every frame: `front` is the local arc length of our train's front on this piece (or null). */
  update(dt: number, time: number, front: number | null): void;
  /** A cue of its film starts (snow sliding off a roof...). */
  cue?(c: FilmCue): void;
  /** The rails of its piece shine wet (the rain). */
  wetRails?: boolean;
  /**
   * A lift bridge (the harbour): where its span is (local arc length), whether
   * the game lets it go up for a ship now (no train coming the other way will
   * reach it meanwhile), and whether it is up or on its way.
   */
  lift?: { s: number; allowed: boolean; busy: boolean };
  dispose(): void;
}

/** Point `lateral` metres right of the track and `up` above its formation at local `s`. */
export function at(piece: Piece, s: number, lateral: number, up: number, out = new Vector3()): Vector3 {
  piece.path.pointAt(s, out);
  const h = piece.path.headingAt(s);
  out.x += -Math.sin(h) * lateral;
  out.z += Math.cos(h) * lateral;
  out.y += up;
  return out;
}

export interface ArchViaductStyle {
  stone: number;
  arch: number;
  cap: number;
  /** Steel of the truss over a span too long for an arch. */
  truss?: number;
}

/** The deck's edges: wide enough for both tracks and the masts beyond the second one. */
export const DECK_EDGE = { right: 3.8, left: outward(-3.8) };

/**
 * A stone viaduct carrying both tracks over `r`: a deck with parapets, piers
 * down to the ground beneath (`ground`), round arches between them and, where
 * the piers are tall, a second tier of arches halfway down. Where a pier may
 * not stand (`keepOff`, another track below) the span reaches further, on a
 * flat girder when it is too long for an arch.
 */
export function archViaduct(
  piece: Piece,
  b: GeoBuilder,
  r: Range,
  style: ArchViaductStyle,
  ground: (x: number, z: number) => number,
  keepOff: (x: number, z: number) => boolean = () => false,
  span = 12,
): void {
  const path = piece.path;
  const w = DECK_EDGE.right - DECK_EDGE.left;
  const mid = (DECK_EDGE.right + DECK_EDGE.left) / 2;
  b.triangles(
    sweep(path, rectProfile(w, 1.2, mid, -0.62), { s0: r.s0 - 1, s1: r.s1 + 1, step: 1.5 }),
    style.stone,
  );
  // A cornice under the parapets and the parapets themselves.
  for (const lat of [DECK_EDGE.right, DECK_EDGE.left]) {
    b.triangles(
      sweep(path, rectProfile(0.5, 0.3, lat, -0.1), { s0: r.s0 - 1, s1: r.s1 + 1, step: 1.5 }),
      style.cap,
    );
    b.triangles(
      sweep(path, rectProfile(0.32, 0.8, lat - Math.sign(lat) * 0.1, 0.35), {
        s0: r.s0,
        s1: r.s1,
        step: 1.5,
      }),
      style.stone,
    );
  }
  // An odd number of spans: the middle one stands over the middle of what it crosses.
  let n = Math.max(3, Math.round((r.s1 - r.s0) / span));
  if (n % 2 === 0) n++;
  const step = (r.s1 - r.s0) / n;
  const p = new Vector3();
  const piers: { s: number; base: number; top: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const s = r.s0 + i * step;
    at(piece, s, mid, 0, p);
    const top = path.heightAt(s) - 1.2;
    // The lowest ground under the pier's footprint.
    let base = Infinity;
    for (const dl of [-w / 2 + 1, 0, w / 2 - 1])
      for (const ds of [-1.4, 0, 1.4]) {
        const q = at(piece, s + ds, mid + dl, 0);
        base = Math.min(base, ground(q.x, q.z));
      }
    if (top - base < 0.6) {
      // On the ground: an abutment, no pier.
      piers.push({ s, base: top, top });
      continue;
    }
    let free = true;
    for (const dl of [-w / 2, 0, w / 2])
      for (const ds of [-2, 0, 2]) {
        const q = at(piece, s + ds, mid + dl, 0);
        if (keepOff(q.x, q.z)) free = false;
      }
    if (!free) continue;
    const h = top - base;
    const ry = -path.headingAt(s);
    // A pier, a little wider at its foot, on a plinth.
    b.box(2.6, h, w - 1.4, style.stone, { x: p.x, y: base + h / 2, z: p.z, ry });
    if (h > 8) b.box(3.4, h * 0.45, w - 0.6, style.stone, { x: p.x, y: base + h * 0.225, z: p.z, ry });
    b.box(3.8, 0.8, w + 0.2, style.cap, { x: p.x, y: base + 0.2, z: p.z, ry });
    piers.push({ s, base, top });
  }
  for (let i = 0; i < piers.length - 1; i++) {
    const a = piers[i]!;
    const c = piers[i + 1]!;
    const len = c.s - a.s;
    const sm = (a.s + c.s) / 2;
    const m = at(piece, sm, mid, 0);
    const ry = -path.headingAt(sm);
    const top = path.heightAt(sm) - 1.2;
    const low = Math.max(a.base, c.base);
    const rad = len / 2 - 1.3;
    if (rad < 1) continue;
    // Next to an abutment on the ground the deck simply rests on it.
    if (a.base >= a.top - 0.01 || c.base >= c.top - 0.01) continue;
    if (top - low > rad + 0.5 && rad < 11) {
      // A round arch under the deck, and the wall above it.
      b.torus(
        rad,
        0.65,
        style.arch,
        { x: m.x, y: top - rad - 0.15, z: m.z, ry: ry, sz: (w - 1.4) / 1.3 },
        Math.PI,
        4,
        14,
      );
      // Spandrels: the wall between the arch and the deck at its two ends.
      for (const e of [-1, 1]) {
        const q = at(piece, sm + e * (rad * 0.72), mid, 0);
        b.box(len * 0.28, rad * 0.55, w - 1.4, style.stone, { x: q.x, y: top - rad * 0.27, z: q.z, ry });
      }
      // The second tier, halfway down tall piers.
      const tier = (a.top - a.base + (c.top - c.base)) / 2;
      if (tier > 16) {
        const y = low + (top - low) * 0.45;
        const r2 = rad * 0.85;
        b.torus(
          r2,
          0.5,
          style.arch,
          { x: m.x, y: y - r2 + 0.6, z: m.z, ry, sz: (w - 2) / 1.0 },
          Math.PI,
          4,
          12,
        );
        b.box(len, 1.1, w - 1.6, style.stone, { x: m.x, y: y + 0.55, z: m.z, ry });
      }
    } else throughTruss(piece, b, a.s, c.s, style.truss ?? 0x6d4b3e);
  }
}

/**
 * A steel truss over a long span (over the line below): its two sides beside
 * the deck, verticals and diagonals, and portal beams across the top that the
 * overhead wires hang from.
 */
export function throughTruss(piece: Piece, b: GeoBuilder, s0: number, s1: number, steel: number): void {
  const len = s1 - s0;
  const lift = (s: number) => contactY(piece, s) + SYSTEM_HEIGHT + 0.95;
  const edges = [DECK_EDGE.right - 0.35, DECK_EDGE.left + 0.35];
  const panels = Math.max(4, Math.round(len / 4));
  const v = new Vector3();
  for (const lat of edges) {
    b.triangles(sweep(piece.path, rectProfile(0.4, 0.5, lat, 0.05), { s0, s1, step: 1 }), steel);
    b.triangles(
      sweep(piece.path, rectProfile(0.4, 0.4, lat, 0), { s0, s1, step: 1, offset: (s) => [0, lift(s)] }),
      steel,
    );
    for (let i = 0; i <= panels; i++) {
      const s = s0 + (len * i) / panels;
      b.rod(at(piece, s, lat, 0.1), at(piece, s, lat, lift(s), v), 0.24, steel);
      if (i < panels) {
        const s2 = s0 + (len * (i + 1)) / panels;
        const up = i < panels / 2;
        b.rod(
          at(piece, up ? s : s2, lat, lift(up ? s : s2)),
          at(piece, up ? s2 : s, lat, 0.15, v),
          0.16,
          steel,
        );
      }
    }
  }
  const beams = Math.max(3, Math.round(len / 7));
  for (let i = 0; i <= beams; i++) {
    const s = s0 + (len * i) / beams;
    const y = lift(s);
    b.rod(at(piece, s, edges[0]!, y), at(piece, s, edges[1]!, y, v), 0.28, steel);
    for (const c of [0, SECOND_LAT])
      b.rod(at(piece, s, c, y), at(piece, s, c, contactY(piece, s) + SYSTEM_HEIGHT * 0.4, v), 0.05, 0x3a3f46);
  }
}

/** Falling water: white streaks running down over blue, on the shared clock. */
export const WATERFALL_MAT = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
WATERFALL_MAT.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = MAT_TIME;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
    .replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform float uTime;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float lane = sin((vWPos.x + vWPos.z) * 2.3) * 0.5 + sin((vWPos.x - vWPos.z) * 0.9) * 0.5;
      float k = fract(vWPos.y * 0.11 + uTime * 1.5 + lane * 0.35);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), smoothstep(0.55, 0.95, k) * 0.75);`,
    );
};

/** Water colours (sRGB hex) of a waterfall: its body and the white of its foam. */
export const FALL_BLUE = 0x8fd0f0;
export const FOAM = 0xf4fbff;

/**
 * A sheet of falling water from `top` to `bottom` (world points), `width`
 * wide across `across` (a unit vector), bulging out a little as it falls.
 * Returns triangle positions and their colours for a mesh of its own.
 */
export function fallSheet(
  top: Vector3,
  bottom: Vector3,
  across: Vector3,
  out: Vector3,
  width: number,
): { pos: number[]; col: number[] } {
  const pos: number[] = [];
  const col: number[] = [];
  const rows = 8;
  const cols = 6;
  const pt = (i: number, j: number): [number, number, number] => {
    const t = i / rows;
    const u = (j / cols - 0.5) * width * (1 + t * 0.25);
    // It leaves the lip forwards, then falls (a parabola outwards).
    const bulge = Math.sin(t * Math.PI * 0.6) * 2.2;
    return [
      top.x + (bottom.x - top.x) * t + across.x * u + out.x * bulge,
      top.y + (bottom.y - top.y) * t,
      top.z + (bottom.z - top.z) * t + across.z * u + out.z * bulge,
    ];
  };
  const c = new Color();
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = pt(i, j);
      const bb = pt(i, j + 1);
      const d = pt(i + 1, j);
      const e = pt(i + 1, j + 1);
      pos.push(...a, ...d, ...bb, ...bb, ...d, ...e);
      // Whiter at the lip and at the foot.
      const t = i / rows;
      c.setHex(FALL_BLUE).lerp(new Color(FOAM), t < 0.15 || t > 0.8 ? 0.7 : 0.15 + 0.2 * ((i + j) % 2));
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
    }
  return { pos, col };
}

/** No pier stands nearer than this to the middle of a track below (metres). */
export const TRACK_KEEP = TRACK_GAP / 2 + 2.6;

/*
 * The moments' own materials, shared by every piece (never disposed), so
 * their shaders are compiled before the ride (see `momentSamples`) and a
 * moment shown for the first time never stalls a frame.
 */
/** Spray, ripples and haloes: soft white, see-through. */
export const SPRAY_MAT = new MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.5,
  depthWrite: false,
});
/** A curtain of water one sees through (the jungle): the waterfall's streaks, see-through. */
export const CURTAIN_MAT = new MeshBasicMaterial({
  vertexColors: true,
  side: DoubleSide,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});
CURTAIN_MAT.onBeforeCompile = WATERFALL_MAT.onBeforeCompile;
CURTAIN_MAT.customProgramCacheKey = () => 'curtain';
/** The rainbow's bands (both sides) and its reflection in puddles. */
export const BOW_MAT = new MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.62,
  depthWrite: false,
  side: DoubleSide,
});
export const REFLECT_MAT = new MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});
/** Puddles: shiny water. */
export const PUDDLE_MAT = new MeshPhongMaterial({
  color: 0x5f7487,
  specular: 0xffffff,
  shininess: 120,
  transparent: true,
  opacity: 0.9,
});
/** Snow sliding off a roof and a sandstorm's clouds (instanced puffs). */
export const SNOW_MAT = new MeshLambertMaterial({ color: 0xffffff, emissive: 0xaab6c4 });
export const SAND_MAT = new MeshLambertMaterial({
  color: 0xd9b27a,
  emissive: 0x6b4f2a,
  transparent: true,
  opacity: 0.62,
  depthWrite: false,
});

/** Hidden samples of every material of the moments, for compiling their shaders before the ride. */
export function momentSamples(tri: BufferGeometry): Object3D[] {
  const out: Object3D[] = [SPRAY_MAT, CURTAIN_MAT, BOW_MAT, REFLECT_MAT, PUDDLE_MAT, WATERFALL_MAT].map(
    (m) => new Mesh(tri, m),
  );
  for (const m of [SNOW_MAT, SAND_MAT]) out.push(new InstancedMesh(tri, m, 1));
  return out;
}
