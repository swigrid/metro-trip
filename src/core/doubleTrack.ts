/*
 * The line is double track all the way: our train keeps right, and the
 * second track, where trains come the other way, runs alongside on the left.
 * Everything beside the line (scenery, water, roads) keeps clear of both.
 */

/** Distance between the centres of the two tracks (metres), as on a real double-track line. */
export const TRACK_GAP = 4;
/** The second track lies on this side of our direction of travel (1 = right, -1 = left). */
export const SECOND_SIDE = -1 as const;
/** Lateral offset of the second track's centre from ours (right is positive). */
export const SECOND_LAT = SECOND_SIDE * TRACK_GAP;
/**
 * Station platforms stand on the side away from the second track, so our
 * doors open onto the platform and a train coming the other way passes
 * behind ours: it never covers the doors or the camera that shows them.
 */
export const PLATFORM_SIDE = -SECOND_SIDE as 1 | -1;
/** Half the length of a station platform (metres). */
export const PLATFORM_HALF = 23;

/**
 * A lateral distance measured from the edge of the line instead of from our
 * track: on the second track's side it is pushed out past that track, so
 * scenery designed for a single track keeps the same distance from the line.
 */
export const outward = (lateral: number): number =>
  lateral * SECOND_SIDE > 0 ? lateral + SECOND_LAT : lateral;
