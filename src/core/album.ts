/*
 * The sticker album: one page per world, each with a few stickers of things
 * from that world. A passenger who gets to their world gives the child a
 * sticker of it; a full page unlocks a special train in the depot. Nothing is
 * ever taken away again.
 */
import type { Rng } from './rng';
import { ALL_WORLDS, type WorldId } from './types';

/** Stickers on each world's page, in the order they sit on it. */
export const STICKERS = {
  meadow: ['cow', 'sheep', 'duck', 'windmill'],
  mountains: ['snowman', 'chalet', 'deer', 'fir'],
  sea: ['lighthouse', 'boat', 'crab', 'seagull'],
  city: ['house', 'car', 'fireworks', 'crossing'],
  desert: ['camel', 'cactus', 'pyramid', 'palm'],
  jungle: ['monkey', 'parrot', 'frog', 'flower'],
  harbor: ['ship', 'tug', 'crane', 'container'],
  rainbow: ['rainbow', 'umbrella', 'cloud', 'balloon'],
} as const satisfies Record<WorldId, readonly string[]>;

export type StickerId = (typeof STICKERS)[WorldId][number];

/** The special train a full page unlocks in the depot (train set ids, see render/trainSets.ts). */
export const PAGE_TRAIN: Record<WorldId, string> = {
  meadow: 'tram',
  mountains: 'plough',
  sea: 'steam-seaside',
  city: 'night',
  desert: 'steam-gold',
  jungle: 'steam-jungle',
  harbor: 'steam-harbour',
  rainbow: 'rainbow',
};

/** The page whose stickers unlock a special train, or null for the trains there from the start. */
export function trainPage(trainId: string): WorldId | null {
  return ALL_WORLDS.find((w) => PAGE_TRAIN[w] === trainId) ?? null;
}

export const ALL_STICKERS: readonly StickerId[] = ALL_WORLDS.flatMap((w) => STICKERS[w]);

export const isStickerId = (v: unknown): v is StickerId =>
  typeof v === 'string' && (ALL_STICKERS as readonly string[]).includes(v);

/** The world whose page a sticker belongs on. */
export function stickerWorld(id: StickerId): WorldId {
  return ALL_WORLDS.find((w) => (STICKERS[w] as readonly string[]).includes(id))!;
}

/** The stickers of a world the child does not have yet. */
export function missing(world: WorldId, have: ReadonlySet<string>): StickerId[] {
  return STICKERS[world].filter((s) => !have.has(s));
}

export const pageFull = (world: WorldId, have: ReadonlySet<string>): boolean =>
  missing(world, have).length === 0;

/**
 * The sticker a passenger gives in `world`: one the page still lacks, or,
 * once the page is full, any of its stickers again (a new copy changes nothing).
 */
export function stickerFor(world: WorldId, have: ReadonlySet<string>, rng: Rng): StickerId {
  const want = missing(world, have);
  return rng.pick(want.length ? want : [...STICKERS[world]]);
}
