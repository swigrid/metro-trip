import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { TRACK_GAP } from '../src/core/doubleTrack';
import {
  ANSWER_M,
  FOLLOW_GAP_M,
  GREET_M,
  HORN_COOLDOWN_S,
  ModelPool,
  ONCOMING_GAP_S,
  OncomingLine,
  OncomingPlanner,
  OncomingTraffic,
  STATION_PASS_SPEED,
  frontS,
  oncomingLine,
  tailS,
  type Oncoming,
  type TrafficEvent,
  type TrafficView,
} from '../src/core/oncoming';
import { makePiece, type Piece } from '../src/core/path';
import { Rng } from '../src/core/rng';
import { Route } from '../src/core/route';
import { planPiece } from '../src/core/trackPlan';
import { TrainSim } from '../src/core/trainSim';
import { ENABLED_WORLDS } from '../src/core/worlds';
import { TRAIN_SETS, trainSet } from '../src/render/trainSets';
import { CAR_WIDTH, trainLength } from '../src/render/train';

const SETS = TRAIN_SETS.map((t) => t.id);
const lengthOf = (id: string) => trainLength(trainSet(id).cars);
const DT = 1 / 30;

describe('OncomingLine', () => {
  it('measures the second track along a run of pieces and maps it back to route distance', () => {
    const rng = new Rng(4);
    let start = { x: 0, z: 0, ang: 0 };
    const pieces: Piece[] = [];
    let s0 = 0;
    for (const kind of ['plain', 'hills', 'station', 'viaduct', 'tunnel'] as const) {
      const spec = planPiece({
        id: pieces.length + 1,
        world: 'meadow',
        kind,
        start,
        bias: 0,
        rng: rng.fork(1),
      });
      const p = makePiece(spec, s0);
      pieces.push(p);
      s0 += p.path.length;
      start = spec.end;
    }
    // The line along them measures the second track and maps back to route distance.
    const line = new OncomingLine(pieces);
    expect(line.length).toBeCloseTo(
      pieces.reduce((sum, p) => sum + p.path2.length, 0),
      3,
    );
    expect(line.routeS(0)).toBeCloseTo(0, 3);
    expect(line.routeS(line.length)).toBeCloseTo(s0, 0);
  });
});

describe('OncomingPlanner (fixed seed)', () => {
  it('repeats the same trains and gaps for the same seed', () => {
    const run = () => {
      const p = new OncomingPlanner(77, SETS);
      return Array.from({ length: 20 }, () => [p.pick(), p.gap().toFixed(3), p.cruise().toFixed(3)]);
    };
    expect(run()).toEqual(run());
    const other = new OncomingPlanner(78, SETS);
    expect(Array.from({ length: 20 }, () => other.pick())).not.toEqual(run().map((r) => r[0]));
  });

  it('comes every 30 to 90 seconds with any train, metro or steam, never the same twice in a row', () => {
    const p = new OncomingPlanner(5, SETS);
    const picks = Array.from({ length: 200 }, () => p.pick());
    const gaps = Array.from({ length: 200 }, () => p.gap());
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(ONCOMING_GAP_S.min);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(ONCOMING_GAP_S.max);
    // Spread over the whole range, not stuck at one end.
    expect(gaps.filter((g) => g < 50).length).toBeGreaterThan(30);
    expect(gaps.filter((g) => g > 70).length).toBeGreaterThan(30);
    for (let i = 1; i < picks.length; i++) expect(picks[i]).not.toBe(picks[i - 1]);
    // Every set turns up: metro trains in all colours and steam trains.
    expect(new Set(picks)).toEqual(new Set(SETS));
    expect(picks.some((id) => trainSet(id).kind === 'steam')).toBe(true);
  });

  it("never sends the child's own train the other way", () => {
    const p = new OncomingPlanner(6, SETS);
    const picks = Array.from({ length: 100 }, () => p.pick('red'));
    expect(picks).not.toContain('red');
    expect(new Set(picks).size).toBe(SETS.length - 1);
    // Picked ahead of time, and picked again if the child has since chosen that very train.
    const traffic = new OncomingTraffic(new OncomingPlanner(6, SETS), lengthOf);
    const next = traffic.upcoming;
    expect(traffic.upcoming).toBe(next);
    traffic.avoid = next;
    expect(traffic.upcoming).not.toBe(next);
  });
});

/** What a train was like in one frame (the traffic keeps changing the trains themselves). */
interface Snapshot {
  id: number;
  dist: number;
  speed: number;
  front: number;
  tail: number;
  /** Distance of its front from a platform's centre, along the line (Infinity when not at a station). */
  platform: number;
}
const snapshot = (t: Oncoming): Snapshot => {
  const { piece, local } = t.line.locate(t.u);
  return {
    id: t.id,
    dist: t.dist,
    speed: t.speed,
    front: frontS(t),
    tail: tailS(t),
    platform: piece.stationS === undefined ? Infinity : Math.abs(piece.path2.baseS(local) - piece.stationS),
  };
};

/** A ride like the game's: our train with its stations (doors tapped at once) and junctions taken at random. */
function ride(seed: number, seconds: number, inSightM = 180) {
  const behind: Piece[] = [];
  const route = new Route({
    seed,
    startWorld: 'meadow',
    worlds: ENABLED_WORLDS,
    isVisited: () => false,
    stations: true,
    listener: {
      removed: (p, why) => {
        if (why === 'passed') behind.push(p);
        while (behind.length > 3) behind.shift();
      },
    },
  });
  const sim = new TrainSim(40);
  const L = trainLength(3);
  const traffic = new OncomingTraffic(new OncomingPlanner(seed, SETS), lengthOf);
  const rng = new Rng(seed + 1);
  const front = new Vector3();
  const view: TrafficView = {
    ourS: 0,
    ourFront: front,
    ourLength: L,
    line: () => oncomingLine(route, behind, false),
    // A stand-in for the camera: whatever is closer than the fog is in sight.
    inSight: (t) =>
      t.line.pointAt(t.u).distanceTo(front) < inSightM ||
      t.line.pointAt(t.u + t.length).distanceTo(front) < inSightM,
    hasTrack: () => true,
  };
  const events: (TrafficEvent & { at: number })[] = [];
  let decided = -1;
  const frames: { ours: Vector3[]; theirs: Vector3[][]; trains: Snapshot[] }[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const stop = route.nextStop(sim.s - L / 2);
    sim.update(DT, stop, L / 2);
    if (sim.doorPrompt === 'open') sim.openDoors();
    if (sim.phase === 'boarding') sim.boarded();
    if (sim.doorPrompt === 'close') sim.closeDoors();
    if (route.junctionsPassed !== decided && route.candidates?.turn) {
      decided = route.junctionsPassed;
      if (rng.chance(0.5)) route.setChoice('turn');
    }
    route.update(sim.s);
    route.pointAt(sim.s, front);
    view.ourS = sim.s;
    for (const ev of traffic.update(DT, view)) events.push({ ...ev, at: traffic.time });
    const ours: Vector3[] = [];
    for (let d = 0; d <= L; d += 2) ours.push(route.pointAt(sim.s - d));
    const theirs = traffic.trains.map((o) => {
      const pts: Vector3[] = [];
      for (let d = 0; d <= o.length; d += 2) pts.push(o.line.pointAt(o.u + d));
      return pts;
    });
    frames.push({ ours, theirs, trains: traffic.trains.map(snapshot) });
  }
  return { route, sim, traffic, events, frames };
}

describe('OncomingTraffic', () => {
  const runs = [11, 23, 1234].map((seed) => ({ seed, ...ride(seed, 600) }));

  it.each(runs)(
    'seed $seed: trains come one at a time (two at most), at random 30-90 s gaps',
    ({ events, frames }) => {
      const spawns = events.filter((e) => e.type === 'spawn');
      // Ten minutes bring several trains...
      expect(spawns.length).toBeGreaterThanOrEqual(5);
      for (let i = 1; i < spawns.length; i++)
        expect(spawns[i]!.at - spawns[i - 1]!.at).toBeGreaterThanOrEqual(ONCOMING_GAP_S.min - 1e-6);
      // ...never more than two at once, and mostly just one.
      const counts = frames.map((f) => f.trains.length);
      expect(Math.max(...counts)).toBeLessThanOrEqual(2);
      expect(counts.filter((c) => c === 2).length).toBeLessThan(counts.filter((c) => c === 1).length);
      // Different trains, metro and steam alike.
      const sets = spawns.map((e) => e.train.setId);
      for (let i = 1; i < sets.length; i++) expect(sets[i]).not.toBe(sets[i - 1]);
    },
  );

  it.each(runs)(
    'seed $seed: they never touch our train or each other (they run on the other track)',
    ({ frames }) => {
      let closest = Infinity;
      for (const f of frames)
        for (const pts of f.theirs)
          for (const a of pts) for (const b of f.ours) closest = Math.min(closest, a.distanceTo(b));
      // Car bodies are 2.5 m wide, so centre lines further apart than that never touch. The
      // tracks are 4 m apart; only right at a junction, where the branch swings out a little
      // before it turns, do they come closer, and still with room between the cars.
      // (A branch along the water swings out most: on seed 23 at a junction into the harbour the
      // centre lines come to 2.74 m, still a hand's breadth between the cars.)
      expect(closest).toBeGreaterThan(CAR_WIDTH + 0.2);
      expect(closest).toBeLessThanOrEqual(TRACK_GAP + 0.01);
      for (const f of frames) {
        const [a, b] = [...f.trains].sort((x, y) => x.front - y.front);
        if (a && b) expect(b.front - a.tail).toBeGreaterThan(FOLLOW_GAP_M / 2);
      }
    },
  );

  it.each(runs)('seed $seed: every meeting brings exactly one horn and flash', ({ events, frames }) => {
    const met = new Set<number>();
    const near = new Set<number>();
    for (const f of frames)
      for (const t of f.trains) {
        if (t.dist < GREET_M * 0.8) met.add(t.id);
        if (t.dist < GREET_M) near.add(t.id);
      }
    expect(met.size).toBeGreaterThanOrEqual(3);
    const greets = events.filter((e) => e.type === 'greet');
    for (const id of met) expect(greets.filter((e) => e.train.id === id)).toHaveLength(1);
    // A greeting only when they really meet, and no other horns without the child.
    for (const g of greets) expect(near.has(g.train.id)).toBe(true);
    expect(new Set(greets.map((g) => g.train.id)).size).toBe(greets.length);
    expect(events.filter((e) => e.type === 'answer')).toHaveLength(0);
  });

  it.each(runs)(
    'seed $seed: passed trains go once out of sight and nothing piles up',
    ({ events, traffic }) => {
      const spawned = events.filter((e) => e.type === 'spawn').map((e) => e.train.id);
      const gone = events.filter((e) => e.type === 'gone').map((e) => e.train.id);
      expect(spawned.length - gone.length).toBe(traffic.trains.length);
      expect(traffic.trains.length).toBeLessThanOrEqual(2);
      expect(new Set(gone).size).toBe(gone.length);
    },
  );

  it('rolls slowly through stations without ever stopping', () => {
    const { frames, route } = ride(23, 600);
    let slowest = Infinity;
    let inStation = 0;
    for (const f of frames)
      for (const t of f.trains) {
        slowest = Math.min(slowest, t.speed);
        if (t.platform < 10) {
          inStation++;
          expect(t.speed).toBeLessThanOrEqual(STATION_PASS_SPEED + 0.01);
        }
      }
    expect(inStation).toBeGreaterThan(0);
    expect(slowest).toBeGreaterThan(STATION_PASS_SPEED - 0.5);
    expect(route.junctionsPassed).toBeGreaterThan(5);
  });
});

/** A straight double track and one train on it, `ahead` metres in front of our train's front. */
function meeting(ahead: number) {
  const rng = new Rng(3);
  let start = { x: 0, z: 0, ang: 0 };
  const pieces: Piece[] = [];
  let s0 = 0;
  for (let i = 0; i < 4; i++) {
    const spec = planPiece({ id: i + 1, world: 'meadow', kind: 'plain', start, bias: 0, rng: rng.fork(i) });
    const p = makePiece(spec, s0);
    pieces.push(p);
    s0 += p.path.length;
    start = spec.end;
  }
  const line = new OncomingLine(pieces);
  const traffic = new OncomingTraffic(new OncomingPlanner(9, SETS), lengthOf, 1e9);
  const ourS = 300;
  const ourFront = new Vector3();
  const view: TrafficView = {
    ourS,
    ourFront,
    ourLength: trainLength(3),
    line: () => null,
    inSight: () => true,
    hasTrack: () => true,
  };
  const under = pieces.find((p) => ourS <= p.s0 + p.path.length)!;
  under.path.pointAt(ourS - under.s0, ourFront);
  // Find where along the second track the front is `ahead` metres away.
  let u = 0;
  while (line.routeS(u) < ourS + ahead) u += 0.25;
  const train: Oncoming = {
    id: 1,
    setId: 'steam-blue',
    length: lengthOf('steam-blue'),
    line,
    u,
    speed: 9,
    cruise: 9,
    greeted: false,
    lastHorn: -Infinity,
    answerAt: null,
    dist: Infinity,
  };
  traffic.trains.push(train);
  return { traffic, train, view, ourFront };
}

describe('the oncoming train answers the child', () => {
  it('answers our horn once, right after it, when it is near', () => {
    const { traffic, train, view, ourFront } = meeting(100);
    traffic.update(DT, view);
    expect(traffic.honked(ourFront, 1.2)).toBe(train);
    // Not over our horn: only after it has sounded.
    const early: TrafficEvent[] = [];
    for (let t = 0; t < 1.2; t += DT) early.push(...traffic.update(DT, view));
    expect(early.filter((e) => e.type === 'answer')).toHaveLength(0);
    const later: TrafficEvent[] = [];
    for (let t = 0; t < 1; t += DT) later.push(...traffic.update(DT, view));
    expect(later.filter((e) => e.type === 'answer').map((e) => e.train)).toEqual([train]);
    expect(traffic.answers).toBe(1);
    // Wild honking does not make it honk back every time.
    expect(traffic.honked(ourFront, 0.5)).toBeNull();
    for (let t = 0; t < HORN_COOLDOWN_S; t += DT) traffic.update(DT, view);
    expect(traffic.honked(ourFront, 0.5)).toBe(train);
  });

  it('does not answer from far away', () => {
    const { traffic, view, ourFront } = meeting(ANSWER_M + 40);
    traffic.update(DT, view);
    expect(traffic.honked(ourFront, 1)).toBeNull();
    const events: TrafficEvent[] = [];
    for (let t = 0; t < 3; t += DT) events.push(...traffic.update(DT, view));
    expect(events.filter((e) => e.type === 'answer')).toHaveLength(0);
  });

  it('greets once when they meet; a horn it has sounded already counts as the greeting', () => {
    const plain = meeting(200);
    const greets: TrafficEvent[] = [];
    for (let t = 0; t < 30; t += DT) greets.push(...plain.traffic.update(DT, plain.view));
    expect(greets.filter((e) => e.type === 'greet')).toHaveLength(1);

    const answered = meeting(80);
    answered.traffic.update(DT, answered.view);
    answered.traffic.honked(answered.ourFront, 0.3);
    const events: TrafficEvent[] = [];
    for (let t = 0; t < 30; t += DT) events.push(...answered.traffic.update(DT, answered.view));
    const horns = events.filter((e) => e.type === 'greet' || e.type === 'answer');
    expect(horns.map((e) => e.type)).toEqual(['answer']);
  });

  it('a tap makes it sound its horn now, so it does not answer on top of that', () => {
    const { traffic, train, view, ourFront } = meeting(100);
    traffic.update(DT, view);
    traffic.tapped(train);
    expect(traffic.honked(ourFront, 1)).toBeNull();
  });
});

describe('recycling', () => {
  it('keeps a passed train while it is in sight and lets it go once it is out of sight', () => {
    const { traffic, train, view } = meeting(60);
    let gone: TrafficEvent[] = [];
    for (let t = 0; t < 20; t += DT) gone.push(...traffic.update(DT, view));
    expect(gone.filter((e) => e.type === 'gone')).toHaveLength(0);
    expect(frontS(train)).toBeLessThan(view.ourS - view.ourLength);
    view.inSight = () => false;
    gone = traffic.update(DT, view);
    expect(gone.map((e) => e.type)).toEqual(['gone']);
    expect(traffic.trains).toHaveLength(0);
  });

  it('goes when the track under it has gone from the scene', () => {
    const { traffic, view } = meeting(150);
    view.hasTrack = () => false;
    expect(traffic.update(DT, view).map((e) => e.type)).toEqual(['gone']);
  });

  it('reuses built train models by set and drops the oldest when full', () => {
    const dropped: string[] = [];
    const pool = new ModelPool<string>(2, (m) => dropped.push(m));
    pool.give('green', 'green#1');
    pool.give('steam-red', 'steam-red#1');
    expect(pool.take('green')).toBe('green#1');
    expect(pool.take('green')).toBeNull();
    pool.give('blue', 'blue#1');
    pool.give('yellow', 'yellow#1');
    expect(dropped).toEqual(['steam-red#1']);
    expect(pool.size).toBe(2);
    pool.clear();
    expect(dropped).toEqual(['steam-red#1', 'blue#1', 'yellow#1']);
  });
});
