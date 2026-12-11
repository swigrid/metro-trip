/*
 * The sticker album: one page per world, each with a few stickers of things
 * from that world. A passenger who gets to their world gives the child a
 * sticker of it; a full page unlocks a special train in the depot. Nothing is
 * ever taken away again.
 */
import type { Rng } from './rng';
import { ALL_WORLDS, type WorldId } from './types';

/**
 * Stickers on each world's page, in the order they sit on it. The last one
 * is the world's seek-and-find thing (see SEEK): only spotting it on the way
 * and tapping it gives that sticker; travellers give the others.
 */
export const STICKERS = {
  meadow: ['cow', 'sheep', 'duck', 'windmill', 'tractor'],
  mountains: ['snowman', 'chalet', 'deer', 'fir', 'eagle'],
  sea: ['lighthouse', 'boat', 'crab', 'seagull', 'dolphin'],
  city: ['house', 'car', 'fireworks', 'crossing', 'helicopter'],
  desert: ['camel', 'cactus', 'pyramid', 'palm', 'jeep'],
  jungle: ['monkey', 'parrot', 'frog', 'flower', 'elephant'],
  harbor: ['ship', 'tug', 'crane', 'container', 'seaplane'],
  rainbow: ['rainbow', 'umbrella', 'cloud', 'balloon', 'butterfly'],
  // What jumps out of the presents (see christmas.ts), and the polar bear to spot.
  christmas: ['teddy', 'ball', 'toyTrain', 'jackInBox', 'polarBear'],
} as const satisfies Record<WorldId, readonly string[]>;

export type StickerId = (typeof STICKERS)[WorldId][number];

/** The thing of each world that now and then comes along the line, to spot and tap (the seek-and-find). */
export const SEEK = {
  meadow: 'tractor',
  mountains: 'eagle',
  sea: 'dolphin',
  city: 'helicopter',
  desert: 'jeep',
  jungle: 'elephant',
  harbor: 'seaplane',
  rainbow: 'butterfly',
  christmas: 'polarBear',
} as const satisfies Record<WorldId, StickerId>;

export type SeekKind = (typeof SEEK)[WorldId];
export const SEEK_KINDS: readonly SeekKind[] = ALL_WORLDS.map((w) => SEEK[w]);
export const isSeekKind = (v: unknown): v is SeekKind =>
  typeof v === 'string' && (SEEK_KINDS as readonly string[]).includes(v);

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
  christmas: 'steam-christmas',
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

/** The stickers travellers give in `world`: all but the seek-and-find one, unless the parent switched that off. */
export const travellerStickers = (world: WorldId, seek = true): StickerId[] =>
  STICKERS[world].filter((s) => !seek || s !== SEEK[world]);

/**
 * The sticker a traveller gives in `world`: one the page still lacks, or,
 * when only the seek-and-find one is missing or the page is full, any of the
 * others again (a new copy changes nothing). The seek-and-find sticker comes
 * only from spotting its thing on the way (unless the seek-and-find is off).
 */
export function stickerFor(world: WorldId, have: ReadonlySet<string>, rng: Rng, seek = true): StickerId {
  const mine = travellerStickers(world, seek);
  const want = mine.filter((s) => !have.has(s));
  return rng.pick(want.length ? want : mine);
}
