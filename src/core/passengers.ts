/*
 * Passengers with a destination. At a station a traveller may get on with a
 * bubble showing a pictogram of the world they want to go to. When the child
 * takes the junction into that world, the traveller gets off at the next
 * station there, waves and gives a sticker. Any other choice (or none) is
 * fine too: the traveller simply stays on and waits for another junction.
 */
import type { StickerId } from './album';
import type { FriendKind } from './lure';
import type { Rng } from './rng';
import type { WorldId } from './types';

/** At most this many travellers ride at once. */
export const MAX_RIDERS = 2;
/** With one traveller on board, a second one gets on at a station this often. */
export const SECOND_RIDER_CHANCE = 0.4;

/** How a traveller looks (hat, backpack...), the same on the platform, in the badge and when getting off. */
export interface TravellerLook {
  shirt: number;
  trousers: number;
  hat: number;
  bag: number;
  skin: number;
  hair: number;
  /** Not a traveller but a friend from the favourite world (see lure.ts). */
  friend?: FriendKind;
}

const SHIRTS = [0xe84393, 0x2e86de, 0x2ea84f, 0xf39c12, 0x8e44ad, 0x16a085, 0xd8342b];
const TROUSERS = [0x2d3a4f, 0x4a3a2a, 0x3b4a6b, 0x2b2f36];
const HATS = [0xffd23f, 0xd8342b, 0x2e86de, 0xffffff, 0x2ea84f, 0xff8a3d];
const BAGS = [0xc0392b, 0x2e86de, 0xf39c12, 0x6b4a2a, 0x8e44ad];
const SKINS = [0xf1c6a5, 0xd9a47c, 0xa8724f, 0x7a4e32];
const HAIR = [0x2b1d14, 0x6b4a2a, 0xd9b46c, 0x1a1a1a, 0xa0522d];

export function travellerLook(rng: Rng): TravellerLook {
  const shirt = rng.pick(SHIRTS);
  return {
    shirt,
    trousers: rng.pick(TROUSERS),
    // Hat and backpack never in the shirt's colour, so the traveller stands out.
    hat: rng.pick(HATS.filter((c) => c !== shirt)),
    bag: rng.pick(BAGS.filter((c) => c !== shirt)),
    skin: rng.pick(SKINS),
    hair: rng.pick(HAIR),
  };
}

export interface Rider {
  id: number;
  /** The world the traveller wants to go to (shown in the bubble). */
  dest: WorldId;
  /** Where the traveller got on. */
  from: WorldId;
  look: TravellerLook;
  /** The sticker they will give, when it was settled as they got on (their bubble showed its gap). */
  gift?: StickerId;
}

export class Passengers {
  readonly riders: Rider[] = [];
  /** The parent's switch: when off, nobody gets on. */
  enabled = true;
  private nextId = 1;

  constructor(private readonly rng: Rng) {}

  /** The travellers who get off at a station in `world`; they leave the train. */
  alight(world: WorldId): Rider[] {
    const off = this.riders.filter((r) => r.dest === world);
    for (const r of off) this.riders.splice(this.riders.indexOf(r), 1);
    return off;
  }

  /**
   * Does the traveller waiting at a station in `world` get on, and where to?
   * The destination is one of `worlds` other than this one, rather a world no
   * other traveller is heading for, and rather one whose album page `full`
   * says is not full yet (or as `weight` says, when given). Returns the new
   * rider, or null when nobody gets on.
   */
  board(
    world: WorldId,
    look: TravellerLook,
    worlds: readonly WorldId[],
    full: (w: WorldId) => boolean = () => false,
    weight: (w: WorldId) => number = (w) => (full(w) ? 1 : 3),
  ): Rider | null {
    // Travellers who get off here make room first.
    const staying = this.riders.filter((r) => r.dest !== world).length;
    if (!this.enabled || staying >= MAX_RIDERS) return null;
    // A friend always comes along when there is room; a second traveller only now and then.
    if (staying > 0 && !look.friend && !this.rng.chance(SECOND_RIDER_CHANCE)) return null;
    const away = worlds.filter((w) => w !== world);
    if (!away.length) return null;
    const free = away.filter((w) => !this.riders.some((r) => r.dest === w));
    const pool = free.length ? free : away;
    const dest = this.rng.weighted(pool.map((w) => [w, weight(w)] as const));
    const rider: Rider = { id: this.nextId++, dest, from: world, look };
    this.riders.push(rider);
    return rider;
  }

  /** A friend from the favourite world rides along. */
  get friendAboard(): boolean {
    return this.riders.some((r) => !!r.look.friend);
  }

  /** Worlds the travellers want to go to (for the junctions ahead), each once. */
  get destinations(): WorldId[] {
    return [...new Set(this.riders.map((r) => r.dest))];
  }

  /** Everybody leaves (a new day, or the parent switched travellers off). */
  clear(): void {
    this.riders.length = 0;
  }
}
