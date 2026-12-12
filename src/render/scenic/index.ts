/* The big moments of the worlds (core/scenic.ts): what each lays on the ground plan and builds. */
import type { Piece } from '../../core/path';
import type { SiteMap } from '../../core/site';
import type { MomentCtx, MomentView } from './common';
import { buildLoop, layLoop, loopCore } from './loop';
import { buildValley, layValley, valleyCore } from './valley';

export type { MomentCtx, MomentView } from './common';

/**
 * The ground a moment cannot do without, known as soon as the piece is
 * planned: the other branch of its junction must keep off it (see pieceFits).
 */
export function momentCore(piece: Piece): [number, number, number][] {
  switch (piece.scenic?.id) {
    case 'valley':
      return valleyCore(piece);
    case 'loop':
      return loopCore(piece);
    default:
      return [];
  }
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
  switch (piece.scenic?.id) {
    case 'valley':
      layValley(piece, site, owner, free);
      break;
    case 'loop':
      layLoop(piece, site, owner);
      break;
  }
}

/** Build the moment of a scenic piece, a few parts per step. */
export function* buildMoment(ctx: MomentCtx): Generator<void, MomentView | null, void> {
  switch (ctx.piece.scenic?.id) {
    case 'valley':
      return yield* buildValley(ctx);
    case 'loop':
      return yield* buildLoop(ctx);
    default:
      return null;
  }
}
