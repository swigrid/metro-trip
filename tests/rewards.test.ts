import { describe, expect, it } from 'vitest';
import {
  SEEK,
  ALL_STICKERS,
  missing,
  PAGE_TRAIN,
  pageFull,
  STICKERS,
  stickerFor,
  stickerWorld,
  trainPage,
} from '../src/core/album';
import { MAX_RIDERS, Passengers, travellerLook, type TravellerLook } from '../src/core/passengers';
import { Rng } from '../src/core/rng';
import { Route } from '../src/core/route';
import { ALL_WORLDS, type WorldId } from '../src/core/types';
import { phrase } from '../src/audio/phrases';
import { ALL_SETS, SPECIAL_IDS, TRAIN_IDS, trainSet } from '../src/render/trainSets';

const LOOK: TravellerLook = travellerLook(new Rng(1));
const WORLDS4: WorldId[] = ['meadow', 'mountains', 'sea', 'city'];

describe('album pages and stickers', () => {
  it('has a page of five different stickers for every world, each with its English word', () => {
    expect(Object.keys(STICKERS).sort()).toEqual([...ALL_WORLDS].sort());
    for (const w of ALL_WORLDS) {
      expect(STICKERS[w]).toHaveLength(5);
      // The last one is the world's seek-and-find thing.
      expect(STICKERS[w][4]).toBe(SEEK[w]);
    }
    expect(new Set(ALL_STICKERS).size).toBe(ALL_STICKERS.length);
    for (const id of ALL_STICKERS) {
      expect(phrase('sticker', id), id).toMatch(/^[A-Z][A-Za-z' -]*[a-z]!?$/);
      expect(STICKERS[stickerWorld(id)]).toContain(id);
    }
  });

  it('gives a sticker the page still lacks, and any of its stickers once it is full', () => {
    const rng = new Rng(7);
    const have = new Set<string>(['cow', 'sheep', 'duck']);
    for (let i = 0; i < 20; i++) expect(stickerFor('meadow', have, rng)).toBe('windmill');
    expect(missing('meadow', have)).toEqual(['windmill', 'tractor']);
    expect(pageFull('meadow', have)).toBe(false);
    have.add('windmill');
    // The tractor comes only from spotting it on the way; a traveller gives one of the others again.
    expect(pageFull('meadow', have)).toBe(false);
    const again = new Set<string>();
    for (let i = 0; i < 60; i++) again.add(stickerFor('meadow', have, rng));
    expect([...again].sort()).toEqual(['cow', 'duck', 'sheep', 'windmill']);
    // With the seek-and-find switched off, travellers give it too.
    for (let i = 0; i < 20; i++) expect(stickerFor('meadow', have, rng, false)).toBe('tractor');
    have.add('tractor');
    expect(pageFull('meadow', have)).toBe(true);
  });

  it('unlocks a different special train with every page, each one built, named and not coming the other way', () => {
    const trains = Object.values(PAGE_TRAIN);
    expect(new Set(trains).size).toBe(ALL_WORLDS.length);
    expect([...trains].sort()).toEqual([...SPECIAL_IDS].sort());
    for (const w of ALL_WORLDS) {
      const id = PAGE_TRAIN[w];
      expect(trainSet(id).id).toBe(id);
      expect(trainPage(id)).toBe(w);
      expect(phrase('train', id), id).toBeTruthy();
      expect(TRAIN_IDS).not.toContain(id);
    }
    for (const id of TRAIN_IDS) expect(trainPage(id)).toBeNull();
    // Every train has its own horn or whistle.
    expect(new Set(ALL_SETS.map((t) => JSON.stringify(t.horn))).size).toBe(ALL_SETS.length);
  });
});

describe('travellers', () => {
  it('a traveller gets on with a destination in another world and gets off only there', () => {
    const p = new Passengers(new Rng(3));
    const r = p.board('meadow', LOOK, WORLDS4)!;
    expect(r).toBeTruthy();
    expect(r.dest).not.toBe('meadow');
    expect(r.look).toBe(LOOK);
    expect(p.destinations).toEqual([r.dest]);
    // Any other world (the child picked another branch, or none): nothing happens, they stay on.
    for (const w of WORLDS4.filter((w) => w !== r.dest)) expect(p.alight(w)).toEqual([]);
    expect(p.riders).toHaveLength(1);
    expect(p.alight(r.dest)).toEqual([r]);
    expect(p.riders).toHaveLength(0);
  });

  it('never has more than two on board, and a second one only now and then', () => {
    let second = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const p = new Passengers(new Rng(seed));
      // As at a station: the traveller there is offered a ride, then the doors open and arrivals get off.
      const stop = (w: WorldId) => {
        const r = p.board(w, LOOK, WORLDS4);
        p.alight(w);
        expect(p.riders.length).toBeLessThanOrEqual(MAX_RIDERS);
        return r;
      };
      stop('desert');
      if (p.riders.length === 1 && stop('jungle')) second++;
      for (const w of ['meadow', 'mountains', 'sea', 'city', 'harbor', 'rainbow'] as const) stop(w);
    }
    expect(second).toBeGreaterThan(40);
    expect(second).toBeLessThan(120);
  });

  it('two travellers rather go to different worlds, and rather to a page that is not full', () => {
    const counts = new Map<WorldId, number>();
    for (let seed = 1; seed <= 300; seed++) {
      const p = new Passengers(new Rng(seed));
      const a = p.board('meadow', LOOK, ['mountains', 'sea'], (w) => w === 'sea')!;
      counts.set(a.dest, (counts.get(a.dest) ?? 0) + 1);
      const b = p.board('city', LOOK, ['mountains', 'sea']);
      if (b) expect(b.dest).not.toBe(a.dest);
    }
    expect(counts.get('mountains')!).toBeGreaterThan(counts.get('sea')! * 2);
  });

  it('a traveller who gets off here makes room for a new one', () => {
    const p = new Passengers(new Rng(5));
    p.board('meadow', LOOK, ['sea']);
    while (p.riders.length < 2) p.board('city', LOOK, ['mountains']);
    // Full: nobody else gets on where neither of them gets off...
    expect(p.board('desert', LOOK, ['jungle'])).toBeNull();
    // ...but at a station in the sea world one of the two gets off, and a new one may get on.
    let boarded = false;
    for (let i = 0; i < 30 && !boarded; i++) {
      const q = new Passengers(new Rng(100 + i));
      q.board('meadow', LOOK, ['sea']);
      while (q.riders.length < 2) q.board('city', LOOK, ['mountains']);
      boarded = !!q.board('sea', LOOK, ['desert']);
    }
    expect(boarded).toBe(true);
  });

  it('switched off by the parent, nobody gets on', () => {
    const p = new Passengers(new Rng(1));
    p.enabled = false;
    for (let i = 0; i < 10; i++) expect(p.board('meadow', LOOK, WORLDS4)).toBeNull();
    p.enabled = true;
    expect(p.board('meadow', LOOK, WORLDS4)).toBeTruthy();
    p.clear();
    expect(p.riders).toEqual([]);
  });

  it('every station has its own traveller look, the same every time', () => {
    const a = travellerLook(new Rng(42));
    expect(travellerLook(new Rng(42))).toEqual(a);
    expect(a.hat).not.toBe(a.shirt);
    expect(a.bag).not.toBe(a.shirt);
  });
});

describe('junctions lead where travellers want to go', () => {
  const ride = (wanted: () => readonly WorldId[], junctions: number) => {
    const route = new Route({
      seed: 99,
      startWorld: 'meadow',
      worlds: WORLDS4,
      isVisited: () => true,
      wanted,
    });
    const offered: WorldId[] = [];
    for (let i = 0; i < junctions; i++) {
      offered.push(route.candidates!.turn!.spec.world);
      route.commit();
    }
    return offered;
  };

  it('offers the wanted world often, and never two junctions in a row without it', () => {
    const offered = ride(() => ['sea'], 40);
    const hits = offered.filter((w) => w === 'sea').length;
    expect(hits).toBeGreaterThan(20);
    for (let i = 1; i < offered.length; i++)
      expect(offered[i] === 'sea' || offered[i - 1] === 'sea', `junction ${i}`).toBe(true);
  });

  it('without travellers, the branches are what they always were', () => {
    expect(ride(() => [], 15)).toEqual(ride(() => [], 15));
    const free = new Route({ seed: 99, startWorld: 'meadow', worlds: WORLDS4, isVisited: () => true });
    const none = ride(() => [], 1);
    expect(free.candidates!.turn!.spec.world).toBe(none[0]);
  });
});
