import { Frustum, Matrix4, PerspectiveCamera, Sphere, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ROADS, ZONE, STOP_OUT } from '../src/core/crossing';
import { PiecePath } from '../src/core/path';
import { HORIZON, roadArm } from '../src/core/roads';
import { CAR_LENGTH, RoadTraffic } from '../src/core/roadTraffic';
import { Route } from '../src/core/route';
import { SiteMap } from '../src/core/site';
import { AVENUE_TRAFFIC, StreetTraffic, type Trip } from '../src/core/streetTraffic';
import { ENABLED_WORLDS, WORLDS } from '../src/core/worlds';
import { audit, type Finding } from './sceneryAudit';
import { rideScenery } from './sceneryRide';

/*
 * Nothing in the generated world may look wrong: rides through every world
 * with fixed seeds, the whole scene inspected after every junction (see
 * sceneryAudit.ts for what is measured).
 */

/** Rules that hold everywhere, always. */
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
/**
 * Where a branch left at one junction and the line laid at a later one come
 * close (far out to the side), the generator steers the new line or branch
 * away and keeps scenery off where the line will run; only a rare leftover
 * may remain, and never more than this per world in these rides.
 */
const RARE = ['on a track', 'on foreign land'];
const RARE_MAX = 2;

function ride(world: (typeof ENABLED_WORLDS)[number]): Finding[] {
  const seen = new Map<string, Finding>();
  for (const seed of [1, 2])
    rideScenery(world, seed, 12, 0.3, (s) => {
      for (const f of audit(s))
        seen.set(`${f.rule}|${f.piece}|${Math.round(f.x)}|${Math.round(f.z)}|${seed}`, f);
    });
  return [...seen.values()];
}

describe('the generated world makes sense', () => {
  for (const world of ENABLED_WORLDS)
    it(`${world}: nothing on a track, a road or in the water, every road and river leads somewhere`, () => {
      const found = ride(world);
      const strict = found.filter((f) => STRICT.includes(f.rule));
      expect(strict, JSON.stringify(strict.slice(0, 5))).toEqual([]);
      // A rare leftover counts once per junction it happens at.
      const rare = new Set(found.filter((f) => RARE.includes(f.rule)).map((f) => `${f.rule}|${f.piece}`));
      expect(rare.size, [...rare].join(', ')).toBeLessThanOrEqual(RARE_MAX);
      expect(found.every((f) => STRICT.includes(f.rule) || RARE.includes(f.rule))).toBe(true);
    }, 120_000);
});

describe('roads lead away from the line', () => {
  it('beyond the horizon, bending away from the way ahead so later track never crosses them', () => {
    for (let a = -Math.PI; a < Math.PI; a += 0.2) {
      const arm = roadArm(0, 0, a, 30, HORIZON, () => true);
      expect(arm.complete).toBe(true);
      const end = arm.points[arm.points.length - 1]!;
      expect(Math.hypot(end.x, end.z)).toBeGreaterThan(HORIZON * 0.85);
      // Never further on ahead than the straight bit and the bend take it.
      for (const p of arm.points) expect(p.x).toBeLessThan(30 + 35 + 1);
      // The last stretch runs across or back, never on ahead.
      const q = arm.points[arm.points.length - 10]!;
      expect(end.x - q.x).toBeLessThanOrEqual(1e-6);
    }
  });

  it('stops before anything in its way', () => {
    const arm = roadArm(0, 0, Math.PI / 2, 30, HORIZON, (_x, z) => z < 100);
    expect(arm.complete).toBe(false);
    expect(Math.max(...arm.points.map((p) => p.z))).toBeLessThan(100);
  });
});

describe('the ground plan', () => {
  it('knows what stands where, and forgets a piece with all it put there', () => {
    const site = new SiteMap();
    site.add(1, 'big', 10, 10, 5);
    site.add(2, 'road', 40, 0, 3);
    expect(site.free(18, 10, 2)).toBe(true);
    expect(site.free(16, 10, 2)).toBe(false);
    expect(site.free(40, 4, 2, (d) => d.kind === 'road')).toBe(true);
    site.remove(1);
    expect(site.free(16, 10, 2)).toBe(true);
  });

  it('keeps things out of the sea, also where its shore comes in at a junction', () => {
    const site = new SiteMap();
    const path = new PiecePath([
      { x: 0, y: 0, z: 0 },
      { x: 100, y: 0, z: 0 },
      { x: 200, y: 0, z: 0 },
    ]);
    site.addStrip({ path, side: 1, from: 15, owner: 1, bay: 45 });
    expect(site.wet(150, 20)).toBe(true);
    expect(site.wet(150, 10)).toBe(false);
    // Near the junction the shore lies further out.
    expect(site.wet(5, 60)).toBe(false);
    expect(site.wet(5, 200)).toBe(true);
    // Behind the piece there is no water.
    expect(site.wet(-20, 40)).toBe(false);
  });
});

describe('a new piece is laid only where it fits', () => {
  it('a branch whose world does not fit leads into another world; a tunnel that does not fit becomes plain track', () => {
    const plain = new Route({
      seed: 4,
      startWorld: 'meadow',
      worlds: ENABLED_WORLDS,
      isVisited: () => false,
      stations: true,
      accept: (p) => !p.tunnel && p.spec.world !== 'sea',
    });
    for (let i = 0; i < 30; i++) {
      for (const p of plain.allPieces()) {
        expect(p.tunnel).toBeUndefined();
        if (p.spec.bias !== 0) expect(p.spec.world).not.toBe('sea');
      }
      plain.setChoice(i % 3 === 0 ? 'turn' : 'straight');
      plain.commit();
    }
  });
});

describe('the rules keep every world as varied as it was', () => {
  for (const world of ENABLED_WORLDS)
    it(`${world}: the line keeps its stations, crossings, bridges and tunnels, branches their way in`, () => {
      const straight = new Map<number, string>();
      const turns = new Map<number, string>();
      rideScenery(world, 9, 14, 0, (s) => {
        for (const v of s.views)
          if (v.piece.spec.bias === 0) straight.set(v.piece.spec.id, v.piece.spec.kind);
          // A world whose way in is plain track (the sea, the Christmas world, where the train
          // changes into the express in sight) counts as entered by its own way in.
          else
            turns.set(
              v.piece.spec.id,
              WORLDS[v.piece.spec.world].signature === 'plain' ? 'own' : v.piece.spec.kind,
            );
      });
      const free = new Route({
        seed: 9,
        startWorld: world,
        worlds: ENABLED_WORLDS,
        isVisited: () => false,
        stations: true,
      });
      let plainFree = 0;
      for (let j = 0; j < 14; j++) {
        if (free.candidates!.straight.spec.kind === 'plain') plainFree++;
        free.commit();
      }
      const plain = [...straight.values()].filter((k) => k === 'plain').length;
      expect(plain, JSON.stringify([...straight.values()])).toBeLessThanOrEqual(plainFree + 3);
      // Into another world by its own way in (a bridge, a tunnel, a viaduct...), nearly always.
      const own = [...turns.entries()].filter(([, k]) => k !== 'plain').length;
      expect(own / turns.size).toBeGreaterThan(0.7);
    }, 60_000);
});

/** A camera on a fixed spot and what it cannot see (outside its view or deep in the fog). */
function eye(at: Vector3, look: Vector3, fogFar: number) {
  const cam = new PerspectiveCamera(56, 1194 / 834, 0.3, 1200);
  cam.position.copy(at);
  cam.lookAt(look);
  cam.updateMatrixWorld();
  const f = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
  );
  const sph = new Sphere();
  return (x: number, z: number) => {
    sph.center.set(x, 1, z);
    sph.radius = 3;
    return !f.intersectsSphere(sph) || cam.position.distanceTo(sph.center) - 3 > fogFar;
  };
}

describe('cars come and go only where nobody sees them', () => {
  it('on the avenue and its side streets', () => {
    // An avenue along x with streets off it at x = 0 and x = 80, out to z = 345.
    const trips: Trip[] = [];
    const lane = (pts: [number, number][]) =>
      new PiecePath(
        pts.map(([x, z]) => ({ x, y: 0, z })),
        { dense: true },
      );
    const street = (x: number, inbound: boolean): [number, number][] => {
      const out: [number, number][] = [];
      for (let z = 345; z >= 6; z -= 3) out.push([x + (inbound ? 1.5 : -1.5), z]);
      return inbound ? out : out.reverse();
    };
    for (const [a, b] of [
      [0, 80],
      [80, 0],
    ] as const) {
      const dir = Math.sign(b - a);
      const pts: [number, number][] = [...street(a, true)];
      const inEnd = pts.length * 3 - 3;
      for (let x = a + dir * 6; (b - x) * dir > 6; x += dir * 2) pts.push([x, dir * -1.75]);
      const outStart = (pts.length - 1) * 3;
      pts.push(...street(b, false));
      trips.push({ path: lane(pts), inEnd, outStart: Math.min(outStart, lane(pts).length - 50) });
    }
    const hidden = eye(new Vector3(40, 12, -40), new Vector3(40, 0, 30), WORLDS.city.env.fogFar);
    const t = new StreetTraffic(trips, AVENUE_TRAFFIC, 3, 0);
    const known = new Map<number, { x: number; z: number }>();
    let came = 0;
    let went = 0;
    for (let time = 0; time < 240; time += 1 / 30) {
      t.update(1 / 30, hidden);
      for (const g of t.gone) {
        expect(hidden(g.x, g.z), `car ${g.id} went in sight`).toBe(true);
        known.delete(g.id);
        went++;
      }
      for (const c of t.cars) {
        if (!known.has(c.id)) {
          expect(hidden(c.x, c.z), `car ${c.id} came in sight`).toBe(true);
          came++;
        }
        known.set(c.id, { x: c.x, z: c.z });
      }
    }
    expect(came).toBeGreaterThan(5);
    expect(went).toBeGreaterThan(3);
  });

  it('on the road over a level crossing', () => {
    const spec = ROADS.road;
    const aC = 200;
    const length = 400;
    const cars = new RoadTraffic(
      { length, zone: [aC + ZONE.lo, aC + ZONE.hi], stopOut: STOP_OUT, spec },
      9,
      0,
    );
    // The road runs along z through the crossing at the origin; the camera looks at the crossing.
    const seen = eye(new Vector3(18, 6, -12), new Vector3(0, 1, 0), WORLDS.meadow.env.fogFar);
    const hiddenAt = (a: number) => seen(0, a - aC);
    const known = new Map<number, number>();
    let came = 0;
    for (let time = 0; time < 240; time += 1 / 30) {
      cars.update(1 / 30, true, null, -1, hiddenAt);
      for (const g of cars.gone) {
        expect(hiddenAt(g.a), `car ${g.id} went in sight`).toBe(true);
        known.delete(g.id);
      }
      for (const c of cars.cars) {
        if (!known.has(c.id)) {
          expect(hiddenAt(c.a), `car ${c.id} came in sight`).toBe(true);
          came++;
        }
        expect(c.size).toBe(1);
        known.set(c.id, c.a);
      }
    }
    expect(came).toBeGreaterThan(5);
    expect(cars.crossed).toBeGreaterThan(5);
    expect(CAR_LENGTH).toBeGreaterThan(0);
  });
});
