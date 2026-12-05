/*
 * The seek-and-find: now and then a bubble at the top shows a picture of
 * something that is coming along the line (a tractor, an eagle, a dolphin...).
 * When it comes into sight and the child taps it, a sticker flies into the
 * album and the voice says its word. When it passes untapped, nothing happens.
 * This decides when the next one comes; the game decides where.
 */
import type { Rng } from './rng';

/** Seconds of riding between two seek-and-find things. */
export const SEEK_EVERY: readonly [number, number] = [55, 100];
/** When there is no good place for it now (a station, a junction, a tunnel...), look again this soon. */
export const SEEK_RETRY_S = 2;
/** The first one comes this soon after the ride starts, so the child meets it early. */
export const SEEK_FIRST_S = 25;

export class SeekPlanner {
  /** Seconds of riding until the next thing is due. */
  due = SEEK_FIRST_S;

  constructor(private readonly rng: Rng) {}

  /** Count riding time (`moving`); true when the next thing should come now. */
  update(dt: number, moving: boolean): boolean {
    if (moving) this.due -= dt;
    return this.due <= 0;
  }

  /** It came: the next one after a while. */
  placed(): void {
    this.due = this.rng.range(SEEK_EVERY[0], SEEK_EVERY[1]);
  }

  /** No good place for it now: look again soon. */
  later(): void {
    this.due = SEEK_RETRY_S;
  }
}
