import type { Rng } from './rng';
import { pickRoad, type RoadKind } from './crossing';
import { wrapAngle, type Pose, type Vec3 } from './math';
import { SCENIC } from './scenic';
import type { PieceKind, WorldId } from './types';

/** Distance between control points of a piece, in metres. */
export const STEP = 19;
/** Heading change of the turning branch of a junction (radians). */
export const BRANCH_BIAS = 0.75;

export type IndexRange = readonly [number, number];

/** Track features in control-point index space (fractional indices allowed). */
export interface PieceFeatures {
  bridge?: IndexRange;
  viaduct?: IndexRange;
  tunnel?: IndexRange;
  /** Control index of the platform centre. */
  station?: number;
  /** Control index where the train stops inside the depot hall. */
  depot?: number;
  /** Control index where a road crosses the line (a level crossing). */
  crossing?: number;
}

export interface PieceSpec {
  id: number;
  world: WorldId;
  kind: PieceKind;
  /** Seed for everything decorative that is built for this piece. */
  seed: number;
  points: Vec3[];
  start: Pose;
  end: Pose;
  /** Heading change applied right after the start; non-zero for the turning branch of a junction. */
  bias: number;
  /** Side kept by the whole run through one world (where the sea or the harbour is). */
  side: 1 | -1;
  features: PieceFeatures;
  /** The road over the level crossing, on a piece that has one. */
  road?: RoadKind;
  /** The world of the piece this one follows (none for the first piece of a ride). */
  after?: WorldId;
}

interface KindProfile {
  steps: number;
  heights: readonly number[];
  /** Exact heading change before each step (`null`: a gentle random bend); see scenic.ts. */
  turns?: readonly (number | null)[];
  /** Indices (i0, i1]: segments in this range keep their heading. */
  straight?: IndexRange;
  curvature: number;
  features: PieceFeatures;
}

export const PROFILES: Record<Exclude<PieceKind, 'scenic'>, KindProfile> = {
  plain: { steps: 9, heights: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], curvature: 0.45, features: {} },
  hills: {
    steps: 9,
    heights: [0, 0, 0, 1.1, 2.4, 3, 2.4, 1.1, 0, 0],
    curvature: 0.35,
    features: {},
  },
  bridge: {
    steps: 9,
    heights: [0, 0, 0.6, 1.9, 3.1, 3.1, 1.9, 0.6, 0, 0],
    straight: [3, 6],
    curvature: 0.3,
    features: { bridge: [3.25, 5.75] },
  },
  viaduct: {
    steps: 12,
    heights: [0, 0, 0.8, 2.4, 4.2, 5.6, 6.2, 5.6, 4.2, 2.4, 0.8, 0, 0],
    straight: [3, 8],
    curvature: 0.25,
    features: { viaduct: [2.6, 9.4] },
  },
  tunnel: {
    steps: 9,
    heights: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    curvature: 0.3,
    features: { tunnel: [3, 6.4] },
  },
  station: {
    steps: 9,
    heights: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    straight: [3, 7],
    curvature: 0.3,
    features: { station: 5 },
  },
  depot: {
    steps: 6,
    heights: [0, 0, 0, 0, 0, 0, 0],
    straight: [1, 6],
    curvature: 0.2,
    features: { depot: 4.2 },
  },
  // Long and flat: the camera's view of the crossing ends well before the next junction's
  // buttons appear, and starts only once the train has left the switch behind.
  crossing: {
    steps: 14,
    heights: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    straight: [4, 8],
    curvature: 0.3,
    features: { crossing: 6 },
  },
};

/** The shape of a piece: its kind's, or for the big moment of a world that world's (scenic.ts). */
export function profileOf(kind: PieceKind, world: WorldId): KindProfile {
  if (kind !== 'scenic') return PROFILES[kind];
  const def = SCENIC[world];
  if (!def) throw new Error(`No big moment in ${world}`);
  return {
    steps: def.heights.length - 1,
    heights: def.heights,
    turns: def.turns,
    curvature: 0.3,
    features: def.features,
  };
}

/** Gentle pull of the heading back to +X so the endless track never spirals into itself. */
const RESTORE = 0.06;

export interface PlanInput {
  id: number;
  world: WorldId;
  kind: PieceKind;
  start: Pose;
  bias: number;
  side?: 1 | -1;
  rng: Rng;
  after?: WorldId;
}

export function planPiece({ id, world, kind, start, bias, side = 1, rng, after }: PlanInput): PieceSpec {
  const prof = profileOf(kind, world);
  const points: Vec3[] = [{ x: start.x, y: prof.heights[0] ?? 0, z: start.z }];
  let a = start.ang;
  let x = start.x;
  let z = start.z;
  for (let i = 1; i <= prof.steps; i++) {
    const keep = prof.straight && i > prof.straight[0] && i <= prof.straight[1];
    const exact = prof.turns?.[i];
    if (typeof exact === 'number') a += exact;
    else if (i === 2 && bias !== 0) a += bias;
    else if (i === 2 && bias === 0) a += rng.range(-0.5, 0.5) * prof.curvature;
    else if (i > 2 && !keep) {
      // Keep the last segment gentle so the next junction starts calmly.
      const c = i === prof.steps ? prof.curvature * 0.4 : prof.curvature;
      a += rng.range(-0.5, 0.5) * c - wrapAngle(a) * RESTORE;
    }
    x += Math.cos(a) * STEP;
    z += Math.sin(a) * STEP;
    points.push({ x, y: prof.heights[i] ?? 0, z });
  }
  const seed = Math.floor(rng.next() * 2 ** 31);
  return {
    id,
    world,
    kind,
    seed,
    points,
    start: { ...start },
    end: { x, z, ang: a },
    bias,
    side,
    features: { ...prof.features },
    ...(prof.features.crossing !== undefined ? { road: pickRoad(world, rng) } : {}),
    ...(after ? { after } : {}),
  };
}

/** Sign of the turning branch: random, but steers back when the heading has drifted. */
export function branchSign(heading: number, rng: Rng): 1 | -1 {
  const h = wrapAngle(heading);
  if (Math.abs(h) > 0.5) return h > 0 ? -1 : 1;
  return rng.sign();
}
