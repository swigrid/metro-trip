import { describe, expect, it } from 'vitest';
import { STICKERS, stickerFor, travellerStickers } from '../src/core/album';
import {
  FAVOURITE_MIN,
  favouriteWorld,
  FRIEND,
  FRIEND_KINDS,
  friendDest,
  friendHome,
  GROW_AT,
  GROWS,
  grownThings,
  growth,
  PEEK,
  pullWeight,
  type WorldCounts,
} from '../src/core/lure';
import { Passengers, travellerLook } from '../src/core/passengers';
import { Rng } from '../src/core/rng';
import { parseSave, SaveStore, type KeyValueStore } from '../src/core/save';
import { ALL_WORLDS, type WorldId } from '../src/core/types';
import { phrase } from '../src/audio/phrases';

const memory = (): KeyValueStore => {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
};
const TRAINS = ['green'];
const count = <T>(xs: T[], x: T) => xs.filter((y) => y === x).length;

describe('the favourite world', () => {
  it('is the world with the most stations served, once it has a few', () => {
    expect(favouriteWorld({})).toBeNull();
    expect(favouriteWorld({ mountains: FAVOURITE_MIN - 1 })).toBeNull();
    expect(favouriteWorld({ mountains: FAVOURITE_MIN, sea: 1 })).toBe('mountains');
    expect(favouriteWorld({ mountains: 4, sea: 9, city: 9 })).toBe('sea');
  });

  it('counts every station served in its world, kept in the save, gone when starting over', () => {
    const mem = memory();
    const s = new SaveStore(mem, 'meadow', TRAINS);
    for (let i = 0; i < 5; i++) s.stationServed(ALL_WORLDS, 'mountains');
    s.stationServed(ALL_WORLDS, 'sea');
    // With the worlds opening switched off, stations still count for the favourite.
    s.stationServed(ALL_WORLDS, 'mountains', false);
    expect(s.data.worldStations).toEqual({ mountains: 6, sea: 1 });
    expect(s.data.stations).toBe(6);
    const again = new SaveStore(mem, 'meadow', TRAINS);
    expect(favouriteWorld(again.data.worldStations)).toBe('mountains');
    again.resetProgress('meadow');
    expect(again.data.worldStations).toEqual({});
  });

  it('a save from before (0.14) has no favourite yet; rubbish in the counts does no harm', () => {
    const old = parseSave(JSON.stringify({ version: 2, visited: ['meadow', 'sea'] }), 'meadow', TRAINS);
    expect(old.worldStations).toEqual({});
    expect(old.settings.features).toMatchObject({ peek: true, friend: true, pull: true, grow: true });
    const bad = parseSave(
      JSON.stringify({ worldStations: { mars: 5, sea: -2, city: 'x', mountains: 7.6 } }),
      'meadow',
      TRAINS,
    );
    expect(bad.worldStations).toEqual({ mountains: 7 });
  });

  it('each switch of the luring is the parent’s, and stays', () => {
    const mem = memory();
    const s = new SaveStore(mem, 'meadow', TRAINS);
    for (const k of ['peek', 'friend', 'pull', 'grow'] as const) {
      s.setFeature(k, false);
      expect(new SaveStore(mem, 'meadow', TRAINS).data.settings.features[k]).toBe(false);
    }
  });
});

describe('a friend from the favourite world', () => {
  it('every world has its friend, each a different one, with its word', () => {
    expect(new Set(FRIEND_KINDS).size).toBe(ALL_WORLDS.length);
    expect(FRIEND.mountains).toBe('snowman');
    for (const w of ALL_WORLDS) expect(friendHome(FRIEND[w])).toBe(w);
    expect(phrase('passenger', 'hooray')).toBe('Hooray!');
  });

  it('wants to see a world the child seldom rides in: never its home or where it gets on', () => {
    const counts: WorldCounts = { mountains: 20, meadow: 6, sea: 0, city: 1 };
    const worlds: WorldId[] = ['meadow', 'mountains', 'sea', 'city'];
    const rng = new Rng(5);
    const picks: WorldId[] = [];
    for (let i = 0; i < 400; i++) picks.push(friendDest('mountains', 'city', worlds, counts, rng)!);
    expect(new Set(picks)).toEqual(new Set(['meadow', 'sea']));
    // The sea (never ridden) far more often than the meadow.
    expect(count(picks, 'sea')).toBeGreaterThan(count(picks, 'meadow') * 10);
    expect(friendDest('mountains', 'sea', ['mountains', 'sea'], counts, rng)).toBeNull();
  });

  it('rides along as a passenger to that world', () => {
    const p = new Passengers(new Rng(1));
    const look = { ...travellerLook(new Rng(2)), friend: 'snowman' as const };
    const r = p.board('mountains', look, ['desert'])!;
    expect(r.dest).toBe('desert');
    expect(p.friendAboard).toBe(true);
    expect(p.alight('desert')).toEqual([r]);
    expect(p.friendAboard).toBe(false);
  });
});

describe('a full album page pulls elsewhere', () => {
  it('a full page is wanted rarely, a page with more gaps more', () => {
    expect(pullWeight(0)).toBeLessThan(0.5);
    expect(pullWeight(1)).toBeGreaterThan(pullWeight(0) * 5);
    expect(pullWeight(4)).toBeGreaterThan(pullWeight(1));
    expect(pullWeight(9)).toBe(pullWeight(4));
  });

  it('travellers rather go where the album still has gaps, and bring one of them', () => {
    const have = new Set([...travellerStickers('mountains'), ...travellerStickers('sea')]);
    const missing = (w: WorldId) => travellerStickers(w).filter((id) => !have.has(id)).length;
    const rng = new Rng(9);
    const dests: WorldId[] = [];
    for (let i = 0; i < 300; i++) {
      const p = new Passengers(rng);
      const r = p.board(
        'meadow',
        travellerLook(rng),
        ['meadow', 'mountains', 'sea', 'city'],
        undefined,
        (w) => pullWeight(missing(w)),
      )!;
      dests.push(r.dest);
    }
    // The city's page has gaps; the full pages of the mountains and the sea only now and then.
    expect(count(dests, 'city')).toBeGreaterThan(200);
    expect(count(dests, 'mountains') + count(dests, 'sea')).toBeGreaterThan(0);
    // The sticker they bring fills a gap (it shows as a silhouette in their bubble).
    const gift = stickerFor('city', have, rng);
    expect(have.has(gift)).toBe(false);
    expect(STICKERS.city).toContain(gift);
  });
});

describe('the peek and the growing world', () => {
  it('every world has something to peek out of it, a sticker of its own page', () => {
    for (const w of ALL_WORLDS) expect(STICKERS[w] as readonly string[]).toContain(PEEK[w].art);
    expect(PEEK.sea).toEqual({ art: 'dolphin', move: 'leap' });
    expect(PEEK.desert.move).toBe('sway');
  });

  it('only the favourite world grows, one more thing at each stage', () => {
    const counts: WorldCounts = { mountains: GROW_AT[0] - 1, sea: 2 };
    expect(growth('mountains', counts)).toBe(0);
    counts.mountains = GROW_AT[0];
    expect(growth('mountains', counts)).toBe(1);
    expect(grownThings('mountains', 1)).toEqual(['sledges']);
    counts.mountains = GROW_AT[2] + 50;
    expect(growth('mountains', counts)).toBe(3);
    expect(grownThings('mountains', 3)).toEqual(['sledges', 'snowBlower', 'aurora']);
    // The sea is not the favourite: nothing grows there.
    expect(growth('sea', counts)).toBe(0);
  });

  it('three things for every world, each a word the voice can say when tapped (or a sky)', () => {
    for (const w of ALL_WORLDS) expect(GROWS[w]).toHaveLength(3);
    for (const k of [
      'sledge',
      'snowBlower',
      'kite',
      'rabbit',
      'surfer',
      'whale',
      'bigWheel',
      'airship',
      'waterfall',
    ] as const)
      expect(phrase('tap', k)).toMatch(/^(An? [a-z ]+|[A-Z][a-z]+!)$/);
  });
});
