/*
 * Where roads go. A road beside the line never just stops in the grass: it
 * leads on beyond the horizon (out past the fog of every world), joins
 * another road, ends at a place to go to (a house with a turning loop), or
 * continues on the next piece of track. It crosses the line only at a level
 * crossing. A road that leads away from the line always turns away from the
 * way the line goes on (+x, where the track always heads back to), so track
 * that is laid later, further on, never runs across it.
 */
import type { Vec3 } from './math';

/** A road this far from every track has gone beyond the horizon: past the fog of every world (metres). */
export const HORIZON = 345;
/** Radius of the bend where a road turns away from the way ahead (metres). */
const BEND_R = 35;
/** Step between the points of a road arm (metres). */
export const ARM_STEP = 2;

/** How a road ends. */
export type RoadEnd =
  /** It runs on beyond the horizon. */
  | 'horizon'
  /** It runs on along the next piece of track (the city's avenue). */
  | 'continues'
  /** It joins another road (a side street, the road over a level crossing). */
  | 'joins'
  /** It ends where people go: a house or a farm with a turning loop in front. */
  | 'destination';

/**
 * The points of a road arm leaving (x, z) in direction `dir` (an angle, as
 * Pose.ang): straight for `straight` metres, then, if that direction leads
 * on ahead (+x), in a bend round to straight across (±z), and on until it
 * is `reach` metres out. `ok` is asked for every point; the arm stops before
 * the first one it refuses. Returns the points and whether it got all the way.
 */
export function roadArm(
  x: number,
  z: number,
  dir: number,
  straight: number,
  reach: number,
  ok: (x: number, z: number, along: number) => boolean,
  /** Past `reach`, it goes on (up to twice as far) until this says it is far enough from everything. */
  far: (x: number, z: number) => boolean = () => true,
): { points: Vec3[]; complete: boolean } {
  const points: Vec3[] = [];
  let a = dir;
  // Leading on ahead: bend round to straight across, never further back than that.
  const across = Math.sin(dir) >= 0 ? Math.PI / 2 : -Math.PI / 2;
  const turn = Math.cos(dir) > 0.02 ? across - a : 0;
  let px = x;
  let pz = z;
  let along = 0;
  while (along < reach || (along < reach * 2 && !far(px, pz))) {
    if (!ok(px, pz, along)) return { points, complete: false };
    points.push({ x: px, y: 0, z: pz });
    if (along >= straight && Math.abs(turn) > 0 && Math.abs(a - dir) < Math.abs(turn)) {
      a += Math.sign(turn) * Math.min(Math.abs(turn) - Math.abs(a - dir), ARM_STEP / BEND_R);
    }
    px += Math.cos(a) * ARM_STEP;
    pz += Math.sin(a) * ARM_STEP;
    along += ARM_STEP;
  }
  points.push({ x: px, y: 0, z: pz });
  return { points, complete: true };
}
