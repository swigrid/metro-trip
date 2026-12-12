/*
 * The big moments of every world ("veľkolepé zábery"): one long piece of
 * track per world built round something grand, a viaduct over a deep valley
 * with a waterfall, a loop round a mountain over its own track... The camera
 * cuts to a film shot of it while the train rides through (render/film.ts),
 * and then glides back to the child's own view. The train never stops.
 *
 * A moment comes at most once per ride through a world: the route lays it as
 * the straight on of the first junction after the world's first station (see
 * Route), and again only after the train has been in another world.
 */
import type { IndexRange, PieceFeatures } from './trackPlan';
import type { WorldId } from './types';

export type MomentId = 'valley' | 'loop' | 'cliff' | 'river' | 'canyon' | 'falls' | 'lift' | 'arch';

export interface ScenicDef {
  id: MomentId;
  /** Height of the formation at each control point (index 0..steps); both ends at ground level. */
  heights: readonly number[];
  /**
   * Heading change before each step (index 1..steps; 0 is unused). A number
   * is exact (negative turns left), `null` a gentle random bend as on plain
   * track.
   */
  turns: readonly (number | null)[];
  /** Feature ranges the rest of the game already knows (a viaduct, a tunnel...). */
  features: PieceFeatures;
  /** The grand part (control indices): nothing else of the line stands there (no signal, no seek thing). */
  span: IndexRange;
  /**
   * The junction this piece starts at turns off to this side (1 = right),
   * away from what the moment needs room for (the loop, the head of the valley).
   */
  branch: 1 | -1;
  /** The film shot starts when the front of the train reaches this control index. */
  filmAt: number;
}

/** Gentle random bend (as on plain track). */
const R = null;
/** The loop round the mountain: its crossing angle and its 13 steps of turning left. */
const LOOP_CROSS = 0.7;
const LOOP_STEPS = 13;
const LOOP_TURN = -(2 * Math.PI - LOOP_CROSS) / LOOP_STEPS;

export const SCENIC: Partial<Record<WorldId, ScenicDef>> = {
  /*
   * Meadows: the line stays level and crosses a deep green valley on a tall
   * stone viaduct of two tiers of arches; at the head of the valley, off to
   * the right, a waterfall comes down a rocky cliff and its river flows under
   * the viaduct away to the left, beyond the horizon.
   */
  meadow: {
    id: 'valley',
    heights: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    turns: [0, 0, R, R, 0, 0, 0, 0, 0, 0, R, R, R, R, R, R],
    features: { viaduct: [4.3, 8.7] },
    span: [3.6, 9.4],
    branch: 1,
    filmAt: 4.4,
  },
  /*
   * Mountains: the line climbs gently (3 %) round a snowy peak in a loop to
   * the left and crosses over its own track on a stone viaduct, then runs
   * down under an avalanche gallery whose arched windows look out over the
   * valley.
   */
  mountains: {
    id: 'loop',
    heights: [
      0, 0, 0, 0, 0.6, 1.2, 1.8, 2.4, 3, 3.6, 4.2, 4.8, 5.4, 6, 6.6, 7.2, 7.8, 8.4, 8.6, 8.6, 7.9, 6.6, 5,
      3.4, 1.9, 0.7, 0, 0,
    ],
    turns: [
      0,
      0,
      0,
      -LOOP_CROSS / 2,
      0,
      ...Array<number>(LOOP_STEPS).fill(LOOP_TURN),
      0,
      -LOOP_CROSS / 2,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
    ],
    features: { viaduct: [15.2, 19.4], tunnel: [19.7, 23.7] },
    span: [1, 26],
    branch: 1,
    filmAt: 16.5,
  },
};

/** Straight over the middle of a level piece of 16 steps (a valley crossed on a bridge). */
const LEVEL16 = Array<number>(17).fill(0);
const STRAIGHT16: (number | null)[] = [0, 0, R, R, 0, 0, 0, 0, 0, 0, 0, R, R, R, R, R, R];

Object.assign(SCENIC, {
  /*
   * The sea: the line climbs gently onto a headland and runs along the top of
   * a rock cliff over the water; a lighthouse stands out on the point, its
   * beam turning into the dusk.
   */
  sea: {
    id: 'cliff',
    heights: [0, 0, 0, 0.8, 2.1, 3.6, 5, 6.1, 6.6, 6.6, 6.1, 5, 3.6, 2.1, 0.8, 0, 0],
    turns: [0, 0, R, R, 0, 0, 0, 0, 0, 0, 0, 0, R, R, R, R, R],
    features: {},
    span: [3, 13],
    branch: -1,
    filmAt: 5.4,
  },
  /*
   * The city at night: a suspension bridge with lit cables and red lights on
   * its towers carries the line over a river deep in its walled valley,
   * between skyscrapers on both banks.
   */
  city: {
    id: 'river',
    heights: LEVEL16,
    turns: STRAIGHT16,
    features: { viaduct: [3.4, 9.6] },
    span: [2.8, 10.2],
    branch: -1,
    filmAt: 4.4,
  },
  /*
   * The desert: a long steel trestle over a deep canyon of red rock bands;
   * a sandstorm rolls past beside it.
   */
  desert: {
    id: 'canyon',
    heights: LEVEL16,
    turns: STRAIGHT16,
    features: { viaduct: [3.4, 9.6] },
    span: [2.8, 10.2],
    branch: 1,
    filmAt: 5.4,
  },
  /*
   * The jungle: a steel arch bridge over a ravine right in front of a giant
   * waterfall, then under a rock overhang behind a curtain of falling water.
   */
  jungle: {
    id: 'falls',
    heights: LEVEL16,
    turns: [0, 0, R, R, 0, 0, 0, 0, 0, 0, 0, 0, R, R, R, R, R],
    features: { viaduct: [4.3, 7.7], tunnel: [8.5, 11] },
    span: [3.6, 11.5],
    branch: 1,
    filmAt: 5.8,
  },
  /*
   * The harbour: a vertical lift bridge over a canal from the basin to an
   * inner dock. Its span stands up while a ship sails through, and comes down
   * in good time before the train.
   */
  harbor: {
    id: 'lift',
    heights: LEVEL16,
    turns: [0, 0, R, R, 0, 0, 0, 0, 0, 0, 0, 0, R, R, R, R, R],
    features: { viaduct: [9.55, 10.65] },
    span: [1.5, 11.5],
    branch: -1,
    filmAt: 2.45,
  },
  /*
   * The rain: the line runs under a great rainbow standing over it, the
   * rails shine wet, and puddles beside them mirror the rainbow.
   */
  rainbow: {
    id: 'arch',
    heights: LEVEL16,
    turns: [0, 0, R, R, R, 0, 0, 0, 0, 0, 0, R, R, R, R, R, R],
    features: {},
    span: [4, 12],
    branch: 1,
    filmAt: 5,
  },
} satisfies Partial<Record<WorldId, ScenicDef>>);

/** The moment of a world, if it has one. */
export const scenicOf = (world: WorldId): ScenicDef | undefined => SCENIC[world];

/** Seconds of the film shot of every moment before it glides back to the child's view. */
export const SCENIC_FILM_S = 7.6;
