import type { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  carolBars,
  carolLength,
  carolNotes,
  CAROLS,
  MUSIC_BOX,
  noteFreq,
  type CarolId,
} from '../src/audio/carols';
import { travellerStickers } from '../src/core/album';
import { hasWire, WIRE_END_M, WIRE_START_M, wireSpan } from '../src/core/catenary';
import { Every, SURPRISES, surpriseFor, type Surprise } from '../src/core/christmas';
import { Passengers, travellerLook } from '../src/core/passengers';
import { Rng } from '../src/core/rng';
import { Route } from '../src/core/route';
import { defaultSave, parseSave, SaveStore, worldShown, type KeyValueStore } from '../src/core/save';
import type { WorldId } from '../src/core/types';
import { ENABLED_WORLDS, reachable, UNLOCK_ORDER, WORLDS } from '../src/core/worlds';
import { Film, FILM_BACK_S, filmLength } from '../src/render/film';
import { EXPRESS, SPECIAL_IDS, trainSet } from '../src/render/trainSets';

/*
 * The Christmas world off the snowy mountains (core/christmas.ts): reached
 * only by a junction from the mountains and often from there, behind its own
 * switch in the parent menu (on by default), its presents fill its album
 * page, the overhead wire ends where the train turns into the express, and
 * its carols are real old tunes written down right.
 */

const memory = (): KeyValueStore => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
};

const ALL_OPEN: WorldId[] = [...ENABLED_WORLDS];

/** Ride `junctions` junctions, taking the branch with chance `turn`; what each junction offered. */
function ride(worlds: WorldId[], start: WorldId, seed: number, junctions: number, turn = 0.5) {
  const route = new Route({ seed, startWorld: start, worlds, isVisited: () => true });
  const rng = new Rng(seed ^ 0x77);
  const offered: { from: WorldId; to: WorldId }[] = [];
  for (let i = 0; i < junctions; i++) {
    offered.push({ from: route.world, to: route.candidates!.turn!.spec.world });
    if (rng.chance(turn)) route.setChoice('turn');
    route.commit();
  }
  return { offered, route };
}

describe('the Christmas world on the map', () => {
  it('is a side world off the snowy mountains, not one of the worlds that open one by one', () => {
    expect(WORLDS.christmas.from).toBe('mountains');
    expect(WORLDS.christmas.steam).toBe(true);
    expect(UNLOCK_ORDER).not.toContain('christmas');
    expect(reachable('christmas', 'mountains')).toBe(true);
    for (const w of ENABLED_WORLDS.filter((x) => x !== 'mountains'))
      expect(reachable('christmas', w)).toBe(false);
    // Out of it the way leads anywhere.
    for (const w of ENABLED_WORLDS.filter((x) => x !== 'christmas'))
      expect(reachable(w, 'christmas')).toBe(true);
  });

  it('a junction leads into it only from the mountains, and there often (at the latest every second one)', () => {
    let fromMountains = 0;
    let toXmas = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { offered } = ride(ALL_OPEN, 'mountains', seed, 60, 0.35);
      let missed = 0;
      for (const o of offered) {
        if (o.to === 'christmas') expect(o.from).toBe('mountains');
        if (o.from !== 'mountains') {
          missed = 0;
          continue;
        }
        fromMountains++;
        if (o.to === 'christmas') {
          toXmas++;
          missed = 0;
        } else expect(++missed, 'two junctions in a row in the mountains without it').toBeLessThan(2);
      }
    }
    expect(fromMountains).toBeGreaterThan(20);
    expect(toXmas / fromMountains).toBeGreaterThan(0.5);
  });

  it('no red signal on the way in, where the train changes and its film runs', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { route } = ride(ALL_OPEN, 'mountains', seed, 0);
      for (let i = 0; i < 60; i++) {
        if (route.candidates!.turn!.spec.world === 'christmas') route.setChoice('turn');
        const p = route.commit();
        if (p.spec.world === 'christmas' && p.spec.after !== 'christmas') expect(p.signalS).toBeUndefined();
      }
    }
  });

  it('switched off, no junction ever leads there (the route only knows the open worlds)', () => {
    const open = ALL_OPEN.filter((w) => w !== 'christmas');
    for (const seed of [1, 2, 3]) {
      const { offered } = ride(open, 'mountains', seed, 60);
      expect(offered.some((o) => o.to === 'christmas')).toBe(false);
    }
  });

  it('switched off while the train is in it, straight on leads back into the mountains', () => {
    const worlds = [...ALL_OPEN];
    const route = new Route({ seed: 9, startWorld: 'mountains', worlds, isVisited: () => true });
    for (let i = 0; i < 30 && route.world !== 'christmas'; i++) {
      if (route.candidates!.turn!.spec.world === 'christmas') route.setChoice('turn');
      route.commit();
    }
    expect(route.world).toBe('christmas');
    worlds.splice(worlds.indexOf('christmas'), 1);
    route.commit();
    // The junction planned before the switch still stays; the next one leads out straight on.
    route.commit();
    expect(route.world).toBe('mountains');
  });

  it('switched off with a junction into it ahead, that junction is planned again (or not offered)', () => {
    const worlds = [...ALL_OPEN];
    const route = new Route({ seed: 9, startWorld: 'mountains', worlds, isVisited: () => true });
    for (let i = 0; i < 30 && route.candidates!.turn!.spec.world !== 'christmas'; i++) route.commit();
    expect(route.candidates!.turn!.spec.world).toBe('christmas');
    worlds.splice(worlds.indexOf('christmas'), 1);
    const j = route.junctionS!;
    // Right before it: no time to lay another branch, the train simply goes straight on.
    route.setChoice('turn');
    expect(route.replanClosed(j - 20)).toBe(false);
    expect(route.choice).toBe('straight');
    // Still far away: a new branch into an open world.
    expect(route.replanClosed(j - 150)).toBe(true);
    expect(route.candidates!.turn!.spec.world).not.toBe('christmas');
  });

  it('a traveller who wants to go there is taken towards the mountains first', () => {
    const route = new Route({
      seed: 4,
      startWorld: 'meadow',
      worlds: ALL_OPEN,
      isVisited: () => true,
      wanted: () => ['christmas'],
    });
    let mountains = false;
    for (let i = 0; i < 3 && !mountains; i++) {
      mountains = route.candidates!.turn!.spec.world === 'mountains';
      route.commit();
    }
    expect(mountains).toBe(true);
  });
});

describe('its switch in the parent menu', () => {
  it('is on by default, also in an older save, and kept when switched off', () => {
    expect(defaultSave('meadow').settings.features.christmas).toBe(true);
    const old = parseSave(JSON.stringify({ version: 2, settings: { features: { seek: false } } }), 'meadow', [
      'green',
    ]);
    expect(old.settings.features.christmas).toBe(true);
    const mem = memory();
    const s = new SaveStore(mem, 'meadow', ['green']);
    s.setFeature('christmas', false);
    expect(new SaveStore(mem, 'meadow', ['green']).data.settings.features.christmas).toBe(false);
    expect(worldShown('christmas', s.data.settings.features)).toBe(false);
    expect(worldShown('mountains', s.data.settings.features)).toBe(true);
  });

  it('switched off, its special train is not among those the stickers bring', () => {
    const s = new SaveStore(memory(), 'meadow', ['green']);
    s.setFeature('christmas', false);
    for (const w of ENABLED_WORLDS.filter((x) => x !== 'christmas'))
      for (const id of travellerStickers(w, false)) s.addSticker(id);
    expect(s.data.trains).not.toContain('steam-christmas');
  });
});

describe('presents and the album', () => {
  it('a present holds a toy of the Christmas page, first the ones the album lacks, never the same twice in a row', () => {
    const rng = new Rng(5);
    const have = new Set<string>();
    const got: Surprise[] = [];
    let last: Surprise | null = null;
    for (let i = 0; i < SURPRISES.length; i++) {
      const t = surpriseFor(have, rng, last);
      expect(have.has(t)).toBe(false);
      have.add(t);
      got.push(t);
      last = t;
    }
    expect([...got].sort()).toEqual([...SURPRISES].sort());
    for (let i = 0; i < 30; i++) {
      const t = surpriseFor(have, rng, last);
      expect(t).not.toBe(last);
      last = t;
    }
    // The toys are the stickers travellers give there (the polar bear is to spot).
    expect([...travellerStickers('christmas')].sort()).toEqual([...SURPRISES].sort());
  });

  it('the Christmas express is the page train, a long steam express', () => {
    expect(SPECIAL_IDS).toContain(EXPRESS.id);
    expect(trainSet('steam-christmas').kind).toBe('steam');
    expect(EXPRESS.cars).toBeGreaterThanOrEqual(6);
  });

  it('a traveller can want to go there', () => {
    const p = new Passengers(new Rng(3));
    const dests = new Set<WorldId>();
    for (let i = 0; i < 80; i++) {
      p.clear();
      const r = p.board('mountains', travellerLook(new Rng(i)), ALL_OPEN);
      if (r) dests.add(r.dest);
    }
    expect(dests.has('christmas')).toBe(true);
  });
});

describe('now and then', () => {
  it('comes soon after entering the world, then after a while; never outside it', () => {
    const e = new Every(new Rng(1), 5, { min: 20, max: 30 });
    let t = 0;
    while (!e.update(0.1, true)) t += 0.1;
    expect(t).toBeGreaterThan(4.5);
    expect(t).toBeLessThan(5.2);
    e.done();
    expect(e.due).toBeGreaterThanOrEqual(20);
    for (let i = 0; i < 1000; i++) expect(e.update(0.1, false)).toBe(false);
    // Coming back in brings it soon again.
    e.update(0.1, false);
    e.update(0.1, true);
    expect(e.due).toBeLessThanOrEqual(5);
  });
});

describe('the overhead wire into and out of the Christmas world', () => {
  const pieceIn = (after: WorldId | undefined) => {
    const route = new Route({ seed: 2, startWorld: 'christmas', worlds: ALL_OPEN, isVisited: () => true });
    const p = route.chain[0]!;
    return { ...p, spec: { ...p.spec, ...(after ? { after } : {}) } } as typeof p;
  };

  it('ends a little way into the Christmas world, where the train turns into the express', () => {
    const first = pieceIn('mountains');
    expect(wireSpan(first)).toEqual([0, WIRE_END_M]);
    expect(hasWire(first, WIRE_END_M - 1)).toBe(true);
    expect(hasWire(first, WIRE_END_M + 5)).toBe(false);
    // Further in, and at the start of a ride there, there is none.
    expect(wireSpan(pieceIn('christmas'))).toBeNull();
    expect(wireSpan(pieceIn(undefined))).toBeNull();
  });

  it('starts again a little way into the next world', () => {
    const route = new Route({ seed: 3, startWorld: 'christmas', worlds: ALL_OPEN, isVisited: () => true });
    route.setChoice('turn');
    route.commit();
    const out = route.chain[route.chain.length - 1]!;
    expect(out.spec.world).not.toBe('christmas');
    expect(out.spec.after).toBe('christmas');
    expect(wireSpan(out)![0]).toBe(WIRE_START_M);
    expect(hasWire(out, 5)).toBe(false);
    expect(hasWire(out, WIRE_START_M + 2)).toBe(true);
  });
});

describe('carols on the music box', () => {
  it('only old tunes in the public domain, every bar full', () => {
    expect(Object.keys(CAROLS).sort()).toEqual(['christmasTree', 'deckTheHalls', 'jingleBells', 'weWish']);
    for (const id of Object.keys(CAROLS) as CarolId[]) {
      const c = CAROLS[id];
      const bars = carolBars(c);
      // A pickup at the start may be short; every other bar holds the meter (the last may end early).
      for (const [i, bar] of bars.entries()) {
        const beats = bar.reduce((a, [, b]) => a + b, 0);
        if (i === 0 && beats < c.meter) continue;
        if (i === bars.length - 1) expect(beats, `${id} last bar`).toBeLessThanOrEqual(c.meter);
        else expect(beats, `${id} bar ${i + 1}`).toBeCloseTo(c.meter, 6);
      }
      expect(carolNotes(id).length).toBeGreaterThan(20);
      expect(carolLength(id)).toBeGreaterThan(6);
      expect(carolLength(id)).toBeLessThan(25);
    }
    expect(MUSIC_BOX.length).toBe(4);
  });

  it('knows its notes', () => {
    expect(noteFreq('A4')).toBeCloseTo(440, 6);
    expect(noteFreq('C4')).toBeCloseTo(261.63, 1);
    expect(noteFreq('F#4')).toBeCloseTo(369.99, 1);
    expect(noteFreq('-')).toBe(0);
    // Jingle Bells begins on three E's: "Jin-gle bells".
    const jb = carolNotes('jingleBells', 0);
    expect(jb.slice(0, 3).map((n) => Math.round(n.freq))).toEqual([330, 330, 330]);
  });
});

describe('the film shot along the express', () => {
  const track = (ds: number, right: number, up: number, out: Vector3) => out.set(ds, up, right);

  it('runs its shots, glides back to the game camera and ends', () => {
    const f = new Film();
    f.start('full');
    let backAt = -1;
    let t = 0;
    for (; t < 30 && f.active; t += 0.05) {
      const pose = f.update(0.05, track);
      if (!pose) break;
      if (pose.back > 0 && backAt < 0) backAt = t;
      expect(pose.back).toBeGreaterThanOrEqual(0);
      expect(pose.back).toBeLessThanOrEqual(1);
    }
    expect(f.active).toBe(false);
    expect(t).toBeCloseTo(filmLength('full'), 0);
    expect(filmLength('full') - backAt).toBeCloseTo(FILM_BACK_S, 0);
  });

  it('plays its cues once each, and the short one is short', () => {
    const f = new Film();
    f.start('full');
    for (let i = 0; i < 400; i++) f.update(0.05, track);
    expect(f.cues).toEqual(['bell', 'hiss', 'cab', 'coaches', 'high']);
    expect(filmLength('short')).toBeGreaterThanOrEqual(3);
    expect(filmLength('short')).toBeLessThanOrEqual(5);
    expect(filmLength('full')).toBeGreaterThanOrEqual(10);
    expect(filmLength('full')).toBeLessThanOrEqual(15);
  });
});
