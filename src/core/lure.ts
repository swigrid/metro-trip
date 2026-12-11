/*
 * Luring into other worlds (first in the preview): four gentle pulls towards
 * worlds the child rides to less, each with its own switch in the parent
 * menu. None of them ever forces anything: the child still picks every
 * junction, and nothing is lost by staying where it likes it best.
 *
 *  - peek: behind a junction button that leads into another world, a little
 *    window into it peeks out (a dolphin leaps, palms sway, a monkey swings).
 *  - friend: a friend from the child's favourite world (a snowman from the
 *    mountains, a sheep from the meadow...) waits on a platform and wants to
 *    visit a world the child seldom goes to; there it hops for joy.
 *  - pull: once a world's album page is full, travellers rather want to go to
 *    worlds whose pages still have gaps, and their bubble shows the gap (the
 *    silhouette of the sticker they will give).
 *  - grow: the favourite world grows: new things turn up there the more the
 *    child rides in it (sledging children, a snow blower, northern lights...).
 *
 * The favourite world is the one with the most stations served (doors
 * opened), counted per world in the save.
 */
import type { StickerId } from './album';
import type { Rng } from './rng';
import { ALL_WORLDS, type WorldId } from './types';

/** Stations served in each world (doors opened there). */
export type WorldCounts = Partial<Record<WorldId, number>>;

/** A world is the favourite only once the child has served this many stations in it. */
export const FAVOURITE_MIN = 3;

/** The world with the most stations served (the first of equals), or null before any has FAVOURITE_MIN. */
export function favouriteWorld(counts: WorldCounts): WorldId | null {
  let best: WorldId | null = null;
  for (const w of ALL_WORLDS) {
    const n = counts[w] ?? 0;
    if (n >= FAVOURITE_MIN && n > (best ? (counts[best] ?? 0) : 0)) best = w;
  }
  return best;
}

// ---------- the friend ----------

/** Who comes along from each world as the child's friend. */
export const FRIEND = {
  meadow: 'sheep',
  mountains: 'snowman',
  sea: 'crab',
  city: 'dog',
  desert: 'camel',
  jungle: 'monkey',
  harbor: 'cat',
  rainbow: 'duck',
  christmas: 'reindeer',
} as const satisfies Record<WorldId, string>;

export type FriendKind = (typeof FRIEND)[WorldId];
export const FRIEND_KINDS: readonly FriendKind[] = ALL_WORLDS.map((w) => FRIEND[w]);

/** The world a friend comes from. */
export const friendHome = (kind: FriendKind): WorldId => ALL_WORLDS.find((w) => FRIEND[w] === kind)!;

/** How often the one waiting on a platform is the friend rather than a traveller. */
export const FRIEND_CHANCE = 0.3;

/**
 * Where the friend from `home` wants to go from a station in `here`: one of
 * the open `worlds` other than these two, rather one the child has ridden in
 * little (half as likely with every station more). Null when there is none.
 */
export function friendDest(
  home: WorldId,
  here: WorldId,
  worlds: readonly WorldId[],
  counts: WorldCounts,
  rng: Rng,
): WorldId | null {
  const away = worlds.filter((w) => w !== home && w !== here);
  if (!away.length) return null;
  const least = Math.min(...away.map((w) => counts[w] ?? 0));
  return rng.weighted(away.map((w) => [w, 0.5 ** Math.min(8, (counts[w] ?? 0) - least)] as const));
}

// ---------- the pull of gaps in the album ----------

/**
 * How much a traveller wants to go to a world, with the pull on: little to a
 * world whose page is full, more the more stickers its page still lacks.
 * (`missing` counts only the stickers travellers give.)
 */
export function pullWeight(missing: number): number {
  return missing <= 0 ? 0.15 : 1 + Math.min(missing, 4);
}

// ---------- the peek ----------

export type PeekMove = 'leap' | 'sway' | 'fly' | 'pop' | 'sail' | 'swing' | 'hop';

/** What peeks out of each world behind a junction button, and how it moves. */
export const PEEK: Record<WorldId, { art: StickerId; move: PeekMove }> = {
  meadow: { art: 'sheep', move: 'hop' },
  mountains: { art: 'eagle', move: 'fly' },
  sea: { art: 'dolphin', move: 'leap' },
  city: { art: 'fireworks', move: 'pop' },
  desert: { art: 'palm', move: 'sway' },
  jungle: { art: 'monkey', move: 'swing' },
  harbor: { art: 'ship', move: 'sail' },
  rainbow: { art: 'butterfly', move: 'fly' },
  christmas: { art: 'jackInBox', move: 'pop' },
};

// ---------- the favourite world grows ----------

/** Stations served in the favourite world for each further thing to turn up there. */
export const GROW_AT = [5, 12, 20] as const;

/** How far the favourite world has grown (0 to 3); other worlds do not grow. */
export function growth(world: WorldId, counts: WorldCounts): number {
  if (favouriteWorld(counts) !== world) return 0;
  const n = counts[world] ?? 0;
  return GROW_AT.filter((at) => n >= at).length;
}

/** What turns up in each world as it grows, one more at each stage. */
export const GROWS = {
  meadow: ['kites', 'balloons', 'rabbits'],
  mountains: ['sledges', 'snowBlower', 'aurora'],
  sea: ['surfers', 'regatta', 'whale'],
  city: ['bigWheel', 'airship', 'fireworks'],
  desert: ['caravan', 'oasis', 'balloons'],
  jungle: ['parrots', 'waterfall', 'elephants'],
  harbor: ['seagulls', 'cruiseShip', 'fireworks'],
  rainbow: ['butterflies', 'balloons', 'doubleRainbow'],
  christmas: ['skaters', 'gingerbreadMen', 'fireworks'],
} as const satisfies Record<WorldId, readonly [string, string, string]>;

export type GrowThing = (typeof GROWS)[WorldId][number];

/** The things a world has at growth stage `stage`. */
export const grownThings = (world: WorldId, stage: number): GrowThing[] =>
  GROWS[world].slice(0, Math.max(0, Math.min(3, stage)));
