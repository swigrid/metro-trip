import { describe, expect, it } from 'vitest';
import { blendEnv, ENV_COLOR_KEYS, ENV_NUMBER_KEYS } from '../src/core/env';
import { ENABLED_WORLDS, WORLDS } from '../src/core/worlds';
import { ALL_WORLDS } from '../src/core/types';
import { TRANSITION_LENGTH, WorldTransition } from '../src/core/transition';
import { PROFILES } from '../src/core/trackPlan';

describe('world definitions', () => {
  it('defines every world with complete env params', () => {
    for (const id of ALL_WORLDS) {
      const w = WORLDS[id];
      expect(w.id).toBe(id);
      for (const k of ENV_COLOR_KEYS) expect(w.env[k]).toMatchObject({ r: expect.any(Number) });
      for (const k of ENV_NUMBER_KEYS) expect(Number.isFinite(w.env[k])).toBe(true);
      expect(w.env.fogFar).toBeGreaterThan(w.env.fogNear);
      expect(PROFILES[w.signature]).toBeDefined();
    }
  });

  it('enables at least four worlds including the start', () => {
    expect(ENABLED_WORLDS.length).toBeGreaterThanOrEqual(4);
    expect(ENABLED_WORLDS).toContain('meadow');
  });
});

describe('env blending', () => {
  it('interpolates between worlds', () => {
    const a = WORLDS.meadow.env;
    const b = WORLDS.city.env;
    expect(blendEnv(a, b, 0)).toEqual(a);
    expect(blendEnv(a, b, 1)).toEqual(b);
    const mid = blendEnv(a, b, 0.5);
    expect(mid.night).toBeCloseTo(0.5);
    expect(mid.skyTop.r).toBeCloseTo((a.skyTop.r + b.skyTop.r) / 2);
  });
});

describe('WorldTransition', () => {
  it('blends smoothly by distance after the junction', () => {
    const t = new WorldTransition('meadow');
    expect(t.envAt(0)).toEqual(WORLDS.meadow.env);
    t.enter('mountains', 100, 100);
    expect(t.envAt(100).snow).toBeCloseTo(0);
    const half = t.envAt(100 + TRANSITION_LENGTH / 2).snow;
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(0.7);
    expect(t.envAt(100 + TRANSITION_LENGTH + 1)).toEqual(WORLDS.mountains.env);
  });

  it('starts a new blend from the current mix when interrupted', () => {
    const t = new WorldTransition('meadow');
    t.enter('city', 0, 0);
    const midNight = t.envAt(TRANSITION_LENGTH / 2).night;
    t.enter('mountains', TRANSITION_LENGTH / 2, TRANSITION_LENGTH / 2);
    expect(t.envAt(TRANSITION_LENGTH / 2).night).toBeCloseTo(midNight, 5);
    expect(t.envAt(TRANSITION_LENGTH * 2).night).toBe(0);
  });
});

describe('every world builds valid track', () => {
  it('plans each kind a world can produce with consistent features', async () => {
    const { Route } = await import('../src/core/route');
    for (const id of ALL_WORLDS) {
      const route = new Route({
        seed: 99,
        startWorld: id,
        worlds: ALL_WORLDS,
        isVisited: () => true,
        stations: true,
      });
      for (let i = 0; i < 25; i++) {
        const p = route.last;
        expect(p.spec.world === id || i > 0).toBe(true);
        if (p.spec.kind === 'station') expect(p.stationS).toBeGreaterThan(40);
        if (p.spec.kind === 'tunnel') expect(p.tunnel!.s1).toBeGreaterThan(p.tunnel!.s0);
        if (p.spec.kind === 'viaduct')
          expect(p.path.heightAt((p.viaduct!.s0 + p.viaduct!.s1) / 2)).toBeGreaterThan(5);
        route.update(route.junctionS! + 0.01);
      }
      // Without taps the train stays in the world it started in.
      expect(route.world).toBe(id);
    }
  });
});
