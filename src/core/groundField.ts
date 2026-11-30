import type { Piece } from './path';
import { ALL_WORLDS, type WorldId } from './types';

/**
 * Which world the land belongs to, in space. Every live track piece claims the
 * ground around it for its own world, so behind the train the land stays in
 * the old world and beyond a junction it already belongs to the new one. The
 * ground shader (render/groundField.ts) evaluates the same field per vertex;
 * this module is its plain TypeScript twin, used to pick the points and by tests.
 */

/** Distance between the points sampled along a piece (metres). */
export const FIELD_STEP = 15;
/** Most points the ground shader takes. */
export const FIELD_MAX_POINTS = 128;
/**
 * A junction's branches share their first metres; there the land still
 * belongs to the track the train comes from, so the border sits just past the switch.
 */
export const BRANCH_SKIP = 12;
/** Width of the soft seam between two worlds' land (metres, exponential falloff). */
export const FIELD_SOFT = 7;
/** A piece that has just appeared claims its land gradually: this far away at first (metres). */
export const FADE_PENALTY = 260;

export interface FieldSource {
  piece: Piece;
  /** 0 right after the piece appeared, 1 once it fully claims its land. */
  presence: number;
  /** A branch of a junction (starts on the switch, so its first metres are skipped). */
  branch: boolean;
}

export interface FieldPoint {
  x: number;
  z: number;
  world: WorldId;
  /** Extra distance added to this point (fading in). */
  penalty: number;
}

/** Index of the world in the shader's colour table. */
export const worldSlot = (w: WorldId): number => ALL_WORLDS.indexOf(w);

/** Points along a piece's track that claim the land for its world. */
export function piecePoints(piece: Piece, branch: boolean, step = FIELD_STEP): { x: number; z: number }[] {
  const L = piece.path.length;
  const s0 = branch ? Math.min(BRANCH_SKIP, L) : 0;
  const n = Math.max(1, Math.round((L - s0) / step));
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const p = piece.path.pointAt(s0 + ((L - s0) * i) / n);
    out.push({ x: p.x, z: p.z });
  }
  return out;
}

/**
 * The points the ground shader gets this frame: every source's points, or the
 * `max` nearest to `centre` when there are more.
 */
export function fieldPoints(
  sources: readonly FieldSource[],
  centre: { x: number; z: number },
  max = FIELD_MAX_POINTS,
  cache?: Map<Piece, { x: number; z: number }[]>,
): FieldPoint[] {
  const out: FieldPoint[] = [];
  for (const src of sources) {
    let pts = cache?.get(src.piece);
    if (!pts) {
      pts = piecePoints(src.piece, src.branch);
      cache?.set(src.piece, pts);
    }
    const penalty = (1 - Math.min(1, Math.max(0, src.presence))) * FADE_PENALTY;
    for (const p of pts) out.push({ x: p.x, z: p.z, world: src.piece.spec.world, penalty });
  }
  if (out.length <= max) return out;
  const d2 = (p: FieldPoint) => (p.x - centre.x) ** 2 + (p.z - centre.z) ** 2;
  return out.sort((a, b) => d2(a) - d2(b)).slice(0, max);
}

/** Distance from (x, z) to the nearest point of each world (Infinity when the world is absent). */
function worldDistances(x: number, z: number, points: readonly FieldPoint[]): Map<WorldId, number> {
  const d = new Map<WorldId, number>();
  for (const p of points) {
    const dist = Math.hypot(p.x - x, p.z - z) + p.penalty;
    if (dist < (d.get(p.world) ?? Infinity)) d.set(p.world, dist);
  }
  return d;
}

/**
 * How much each world colours the ground at (x, z), summing to 1: the nearest
 * world wins, blended softly across the seam (the shader does the same).
 */
export function worldWeightsAt(x: number, z: number, points: readonly FieldPoint[]): Map<WorldId, number> {
  const d = worldDistances(x, z, points);
  const out = new Map<WorldId, number>();
  if (!d.size) return out;
  const min = Math.min(...d.values());
  let sum = 0;
  for (const [w, dist] of d) {
    const k = Math.exp(-(dist - min) / FIELD_SOFT);
    out.set(w, k);
    sum += k;
  }
  for (const [w, k] of out) out.set(w, k / sum);
  return out;
}

/** The world whose land lies at (x, z), or null when there is no track at all. */
export function worldAt(x: number, z: number, points: readonly FieldPoint[]): WorldId | null {
  let best: WorldId | null = null;
  let bestW = -1;
  for (const [w, k] of worldWeightsAt(x, z, points))
    if (k > bestW) {
      bestW = k;
      best = w;
    }
  return best;
}
