import { describe, expect, it } from 'vitest';
import {
  APPROACH_M,
  BLINK_S,
  CLEAR_M,
  CROSSING_FOR_ROAD,
  EQUIPMENT,
  LevelCrossing,
  LOWER_S,
  OPEN_S,
  pickRoad,
  roadHeight,
  ROAD_Y,
  ROADS,
  SHOT_AFTER_M,
  SHOT_AHEAD_M,
  STOP_OUT,
  WARN_S,
  WORLD_ROADS,
  ZONE,
  crossingKind,
  holds,
  onRoad,
  DECK_Y,
  type CrossingEvent,
  type CrossingKind,
  type CrossingPhase,
  type CrossingTrain,
  type RoadKind,
} from '../src/core/crossing';
import { outward, SECOND_LAT } from '../src/core/doubleTrack';
import { ONCOMING_CRUISE } from '../src/core/oncoming';
import { inRange, type Piece, type PiecePath } from '../src/core/path';
import { Rng } from '../src/core/rng';
import { CALL_S, CAR_GAP, CAR_LENGTH, RoadTraffic, type RoadCar } from '../src/core/roadTraffic';
import { JUNCTION_SHOW, Route } from '../src/core/route';
import { planPiece, PROFILES } from '../src/core/trackPlan';
import { ALL_WORLDS, type WorldId } from '../src/core/types';
import { ENABLED_WORLDS, WORLDS } from '../src/core/worlds';
import { buildCrossing } from '../src/render/crossingView';
import { GeoBuilder } from '../src/render/kit';
import { QUAY_Y } from '../src/render/decor';
import { trainLength } from '../src/render/train';
import { CRUISE_SPEED } from '../src/core/trainSim';

const DT = 1 / 30;
const KINDS: CrossingKind[] = ['full', 'half', 'lights', 'cross'];
const AT = 500;
const HW = ROADS.road.halfWidth;

/** A train running at a steady speed: ours (dir 1) or one coming the other way (dir -1). */
interface Runner {
  t: CrossingTrain;
  speed: number;
  length: number;
}
const ours = (front: number, length = 25, speed = CRUISE_SPEED): Runner => ({
  t: { front, tail: front - length, dir: 1 },
  speed,
  length,
});
const theirs = (front: number, length = 25, speed = 9): Runner => ({
  t: { front, tail: front + length, dir: -1 },
  speed,
  length,
});
const step = (r: Runner, dt: number) => {
  r.t.front += r.t.dir * r.speed * dt;
  r.t.tail = r.t.front - r.t.dir * r.length;
};

/** Run a crossing with these trains; returns every phase change and event with the time it happened. */
function run(
  x: LevelCrossing,
  runners: Runner[],
  seconds: number,
  each?: (time: number, events: CrossingEvent[]) => void,
) {
  const phases: CrossingPhase[] = [x.phase];
  const events: { at: number; ev: CrossingEvent }[] = [];
  for (let time = 0; time < seconds; time += DT) {
    for (const r of runners) step(r, DT);
    const ev = x.update(
      DT,
      runners.map((r) => r.t),
    );
    for (const e of ev) events.push({ at: time, ev: e });
    if (phases.at(-1) !== x.phase) phases.push(x.phase);
    each?.(time, ev);
  }
  return { phases, events };
}

describe('level crossing: lights, bell and barriers', () => {
  it('rests → warns → barriers down → train passes → barriers up, for our train', () => {
    const x = new LevelCrossing('full', AT, HW + CLEAR_M);
    const train = ours(AT - 200);
    let downBeforeRoad = false;
    let warnAt = NaN;
    const { phases, events } = run(x, [train], 40, () => {
      if (x.phase === 'warning' && Number.isNaN(warnAt)) warnAt = AT - train.t.front;
      // The barriers are fully down before the train's front reaches the road.
      if (onRoad(train.t, AT, HW) && !downBeforeRoad) {
        downBeforeRoad = true;
        expect(x.barrier).toBe(1);
        expect(x.phase).toBe('down');
      }
      // While any part of the train is on the road, the road is closed and the lights flash.
      if (onRoad(train.t, AT, HW)) {
        expect(x.open).toBe(false);
        expect(x.lamp).not.toBeNull();
      }
    });
    expect(phases).toEqual(['idle', 'warning', 'lowering', 'down', 'raising', 'idle']);
    expect(downBeforeRoad).toBe(true);
    // It warns when the train is the approach distance away.
    expect(warnAt).toBeLessThanOrEqual(APPROACH_M);
    expect(warnAt).toBeGreaterThan(APPROACH_M - 1);
    expect(events.filter((e) => e.ev === 'warn')).toHaveLength(1);
    expect(events.filter((e) => e.ev === 'clear')).toHaveLength(1);
    expect(events.filter((e) => e.ev === 'open')).toHaveLength(1);
    // The road clears once the last car is past it, not before.
    const clear = events.find((e) => e.ev === 'clear')!;
    const lower = events.find((e) => e.ev === 'lower')!;
    const warn = events.find((e) => e.ev === 'warn')!;
    expect(lower.at - warn.at).toBeCloseTo(WARN_S, 1);
    expect(clear.at).toBeGreaterThan(warn.at + WARN_S + LOWER_S);
    expect(x.barrier).toBe(0);
    expect(x.lamp).toBeNull();
  });

  it('flashes its two lamps in turn and rings at every change, only while it warns', () => {
    const x = new LevelCrossing('half', AT, HW + CLEAR_M);
    const lamps: (0 | 1 | null)[] = [];
    let blinks = 0;
    let warnS = 0;
    run(x, [ours(AT - 120)], 30, (_t, ev) => {
      blinks += ev.filter((e) => e === 'blink').length;
      if (x.warning) warnS += DT;
      if (lamps.at(-1) !== x.lamp) lamps.push(x.lamp);
    });
    expect(lamps[0]).toBeNull();
    expect(lamps.at(-1)).toBeNull();
    const lit = lamps.slice(1, -1);
    // Alternating, never both, never a pause while it warns.
    for (let i = 1; i < lit.length; i++) expect(lit[i]).toBe(1 - lit[i - 1]!);
    expect(lit).not.toContain(null);
    expect(blinks).toBe(lit.length);
    expect(blinks).toBeGreaterThan(warnS / BLINK_S - 2);
  });

  it('stays down until the second train has passed too, when two trains meet on it', () => {
    for (const gap of [0, 15, 40, 90]) {
      const x = new LevelCrossing('full', AT, HW + CLEAR_M);
      // Ours comes along, and one the other way reaches the crossing `gap` metres later.
      const a = ours(AT - 150);
      const b = theirs(AT + 150 + gap);
      const { phases, events } = run(x, [a, b], 50, () => {
        if (onRoad(a.t, AT, HW) || onRoad(b.t, AT, HW)) {
          expect(x.phase, `gap ${gap}`).toBe('down');
          expect(x.barrier).toBe(1);
        }
      });
      // One warning for both: the barriers never rise between the two trains.
      expect(phases, `gap ${gap}`).toEqual(['idle', 'warning', 'lowering', 'down', 'raising', 'idle']);
      expect(events.filter((e) => e.ev === 'warn')).toHaveLength(1);
      expect(events.filter((e) => e.ev === 'clear')).toHaveLength(1);
    }
  });

  it('brings the barriers straight back down when another train comes while they rise', () => {
    const x = new LevelCrossing('full', AT, HW + CLEAR_M);
    // Ours clears the road after 13 s; the barriers take 3.5 s to rise. The other train
    // comes within the approach distance at 14.5 s, while they are on their way up.
    const a = ours(AT - 100);
    const b = theirs(AT + APPROACH_M + 9 * 14.5);
    const { phases } = run(x, [a, b], 40, () => {
      if (onRoad(b.t, AT, HW)) expect(x.phase).toBe('down');
    });
    expect(phases).toEqual([
      'idle',
      'warning',
      'lowering',
      'down',
      'raising',
      'lowering',
      'down',
      'raising',
      'idle',
    ]);
  });

  it('has its barriers down before any train reaches the road, however fast it comes', () => {
    for (const kind of ['full', 'half'] as const)
      for (const speed of [4, 8, CRUISE_SPEED, ONCOMING_CRUISE.max])
        for (const dir of [1, -1] as const) {
          const x = new LevelCrossing(kind, AT, HW + CLEAR_M);
          const r = dir > 0 ? ours(AT - 150, 30, speed) : theirs(AT + 150, 30, speed);
          let checked = false;
          run(x, [r], 60, () => {
            if (onRoad(r.t, AT, HW) && !checked) {
              checked = true;
              expect(x.barrier, `${kind} ${speed} m/s dir ${dir}`).toBe(1);
            }
          });
          expect(checked).toBe(true);
        }
  });

  it('runs the same way without barriers, and a crossing with only a cross still closes the road', () => {
    for (const kind of KINDS) {
      const x = new LevelCrossing(kind, AT, HW + CLEAR_M);
      const train = ours(AT - 150);
      let closedOnRoad = true;
      let openedAt = NaN;
      let clearAt = NaN;
      run(x, [train], 40, (time, ev) => {
        if (onRoad(train.t, AT, HW) && x.open) closedOnRoad = false;
        if (ev.includes('clear')) clearAt = time;
        if (ev.includes('open')) openedAt = time;
      });
      expect(closedOnRoad, kind).toBe(true);
      // Without barriers the road opens soon after the lights go out.
      if (!EQUIPMENT[kind].barriers) expect(openedAt - clearAt, kind).toBeLessThan(OPEN_S + 0.1);
      // No lamps on a crossing without signals.
      if (!EQUIPMENT[kind].lights) expect(x.warnings).toBe(1);
    }
    const plain = new LevelCrossing('cross', AT, HW + CLEAR_M);
    run(plain, [ours(AT - 60)], 3);
    expect(plain.open).toBe(false);
    expect(plain.lamp).toBeNull();
  });

  it('knows which trains hold it: coming up, on it, or not yet clear of the road', () => {
    const c = HW + CLEAR_M;
    expect(holds({ front: AT - APPROACH_M - 1, tail: AT - 120, dir: 1 }, AT, c)).toBe(false);
    expect(holds({ front: AT - APPROACH_M + 1, tail: AT - 110, dir: 1 }, AT, c)).toBe(true);
    expect(holds({ front: AT + 20, tail: AT - 5, dir: 1 }, AT, c)).toBe(true);
    expect(holds({ front: AT + 40, tail: AT + c + 0.1, dir: 1 }, AT, c)).toBe(false);
    // Coming the other way: towards smaller route distances.
    expect(holds({ front: AT + APPROACH_M - 1, tail: AT + 110, dir: -1 }, AT, c)).toBe(true);
    expect(holds({ front: AT - 40, tail: AT - c - 0.1, dir: -1 }, AT, c)).toBe(false);
    expect(holds({ front: AT - 200, tail: AT - 170, dir: -1 }, AT, c)).toBe(false);
  });
});

/** Ride a crossing with cars for `minutes`, trains coming at random from both sides. */
function busyCrossing(
  kind: CrossingKind,
  road: RoadKind,
  seed: number,
  minutes: number,
  check: (x: LevelCrossing, cars: RoadTraffic, trains: Runner[], wasOpen: boolean) => void,
) {
  const rng = new Rng(seed);
  const spec = ROADS[road];
  const x = new LevelCrossing(kind, AT, spec.halfWidth + CLEAR_M);
  const aC = 70;
  const cars = new RoadTraffic(
    { length: 140, zone: [aC + ZONE.lo, aC + ZONE.hi], stopOut: STOP_OUT, spec },
    seed * 7 + 1,
  );
  const trains: Runner[] = [];
  let nextOurs = rng.range(5, 40);
  let nextTheirs = rng.range(5, 40);
  for (let time = 0; time < minutes * 60; time += DT) {
    nextOurs -= DT;
    nextTheirs -= DT;
    if (nextOurs <= 0) {
      trains.push(ours(AT - 160, rng.range(19, 33), rng.range(6, CRUISE_SPEED)));
      nextOurs = rng.range(10, 70);
    }
    if (nextTheirs <= 0) {
      trains.push(theirs(AT + 160, rng.range(19, 33), rng.range(ONCOMING_CRUISE.min, ONCOMING_CRUISE.max)));
      nextTheirs = rng.range(10, 70);
    }
    for (const r of trains) step(r, DT);
    for (let i = trains.length - 1; i >= 0; i--)
      if (Math.abs(trains[i]!.t.front - AT) > 300) trains.splice(i, 1);
    const wasOpen = x.open;
    x.update(
      DT,
      trains.map((r) => r.t),
    );
    cars.update(DT, x.open);
    check(x, cars, trains, wasOpen);
  }
  return { x, cars };
}

const span = (c: RoadCar) => [c.a - CAR_LENGTH / 2, c.a + CAR_LENGTH / 2] as const;

describe('cars at a level crossing', () => {
  const roads: [CrossingKind, RoadKind][] = [
    ['full', 'avenue'],
    ['half', 'road'],
    ['lights', 'lane'],
    ['cross', 'track'],
  ];
  for (const [kind, road] of roads)
    it(`${kind} (${road}): no car ever drives onto the tracks while it warns, nor stands on them`, () => {
      let waited = 0;
      let maxQueue = 0;
      for (const seed of [1, 2, 3]) {
        const entered = new Set<number>();
        const { cars } = busyCrossing(kind, road, seed, 8, (x, traffic, trains, wasOpen) => {
          const zone = traffic.layout.zone;
          for (const c of traffic.cars) {
            // A car passes its stop line only while the road is open.
            if (c.entered && !entered.has(c.id)) {
              entered.add(c.id);
              expect(wasOpen || x.open, `car ${c.id} drove on during ${x.phase}`).toBe(true);
            }
            const [lo, hi] = span(c);
            const onTracks = hi > zone[0] && lo < zone[1];
            // Never standing on the tracks.
            if (onTracks) expect(c.v, `car ${c.id} stopped on the tracks`).toBeGreaterThan(0.5);
          }
          // No car on the tracks while a train is on the road (or about to be).
          if (trains.some((r) => onRoad(r.t, AT, ROADS[road].halfWidth + 3)))
            expect(traffic.onTracks().map((c) => c.id)).toEqual([]);
          // A small queue on each side, never more, and no car runs into another.
          for (const dir of [1, -1] as const) {
            const lane = traffic.cars.filter((c) => c.dir === dir).sort((p, q) => p.a - q.a);
            const queue = lane.filter((c) => c.waiting).length;
            maxQueue = Math.max(maxQueue, queue);
            expect(queue).toBeLessThanOrEqual(ROADS[road].queue);
            for (let i = 1; i < lane.length; i++)
              expect(span(lane[i]!)[0] - span(lane[i - 1]!)[1]).toBeGreaterThan(CAR_GAP - 0.05);
          }
          waited += traffic.waiting;
        });
        // Cars keep coming and going over the crossing.
        expect(cars.crossed, `${kind} seed ${seed}`).toBeGreaterThan(8);
      }
      expect(waited).toBeGreaterThan(0);
      expect(maxQueue).toBeGreaterThanOrEqual(1);
    });

  it('waits at the stop line, and drives on smoothly once the road opens', () => {
    const spec = ROADS.road;
    const x = new LevelCrossing('half', AT, spec.halfWidth + CLEAR_M);
    const aC = 70;
    const cars = new RoadTraffic(
      { length: 140, zone: [aC + ZONE.lo, aC + ZONE.hi], stopOut: STOP_OUT, spec },
      5,
    );
    const train = ours(AT - 140);
    let waitingWhileDown = 0;
    let movedAfter = false;
    let opened = false;
    for (let time = 0; time < 60; time += DT) {
      step(train, DT);
      x.update(DT, [train.t]);
      cars.update(DT, x.open);
      if (x.phase === 'down') waitingWhileDown = Math.max(waitingWhileDown, cars.waiting);
      if (x.phase === 'down')
        for (const c of cars.cars.filter((c) => c.waiting)) {
          // Front at the stop line or behind the car ahead, never past it.
          const front = c.a + (c.dir * CAR_LENGTH) / 2;
          expect((front - cars.stopLine(c.dir)) * c.dir).toBeLessThanOrEqual(1e-6);
        }
      if (opened && cars.cars.some((c) => c.entered && c.v > 1)) movedAfter = true;
      if (x.phase === 'idle' && x.warnings > 0) opened = true;
    }
    expect(waitingWhileDown).toBeGreaterThanOrEqual(1);
    expect(movedAfter).toBe(true);
    expect(cars.waiting).toBe(0);
  });

  for (const road of ['avenue', 'road', 'lane', 'track'] as const)
    it(`${road}: a car is called for our train, so one always waits in the picture`, () => {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const spec = ROADS[road];
        const kind = crossingKind(road);
        const x = new LevelCrossing(kind, AT, spec.halfWidth + CLEAR_M);
        const aC = 60;
        // A quiet road: no car on it yet.
        const cars = new RoadTraffic(
          { length: 150, zone: [aC + ZONE.lo, aC + ZONE.hi], stopOut: STOP_OUT, spec },
          seed,
          0,
        );
        const train = ours(AT - 260);
        let calledWaits = false;
        for (let time = 0; time < 40; time += DT) {
          step(train, DT);
          x.update(DT, [train.t]);
          const toWarn = AT - APPROACH_M - train.t.front;
          cars.update(DT, x.open, toWarn > 0 ? toWarn / train.speed : null, -1);
          // On our side of the line (the camera's), a car waits when our train arrives.
          if (onRoad(train.t, AT, spec.halfWidth) && cars.cars.some((c) => c.dir === -1 && c.waiting))
            calledWaits = true;
        }
        expect(calledWaits, `${road} seed ${seed}`).toBe(true);
        expect(CALL_S).toBeLessThan(
          SHOT_AHEAD_M / CRUISE_SPEED - (SHOT_AHEAD_M - APPROACH_M) / CRUISE_SPEED + 3,
        );
      }
    });
});

describe('which crossing a road gets', () => {
  it('the bigger the road, the more the crossing has', () => {
    expect(CROSSING_FOR_ROAD).toEqual({ avenue: 'full', road: 'half', lane: 'lights', track: 'cross' });
    expect(EQUIPMENT.full).toEqual({ barriers: 'full', lights: true, bell: true });
    expect(EQUIPMENT.half).toEqual({ barriers: 'half', lights: true, bell: true });
    expect(EQUIPMENT.lights).toEqual({ barriers: null, lights: true, bell: true });
    expect(EQUIPMENT.cross).toEqual({ barriers: null, lights: false, bell: false });
  });

  it('full barriers in the city, simpler crossings in the country', () => {
    const tally = (w: WorldId) => {
      const rng = new Rng(9);
      const n: Record<CrossingKind, number> = { full: 0, half: 0, lights: 0, cross: 0 };
      for (let i = 0; i < 400; i++) n[crossingKind(pickRoad(w, rng))]++;
      return n;
    };
    expect(tally('city')).toEqual({ full: 400, half: 0, lights: 0, cross: 0 });
    for (const w of ['meadow', 'desert', 'jungle', 'rainbow'] as const) {
      const n = tally(w);
      expect(n.full, w).toBe(0);
      expect(n.lights + n.cross, w).toBeGreaterThan(n.half);
    }
    // Field tracks with only a cross exist only in the country.
    for (const w of ['city', 'harbor', 'mountains', 'sea'] as const) expect(tally(w).cross, w).toBe(0);
    for (const w of ALL_WORLDS) expect(Object.keys(WORLD_ROADS[w]).length, w).toBeGreaterThan(0);
  });

  it('every crossing piece gets a road from its world; no other piece has one', () => {
    const rng = new Rng(3);
    for (const w of ALL_WORLDS)
      for (const kind of Object.keys(PROFILES) as (keyof typeof PROFILES)[]) {
        const spec = planPiece({
          id: 1,
          world: w,
          kind,
          start: { x: 0, z: 0, ang: 0 },
          bias: 0,
          rng: rng.fork(1),
        });
        if (kind === 'crossing') expect(Object.keys(WORLD_ROADS[w])).toContain(spec.road);
        else expect(spec.road).toBeUndefined();
      }
  });
});

/** Every crossing on long seeded rides through each world (staying in it), with the distance from the one before. */
function crossingsOnRides(): { piece: Piece; world: WorldId; gap: number | null }[] {
  const out: { piece: Piece; world: WorldId; gap: number | null }[] = [];
  for (const world of ENABLED_WORLDS)
    for (const seed of [1, 7, 42]) {
      const route = new Route({
        seed,
        startWorld: world,
        worlds: ENABLED_WORLDS,
        isVisited: () => false,
        stations: true,
      });
      let last: number | null = null;
      for (let s = 0; s < 15_000; s += 10) {
        const p = route.update(s);
        if (p?.crossingS !== undefined) {
          const at = p.s0 + p.crossingS;
          out.push({ piece: p, world, gap: last === null ? null : at - last });
          last = at;
        }
      }
    }
  return out;
}

describe('where crossings are', () => {
  const all = crossingsOnRides();

  it('come in every world, about once every one or two minutes of riding', () => {
    const minutes = (gaps: number[]) => gaps.reduce((a, b) => a + b, 0) / gaps.length / CRUISE_SPEED / 60;
    const per = new Map<WorldId, number>();
    for (const w of ENABLED_WORLDS) {
      const gaps = all.filter((c) => c.world === w && c.gap !== null).map((c) => c.gap!);
      expect(gaps.length, w).toBeGreaterThan(5);
      per.set(w, minutes(gaps));
    }
    // At the cruising speed (the stops at stations come on top): more often in the city
    // than in the mountains, where the line is mostly in tunnels.
    const avg = minutes(all.filter((c) => c.gap !== null).map((c) => c.gap!));
    expect(avg).toBeGreaterThan(0.9);
    expect(avg).toBeLessThan(2);
    for (const [w, m] of per) {
      expect(m, w).toBeGreaterThan(0.6);
      expect(m, w).toBeLessThan(3.2);
    }
    expect(per.get('city')!).toBeLessThan(per.get('mountains')!);
  });

  it('never at a station or a junction: the camera shot fits between the switches', () => {
    const longest = trainLength(5);
    for (const { piece } of all) {
      const c = piece.crossingS!;
      expect(piece.spec.kind).toBe('crossing');
      expect(piece.stationS).toBeUndefined();
      expect(piece.tunnel ?? piece.bridge ?? piece.viaduct).toBeUndefined();
      // The shot starts after the train has left the last switch behind...
      expect(c - SHOT_AHEAD_M).toBeGreaterThan(5);
      // ...and it has glided back over the train before the next junction's buttons show.
      const glideBack = 2.2 * CRUISE_SPEED;
      expect(piece.path.length - (c + longest + SHOT_AFTER_M + glideBack)).toBeGreaterThan(JUNCTION_SHOW);
      // Flat and straight around the crossing, so the road meets the line square.
      for (const ds of [-25, 0, 25]) expect(piece.path.heightAt(c + ds)).toBe(0);
      expect(Math.abs(piece.path.headingAt(c - 25) - piece.path.headingAt(c + 25))).toBeLessThan(0.04);
      // Never the way into another world: a crossing piece continues the world it is in.
      expect(WORLDS[piece.spec.world].signature).not.toBe('crossing');
    }
  });

  it('the road goes on across the line on both sides, and along the shore by the sea', () => {
    let shores = 0;
    for (const w of ENABLED_WORLDS)
      for (const { piece } of all.filter((c) => c.world === w).slice(0, 8)) {
        const steps = buildCrossing(piece, new GeoBuilder(), () => true);
        let r = steps.next();
        while (!r.done) r = steps.next();
        const { view } = r.value;
        const inner = view as unknown as { road: PiecePath; aC: number; ground: [number, number] };
        const { road, aC } = inner;
        const c = view.focus.centre;
        // It crosses our track at aC, square to the line.
        const p = road.pointAt(aC);
        expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeLessThan(0.3);
        expect(Math.abs(Math.abs(road.headingAt(aC) - view.focus.heading) - Math.PI / 2)).toBeLessThan(0.02);
        // It reaches well out on both sides.
        expect(aC, w).toBeGreaterThan(30);
        expect(road.length - aC, w).toBeGreaterThan(30);
        expect(view.state.kind).toBe(crossingKind(piece.spec.road!));
        if (!WORLDS[w].water) continue;
        // Along the sea or the harbour, the arm on the water's side turns along the shore,
        // its edge always short of the water (sea: 15 m out, harbour: 14 m, see decor).
        shores++;
        const side = piece.spec.side;
        const water = Math.abs(outward(side * (w === 'sea' ? 15 : 14)));
        const hw = ROADS[piece.spec.road!].halfWidth;
        let along = 0;
        for (let a = 0; a <= road.length; a += 1) {
          const q = road.pointAt(a);
          const near = piece.path.distanceXZ(q.x, q.z, 1);
          const right =
            (q.x - c.x) * -Math.sin(view.focus.heading) + (q.z - c.z) * Math.cos(view.focus.heading);
          if (Math.sign(right) !== side) continue;
          expect(near + hw, `${w} a=${a}`).toBeLessThan(water);
          if (Math.abs(near - Math.abs(outward(side * (w === 'sea' ? 11 : 9.5)))) < 0.5) along++;
        }
        expect(along, w).toBeGreaterThan(40);
        // On the harbour's quay the road lies on top of it.
        if (w === 'harbor') expect(inner.ground[side > 0 ? 1 : 0]).toBeGreaterThan(QUAY_Y);
      }
    expect(shores).toBeGreaterThan(8);
  });

  it('rises over the tracks to the rails, with gentle ramps', () => {
    expect(roadHeight(0)).toBeCloseTo(DECK_Y, 5);
    expect(roadHeight(SECOND_LAT)).toBeCloseTo(DECK_Y, 5);
    expect(roadHeight(ZONE.hi + STOP_OUT + 5)).toBe(ROAD_Y);
    expect(roadHeight(ZONE.lo - STOP_OUT - 5)).toBe(ROAD_Y);
    // On a harbour's quay (here on the right) it comes down to the quay instead.
    expect(roadHeight(ZONE.hi + STOP_OUT + 5, [ROAD_Y, 0.37])).toBe(0.37);
    expect(roadHeight(ZONE.lo - STOP_OUT - 5, [ROAD_Y, 0.37])).toBe(ROAD_Y);
    for (let r = -20; r < 20; r += 0.25)
      expect(Math.abs(roadHeight(r + 0.25) - roadHeight(r))).toBeLessThan(0.06);
  });

  it('keeps piece features clear of the crossing', () => {
    for (const { piece } of all) expect(inRange(piece.tunnel, piece.crossingS!, 40)).toBe(false);
  });
});
