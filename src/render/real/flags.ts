/*
 * The realistic look of the landscape preview (ukážka krajiny, docs/ukazka-krajina.md):
 * only in the build with REAL=1, only in the mountains and the desert. `?stary` shows the
 * old look in the same build (the same line and the same places), to compare.
 */
import { REAL_BUILD } from '../../core/edition';
import type { WorldId } from '../../core/types';

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;

/** The realistic look is on in this run. */
export const REAL_ON: boolean = REAL_BUILD && !params?.has('stary');

/** The worlds that get the realistic look. */
export const REAL_WORLDS: readonly WorldId[] = ['mountains', 'desert'];

/** Does this world get the realistic look in this run? */
export const isReal = (w: WorldId): boolean => REAL_ON && REAL_WORLDS.includes(w);
