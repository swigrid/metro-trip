/* The big moments of the worlds (core/scenic.ts): what each lays on the ground plan and builds. */
import type { Piece } from '../../core/path';
import type { SiteMap } from '../../core/site';
import type { MomentCtx, MomentView } from './common';
import { buildArch, buildCliff, buildLift, layLift, liftCore } from './coast';
import { buildCanyon, buildFalls, buildRiver } from './crossings';
import { buildLoop, layLoop, loopCore } from './loop';
import { buildValley, layValley, valleyCore } from './valley';

export type { MomentCtx, MomentView } from './common';
export { liftOpening, CLIFF_SEA } from './coast';

/** Moments whose line crosses a valley cut into the ground (see valley.ts). */
const VALLEYS = new Set(['valley', 'canyon', 'falls', 'river']);

/**
 * The ground a moment cannot do without, known as soon as the piece is
 * planned: the other branch of its junction must keep off it (see pieceFits).
 */
export function momentCore(piece: Piece): [number, number, number][] {
  const id = piece.scenic?.id;
  if (!id) return [];
  if (VALLEYS.has(id)) return valleyCore(piece);
  if (id === 'loop') return loopCore(piece);
  if (id === 'lift') return liftCore(piece);
  return [];
}

/**
 * Lay the moment on the ground plan when its piece is laid (before anything
 * is built, so other pieces keep their scenery, roads and rivers off it).
 * `free` says whether ground `r` metres round (x, z) is still free for it.
 */
export function layMoment(
  piece: Piece,
  site: SiteMap,
  owner: number,
  free: (x: number, z: number, r: number) => boolean,
): void {
  const id = piece.scenic?.id;
  if (!id) return;
  if (VALLEYS.has(id)) layValley(piece, site, owner, free);
  else if (id === 'loop') layLoop(piece, site, owner);
  else if (id === 'lift') layLift(piece, site, owner);
}

/** Build the moment of a scenic piece, a few parts per step. */
export function* buildMoment(ctx: MomentCtx): Generator<void, MomentView | null, void> {
  switch (ctx.piece.scenic?.id) {
    case 'valley':
      return yield* buildValley(ctx);
    case 'loop':
      return yield* buildLoop(ctx);
    case 'canyon':
      return yield* buildCanyon(ctx);
    case 'river':
      return yield* buildRiver(ctx);
    case 'falls':
      return yield* buildFalls(ctx);
    case 'cliff':
      return yield* buildCliff(ctx);
    case 'lift':
      return yield* buildLift(ctx);
    case 'arch':
      return yield* buildArch(ctx);
    default:
      return null;
  }
}
