import { describe, expect, it } from 'vitest';
import { makePiece, type Piece } from '../src/core/path';
import { Rng } from '../src/core/rng';
import { JUNCTION_SHOW, Route } from '../src/core/route';
import { SCENIC, SCENIC_FILM_S } from '../src/core/scenic';
import { planPiece, STEP } from '../src/core/trackPlan';
import { CRUISE_SPEED } from '../src/core/trainSim';
import type { WorldId } from '../src/core/types';
import { ENABLED_WORLDS } from '../src/core/worlds';
import { FILM_BACK_S } from '../src/render/film';
import { audit, type Finding } from './sceneryAudit';
import { rideScenery } from './sceneryRide';

/** The audit's rules that hold everywhere, always (see scenery.test.ts). */
const STRICT = [
  'on a road',
  'in a river',
  'in the water',
  'on a mast',
  'overlap',
  'road across a track',
  'road in the water',
  'road ends in sight',
  'road joins nothing',
  'avenue stops',
  'avenue comes from nowhere',
  'dead end without a loop',
  'river just stops',
];

const WORLDS_WITH = Object.keys(SCENIC) as WorldId[];

const scenicPiece = (world: WorldId, seed = 5, ang = 0): Piece =>
  makePiece(
    planPiece({
      id: 1,
      world,
      kind: 'scenic',
      start: { x: 0, z: 0, ang },
      bias: 0,
      rng: new Rng(seed),
    }),
    0,
  );

describe('the big moment of every world', () => {
  it.each(WORLDS_WITH)(
    '%s: starts and ends at ground level, every step one step long, gentle slopes',
    (w) => {
      const p = scenicPiece(w);
      const pts = p.spec.points;
      expect(pts[0]!.y).toBe(0);
      expect(pts[1]!.y).toBe(0);
      expect(pts.at(-1)!.y).toBe(0);
      expect(pts.at(-2)!.y).toBe(0);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]!;
        const b = pts[i]!;
        expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(STEP, 5);
        // The line climbs and falls gently (at most 1 in 10, as everywhere).
        expect(Math.abs(b.y - a.y) / STEP).toBeLessThanOrEqual(0.1);
      }
      // The first step keeps the heading of the junction it starts at.
      expect(Math.atan2(pts[1]!.z, pts[1]!.x)).toBeCloseTo(0, 6);
      expect(p.scenic?.id).toBe(SCENIC[w]!.id);
      expect(p.signalS).toBeUndefined();
    },
  );

  it.each(WORLDS_WITH)('%s: its film shot is over before the next junction shows its buttons', (w) => {
    const p = scenicPiece(w);
    const filmEnd = p.scenic!.filmS + (SCENIC_FILM_S + FILM_BACK_S) * CRUISE_SPEED;
    expect(filmEnd).toBeLessThan(p.path.length - JUNCTION_SHOW - 5);
    // ...and it starts once the junction behind is well behind the whole train.
    expect(p.scenic!.filmS).toBeGreaterThan(40);
  });

  it('mountains: the loop crosses over its own track, high enough for the wire below, at a good angle', () => {
    const p = scenicPiece('mountains');
    const path = p.path;
    let best = { d: Infinity, s1: 0, s2: 0 };
    for (let s1 = 0; s1 < path.length; s1 += 1)
      for (let s2 = s1 + 150; s2 < path.length; s2 += 1) {
        const a = path.pointAt(s1);
        const b = path.pointAt(s2);
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < best.d) best = { d, s1, s2 };
      }
    expect(best.d).toBeLessThan(1.5);
    const below = path.heightAt(best.s1);
    const above = path.heightAt(best.s2);
    // Wire and its messenger over the lower track (6.7 m) and the deck of the bridge (about 1 m).
    expect(above - below).toBeGreaterThan(7.8);
    const angle = Math.abs(
      Math.atan2(
        Math.sin(path.headingAt(best.s2) - path.headingAt(best.s1)),
        Math.cos(path.headingAt(best.s2) - path.headingAt(best.s1)),
      ),
    );
    expect(angle).toBeGreaterThan(0.6);
    // The crossing is on the viaduct, and it comes back to the heading it set out on.
    expect(best.s2).toBeGreaterThan(p.viaduct!.s0 + 25);
    expect(best.s2).toBeLessThan(p.viaduct!.s1 - 25);
    expect(Math.cos(p.spec.end.ang)).toBeCloseTo(1, 5);
  });
});

describe('a big moment comes once per ride through a world', () => {
  const ride = (opts: { scenic: boolean; turnEvery?: number }, junctions = 60) => {
    const route = new Route({
      seed: 3,
      startWorld: 'meadow',
      worlds: ENABLED_WORLDS,
      isVisited: () => false,
      stations: true,
      scenic: () => opts.scenic,
    });
    const taken: Piece[] = [];
    for (let j = 0; j < junctions; j++) {
      if (opts.turnEvery && j % opts.turnEvery === opts.turnEvery - 1) route.setChoice('turn');
      taken.push(route.commit());
    }
    return { route, taken };
  };

  it('after the first station of the world, as the straight on, and never again until another world', () => {
    const { taken } = ride({ scenic: true, turnEvery: 7 });
    let world: WorldId = 'meadow';
    let station = false;
    let seen = 0;
    let runs = 0;
    for (const p of taken) {
      if (p.spec.world !== world) {
        world = p.spec.world;
        station = false;
        seen = 0;
      }
      if (p.spec.kind === 'scenic') {
        expect(station).toBe(true);
        expect(p.spec.bias).toBe(0);
        seen++;
        runs++;
        expect(seen).toBe(1);
      }
      if (p.spec.kind === 'station') station = true;
    }
    expect(runs).toBeGreaterThan(2);
  });

  it('in a long ride through one world: just once', () => {
    const { taken } = ride({ scenic: true });
    expect(taken.filter((p) => p.spec.kind === 'scenic')).toHaveLength(1);
    expect(taken.findIndex((p) => p.spec.kind === 'scenic')).toBeLessThan(4);
  });

  it('never when the parent has switched it off', () => {
    const { taken } = ride({ scenic: false, turnEvery: 5 });
    expect(taken.some((p) => p.spec.kind === 'scenic')).toBe(false);
  });

  it('its junction turns off the side away from the moment', () => {
    const route = new Route({
      seed: 8,
      startWorld: 'mountains',
      worlds: ENABLED_WORLDS,
      isVisited: () => false,
      stations: true,
      scenic: () => true,
    });
    for (let j = 0; j < 6; j++) {
      const c = route.candidates!;
      if (c.straight.spec.kind === 'scenic' && c.turn) {
        expect(Math.sign(c.turn.spec.bias)).toBe(SCENIC.mountains!.branch);
        return;
      }
      route.commit();
    }
    throw new Error('no big moment in the mountains');
  });
});

describe('the big moments stand where they make sense', () => {
  for (const world of WORLDS_WITH)
    it(`${world}: built among the rest of the world, nothing on a track, a road or in the water`, () => {
      let built = 0;
      const found: Finding[] = [];
      for (const seed of [1, 2, 3])
        rideScenery(
          world,
          seed,
          7,
          0,
          (s) => {
            for (const v of s.views) if (v.moment && v.piece.spec.world === world) built++;
            // What the moment's piece put there, or what stands on it.
            const moments = new Set(s.views.filter((v) => v.moment).map((v) => v.piece.spec.id));
            const involved = (f: Finding) =>
              moments.has(f.piece) || [...moments].some((id) => f.detail?.includes(`#${id}`));
            found.push(...audit(s).filter((f) => STRICT.includes(f.rule) && involved(f)));
          },
          true,
        );
      expect(built).toBeGreaterThan(0);
      expect(found, JSON.stringify(found.slice(0, 5))).toEqual([]);
    }, 120_000);
});
