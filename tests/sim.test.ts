import { describe, expect, it } from 'vitest';
import { AUTO_RESUME_S, CRUISE_SPEED, JERK, TrainSim, type SimEvent } from '../src/core/trainSim';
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

  it('stop and go tapped in quick turns: no jolts, and the train ends as the last tap said', () => {
    for (const taps of [9, 10]) {
      const sim = new TrainSim();
      run(sim, 10);
      const dt = 1 / 60;
      let worst = 0;
      let speed = sim.speed;
      let accel = sim.accel;
      for (let i = 0; i < taps; i++) {
        sim.toggleHold();
        for (let t = 0; t < 0.2; t += dt) {
          sim.update(dt, null, 0);
          worst = Math.max(worst, Math.abs(sim.accel - accel));
          // The speed never jumps either.
          expect(Math.abs(sim.speed - speed)).toBeLessThan(5 * dt);
          speed = sim.speed;
          accel = sim.accel;
        }
      }
      // Braking and pulling away build up and fade, frame by frame.
      expect(worst).toBeLessThanOrEqual(JERK * dt + 1e-9);
      expect(sim.speed).toBeGreaterThan(CRUISE_SPEED / 2);
      expect(sim.held).toBe(taps % 2 === 1);
      run(sim, 4);
      if (taps % 2) expect(sim.speed).toBe(0);
      else expect(sim.speed).toBeCloseTo(CRUISE_SPEED, 3);
    }
  });

  it('the stop button still stops the train within a few metres more than a hard brake', () => {
    const sim = new TrainSim();
    run(sim, 10);
    const s0 = sim.s;
    sim.toggleHold();
    run(sim, 4);
    expect(sim.speed).toBe(0);
    // 11 m at a hard 4.5 m/s² brake, a little more while the brake builds up.
    expect(sim.s - s0).toBeLessThan(CRUISE_SPEED ** 2 / (2 * 4.5) + 3);
  });

  it('brakes to a station and waits there for the doors (see station.test.ts)', () => {
    const sim = new TrainSim();
    run(sim, 8);
    const stop: StopPoint = { pieceId: 7, s: sim.s + 150, kind: 'station' };
    const events = run(sim, 60, stop, 7);
    expect(events.map((e) => e.type)).toEqual(['arrive', 'awaitOpen', 'remind', 'remind']);
    expect(sim.phase).toBe('awaitOpen');
    expect(sim.s).toBeCloseTo(stop.s + 7, 2);
    expect(sim.speed).toBe(0);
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

  it('extends the arrival for the chime and a longer recording', () => {
    const sim = new TrainSim();
    run(sim, 8);
    const stop: StopPoint = { pieceId: 9, s: sim.s + 40, kind: 'station' };
    let t = 0;
    let arriveAt = -1;
    let promptAt = -1;
    for (; t < 60; t += 1 / 60) {
      for (const e of sim.update(1 / 60, stop, 0)) {
        if (e.type === 'arrive') {
          arriveAt = t;
          sim.extendAnnouncement(6);
        }
        if (e.type === 'awaitOpen') promptAt = t;
      }
      if (promptAt > 0) break;
    }
    expect(promptAt - arriveAt).toBeGreaterThan(5.9);
    expect(promptAt - arriveAt).toBeLessThan(6.2);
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
