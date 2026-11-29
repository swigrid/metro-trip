import { describe, expect, it } from 'vitest';
import { AUTO_RESUME_S, CRUISE_SPEED, DWELL, TrainSim, type SimEvent } from '../src/core/trainSim';
import { PlaySession } from '../src/core/session';
import type { StopPoint } from '../src/core/route';

const run = (sim: TrainSim, seconds: number, stop: StopPoint | null = null, offset = 0, dt = 1 / 60) => {
  const events: SimEvent[] = [];
  for (let t = 0; t < seconds; t += dt) events.push(...sim.update(dt, stop, offset));
  return events;
};

describe('TrainSim', () => {
  it('accelerates to cruise speed on its own', () => {
    const sim = new TrainSim();
    run(sim, 10);
    expect(sim.speed).toBeCloseTo(CRUISE_SPEED, 3);
    expect(sim.s).toBeGreaterThan(50);
  });

  it('stop button holds the train and it resumes by itself after 3 s', () => {
    const sim = new TrainSim();
    run(sim, 10);
    sim.toggleHold();
    run(sim, 3);
    expect(sim.speed).toBe(0);
    const events = run(sim, AUTO_RESUME_S + 0.5);
    expect(events.some((e) => e.type === 'resume')).toBe(true);
    expect(sim.held).toBe(false);
    run(sim, 8);
    expect(sim.speed).toBeCloseTo(CRUISE_SPEED, 1);
  });

  it('pressing again releases the hold immediately', () => {
    const sim = new TrainSim();
    run(sim, 10);
    sim.toggleHold();
    run(sim, 1);
    expect(sim.toggleHold()).toBe(false);
    const v = sim.speed;
    run(sim, 1);
    expect(sim.speed).toBeGreaterThan(v);
  });

  it('brakes exactly to a station and runs the full dwell sequence', () => {
    const sim = new TrainSim();
    run(sim, 8);
    const stop: StopPoint = { pieceId: 7, s: sim.s + 150, kind: 'station' };
    const events = run(sim, 60, stop, 7);
    const types = events.map((e) => e.type);
    expect(types).toEqual(['arrive', 'doorsOpen', 'boarding', 'announce', 'doorsClose', 'depart']);
    // It departed and does not stop at the same station again.
    expect(sim.s).toBeGreaterThan(stop.s + 7 + 50);
    const total = Object.values(DWELL).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(8);
  });

  it('stops within centimetres of the stop point', () => {
    const sim = new TrainSim();
    run(sim, 8);
    const stop: StopPoint = { pieceId: 1, s: sim.s + 90, kind: 'station' };
    for (let i = 0; i < 6000; i++) {
      const ev = sim.update(1 / 60, stop, 7);
      if (ev.some((e) => e.type === 'arrive')) break;
    }
    expect(sim.s).toBeCloseTo(stop.s + 7, 2);
  });

  it('waits at the station while held, then departs', () => {
    const sim = new TrainSim();
    run(sim, 8);
    const stop: StopPoint = { pieceId: 3, s: sim.s + 60, kind: 'station' };
    expect(run(sim, 25, stop, 0).at(-1)?.type).toBe('depart');
    sim.reset(0);
    run(sim, 8);
    const stop2: StopPoint = { pieceId: 4, s: sim.s + 60, kind: 'station' };
    run(sim, 14, stop2, 0);
    sim.held = true;
    sim.holdLeft = 999;
    let events = run(sim, 20, stop2, 0);
    expect(events.some((e) => e.type === 'depart')).toBe(false);
    sim.held = false;
    events = run(sim, 1, stop2, 0);
    expect(events.some((e) => e.type === 'depart')).toBe(true);
  });

  it('extends the announcement for a longer recording', () => {
    const sim = new TrainSim();
    run(sim, 8);
    const stop: StopPoint = { pieceId: 9, s: sim.s + 40, kind: 'station' };
    let t = 0;
    let announceAt = -1;
    let closeAt = -1;
    for (; t < 60; t += 1 / 60) {
      for (const e of sim.update(1 / 60, stop, 0)) {
        if (e.type === 'announce') {
          announceAt = t;
          sim.extendAnnouncement(6);
        }
        if (e.type === 'doorsClose') closeAt = t;
      }
      if (closeAt > 0) break;
    }
    expect(closeAt - announceAt).toBeGreaterThan(5.9);
  });

  it('falls asleep in the depot', () => {
    const sim = new TrainSim();
    run(sim, 5);
    const events = run(sim, 60, { pieceId: 2, s: sim.s + 80, kind: 'depot' });
    expect(events.map((e) => e.type)).toEqual(['depot']);
    expect(sim.asleep).toBe(true);
    expect(sim.toggleHold()).toBe(false);
  });
});

describe('PlaySession', () => {
  it('sends the metro home when the time is up, once', () => {
    const s = new PlaySession(15);
    let fired = 0;
    for (let i = 0; i < 15 * 60 + 5; i++) if (s.update(1)) fired++;
    expect(fired).toBe(1);
    expect(s.state).toBe('homeward');
    expect(s.remaining).toBe(0);
    s.sleep();
    expect(s.state).toBe('asleep');
    s.restart();
    expect(s.state).toBe('playing');
    expect(s.remaining).toBe(15 * 60);
  });

  it('never ends without a limit', () => {
    const s = new PlaySession(0);
    for (let i = 0; i < 10000; i++) expect(s.update(1)).toBe(false);
    expect(s.remaining).toBe(Infinity);
  });
});

describe('heading home', () => {
  it('reaches the depot and sleeps, even if it was pushed past the stop', async () => {
    const { Route } = await import('../src/core/route');
    for (const jump of [0, 400]) {
      const route = new Route({
        seed: 5,
        startWorld: 'meadow',
        worlds: ['meadow', 'sea'],
        isVisited: () => false,
        stations: true,
      });
      const sim = new TrainSim(40);
      route.requestDepot();
      let jumped = false;
      for (let t = 0; t < 400 && !sim.asleep; t += 1 / 30) {
        route.tryDepotNow(sim.s);
        if (!jumped && jump && route.chain.at(-1)!.spec.kind === 'depot') {
          for (let d = 0; d < jump; d += 5) route.update((sim.s += 5));
          jumped = true;
        }
        sim.update(1 / 30, route.nextStop(sim.s - 9.75), 9.75);
        route.update(sim.s);
      }
      expect(sim.asleep).toBe(true);
      const depot = route.chain.at(-1)!;
      expect(depot.spec.kind).toBe('depot');
      expect(sim.s).toBeCloseTo(depot.s0 + depot.depotS! + 9.75, 1);
    }
  });
});
