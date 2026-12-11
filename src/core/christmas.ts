/*
 * The Christmas world off the snowy mountains (worlds.ts): our own designs
 * in the mood of a snowy Christmas Eve at the North Pole. Everything here
 * runs by itself and nothing stops the ride; a tap only adds a little more.
 *
 *  - Santa's sleigh with his reindeer flies over the train now and then,
 *    loops the loop, drops presents and jingles. A tap on it: a big loop,
 *    "Ho ho ho!" and a shower of presents.
 *  - Presents land beside the line and on the platforms. A tap unwraps one:
 *    a toy jumps out (a teddy bear, a ball, a toy train, a jack-in-the-box)
 *    with confetti, the voice names it, and a toy the album still lacks
 *    flies onto the Christmas page.
 *  - Elves on a sledge burst out of a snowdrift and race the train.
 *  - The Christmas train, a steam express with lit windows, comes the other
 *    way on the second track, whistling, sparks flying from its chimney.
 *
 * This file holds the plain rules (what is in a present, when the sleigh,
 * the elves and the express come); the drawing is in render/ and the game
 * puts it together.
 */
import { STICKERS, type StickerId } from './album';
import type { Rng } from './rng';

/** What can jump out of a present: the toys of the Christmas page (the polar bear is to spot, not unwrap). */
export const SURPRISES = ['teddy', 'ball', 'toyTrain', 'jackInBox'] as const satisfies readonly StickerId[];
export type Surprise = (typeof SURPRISES)[number];

/**
 * The toy in the next present: one the album still lacks while there is one
 * (the child fills the page by unwrapping), otherwise any, but not the same
 * toy twice in a row.
 */
export function surpriseFor(have: ReadonlySet<string>, rng: Rng, last: Surprise | null = null): Surprise {
  const lacking = SURPRISES.filter((s) => !have.has(s) && s !== last);
  if (lacking.length) return rng.pick(lacking);
  const others = SURPRISES.filter((s) => s !== last);
  return rng.pick(others.length ? others : SURPRISES);
}

/** Presents lying about at once at most (the iPad stays smooth). */
export const MAX_PRESENTS = 9;
/** Presents the sleigh drops on its way over, and how many a tap on it showers down. */
export const DROP_PRESENTS = 2;
export const SHOWER_PRESENTS = 4;

/** Seconds after the train enters the Christmas world until the sleigh comes the first time... */
export const SLEIGH_FIRST_S = 5;
/** ...and between its flights later on (a random time in this range). */
export const SLEIGH_GAP_S = { min: 26, max: 42 } as const;
/** The elves race the train this often (seconds), the first time a while after the sleigh. */
export const ELVES_FIRST_S = 24;
export const ELVES_GAP_S = { min: 45, max: 70 } as const;
/** The Christmas train comes the other way this soon after entering, then every so often. */
export const EXPRESS_FIRST_S = 16;
export const EXPRESS_GAP_S = { min: 70, max: 100 } as const;

/** Anything that comes now and then while the train is in the Christmas world. */
export class Every {
  /** Seconds until it is due. */
  due: number;
  private wasIn = false;

  constructor(
    private readonly rng: Rng,
    private readonly first: number,
    private readonly gap: { min: number; max: number },
  ) {
    this.due = first;
  }

  /**
   * Count down while `inWorld` (and `free`, nothing else of its kind going
   * on); returns true when it is due now. Entering the world brings it soon.
   */
  update(dt: number, inWorld: boolean, free = true): boolean {
    if (inWorld && !this.wasIn) this.due = Math.min(this.due, this.first);
    this.wasIn = inWorld;
    if (!inWorld || !free) return false;
    this.due -= dt;
    return this.due <= 0;
  }

  /** It happened: the next time is a while off. */
  done(): void {
    this.due = this.rng.range(this.gap.min, this.gap.max);
  }

  /** It could not happen now (no room for it): try again shortly. */
  later(seconds = 3): void {
    this.due = seconds;
  }
}

/** Every toy of the Christmas page is one a present may hold (tests). */
export const pageToys = (): StickerId[] => STICKERS.christmas.filter((s) => s !== 'polarBear');
