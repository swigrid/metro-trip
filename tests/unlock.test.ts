import { describe, expect, it } from 'vitest';
import { SEEK, SEEK_KINDS } from '../src/core/album';
import { Rng } from '../src/core/rng';
import { Route } from '../src/core/route';
import {
  FIRST_WORLDS,
  DEFAULT_FEATURES,
  parseSave,
  SaveStore,
  UNLOCK_EVERY_STATIONS,
  type KeyValueStore,
} from '../src/core/save';
import { SEEK_EVERY, SEEK_FIRST_S, SEEK_RETRY_S, SeekPlanner } from '../src/core/seek';
import type { WorldId } from '../src/core/types';
import { ENABLED_WORLDS } from '../src/core/worlds';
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

describe('worlds that open one by one', () => {
  it('a new game starts with three worlds; every few stations the next one opens, and stays open', () => {
    const mem = memory();
    const s = new SaveStore(mem, 'meadow', TRAINS);
    // The Christmas world off the mountains is open from the start (its own switch, not unlocking).
    expect(s.openWorlds(ENABLED_WORLDS)).toEqual([...FIRST_WORLDS, 'christmas']);
    const opened: WorldId[] = [];
    for (let i = 0; i < UNLOCK_EVERY_STATIONS * 6; i++) {
      const before = opened.length;
      const w = s.stationServed(ENABLED_WORLDS);
      if (w) opened.push(w);
      // Only on every UNLOCK_EVERY_STATIONS-th station, while a world is still closed.
      expect(!!w).toBe((i + 1) % UNLOCK_EVERY_STATIONS === 0 && before < 5);
    }
    expect(opened).toEqual(['city', 'desert', 'jungle', 'harbor', 'rainbow']);
    expect(s.openWorlds(ENABLED_WORLDS)).toEqual([...ENABLED_WORLDS]);
    // Survives a restart.
    const again = new SaveStore(mem, 'meadow', TRAINS);
    expect(again.openWorlds(ENABLED_WORLDS)).toEqual([...ENABLED_WORLDS]);
    expect(again.stationServed(ENABLED_WORLDS)).toBeNull();
  });

  it('switched off by the parent: every world at once (and back to the opened ones when on again)', () => {
    const s = new SaveStore(memory(), 'meadow', TRAINS);
    s.setFeature('unlockWorlds', false);
    expect(s.openWorlds(ENABLED_WORLDS)).toEqual([...ENABLED_WORLDS]);
    s.setFeature('unlockWorlds', true);
    expect(s.openWorlds(ENABLED_WORLDS)).toEqual([...FIRST_WORLDS, 'christmas']);
  });

  it('the Christmas world: open with its switch on (the default), gone with it off', () => {
    const s = new SaveStore(memory(), 'meadow', TRAINS);
    expect(s.data.settings.features.christmas).toBe(true);
    expect(s.openWorlds(ENABLED_WORLDS)).toContain('christmas');
    s.setFeature('christmas', false);
    expect(s.openWorlds(ENABLED_WORLDS)).not.toContain('christmas');
    s.setFeature('unlockWorlds', false);
    expect(s.openWorlds(ENABLED_WORLDS)).toEqual(ENABLED_WORLDS.filter((w) => w !== 'christmas'));
    // It is never one of the worlds that open one by one.
    const t = new SaveStore(memory(), 'meadow', TRAINS);
    const opened: WorldId[] = [];
    for (let i = 0; i < UNLOCK_EVERY_STATIONS * 8; i++) {
      const w = t.stationServed(ENABLED_WORLDS);
      if (w) opened.push(w);
    }
    expect(opened).not.toContain('christmas');
  });

  it('a save from before (0.12) keeps every world it had discovered open', () => {
    const d = parseSave(
      JSON.stringify({ version: 2, visited: ['meadow', 'city', 'jungle'], settings: {} }),
      'meadow',
      TRAINS,
    );
    expect(d.unlocked).toEqual(['meadow', 'mountains', 'sea', 'city', 'jungle']);
    expect(d.stations).toBe(0);
    expect(d.settings.features).toEqual(DEFAULT_FEATURES);
    expect(d.worldStations).toEqual({});
    // Rubbish in the save does no harm.
    const bad = parseSave(JSON.stringify({ unlocked: ['mars', 7], stations: -5 }), 'meadow', TRAINS);
    expect(bad.unlocked).toEqual([...FIRST_WORLDS]);
    expect(bad.stations).toBe(0);
  });

  it('starting over closes the worlds again, but not the one the train is in', () => {
    const s = new SaveStore(memory(), 'meadow', TRAINS);
    for (let i = 0; i < UNLOCK_EVERY_STATIONS * 3; i++) s.stationServed(ENABLED_WORLDS);
    s.visit('desert');
    s.resetProgress('desert');
    expect(s.openWorlds(ENABLED_WORLDS)).toEqual(['meadow', 'mountains', 'sea', 'desert', 'christmas']);
    expect(s.data.stations).toBe(0);
  });

  it('the route leads only into open worlds, and into a newly opened one as soon as it is open', () => {
    const open: WorldId[] = [...FIRST_WORLDS];
    const route = new Route({ seed: 77, startWorld: 'meadow', worlds: open, isVisited: () => true });
    const seen = new Set<WorldId>();
    for (let i = 0; i < 40; i++) {
      seen.add(route.candidates!.turn!.spec.world);
      route.commit();
    }
    expect([...seen].every((w) => open.includes(w))).toBe(true);
    // The game opens the city: the very array the route holds gets it.
    open.push('city');
    let city = false;
    for (let i = 0; i < 40 && !city; i++) {
      city = route.candidates!.turn!.spec.world === 'city';
      route.commit();
    }
    expect(city).toBe(true);
  });
});

describe('the seek-and-find', () => {
  it('has one thing for every world, each with its word', () => {
    expect(new Set(SEEK_KINDS).size).toBe(ENABLED_WORLDS.length);
    for (const w of ENABLED_WORLDS) expect(phrase('tap', SEEK[w])).toMatch(/^An? [a-z]+( [a-z]+)?$/);
  });

  it('comes now and then while riding, never while the train stands', () => {
    const p = new SeekPlanner(new Rng(3));
    let t = 0;
    while (!p.update(0.1, true)) t += 0.1;
    expect(t).toBeCloseTo(SEEK_FIRST_S - 0.1, 0);
    p.placed();
    expect(p.due).toBeGreaterThanOrEqual(SEEK_EVERY[0]);
    expect(p.due).toBeLessThanOrEqual(SEEK_EVERY[1]);
    // Standing (a station, the driver mode's wait): the time does not run.
    const due = p.due;
    for (let i = 0; i < 1000; i++) expect(p.update(0.1, false)).toBe(false);
    expect(p.due).toBe(due);
    // No place for it now: it looks again soon.
    p.later();
    expect(p.due).toBe(SEEK_RETRY_S);
  });
});
