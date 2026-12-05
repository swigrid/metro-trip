import { describe, expect, it } from 'vitest';
import { signalIndex } from '../src/core/path';
import { Route } from '../src/core/route';
import {
  CRUISE_SPEED,
  GATE_HINT_EVERY_S,
  GATE_HINT_S,
  TrainSim,
  type Gate,
  type SimEvent,
} from '../src/core/trainSim';
import type { WorldId } from '../src/core/types';

const DT = 1 / 60;

/** Run the train for `seconds` with this gate ahead, collecting its events and its speeds. */
function run(sim: TrainSim, seconds: number, gate: Gate | null) {
  const events: SimEvent[] = [];
  const speeds: number[] = [];
  for (let t = 0; t < seconds; t += DT) {
    events.push(...sim.update(DT, null, 0, gate));
    speeds.push(sim.speed);
  }
  return { events, speeds };
}

describe('the driver mode: the train waits for the child at gates', () => {
  it('in the trip mode (no gates) the train just rides on', () => {
    const sim = new TrainSim(0);
    const { events } = run(sim, 30, null);
    expect(events).toEqual([]);
    expect(sim.speed).toBeCloseTo(CRUISE_SPEED, 5);
    expect(sim.s).toBeGreaterThan(250);
  });

  it('a start: the train stands as long as it takes, with a gentle hint now and then', () => {
    const sim = new TrainSim(40);
    const gate: Gate = { id: 'start-1', kind: 'start', s: 40 };
    const { events } = run(sim, 120, gate);
    expect(events[0]).toEqual({ type: 'awaitGate', gate });
    expect(sim.s).toBe(40);
    expect(sim.speed).toBe(0);
    const hints = events.filter((e) => e.type === 'gateHint');
    // The first hint after 5 to 8 seconds, then now and then (never a rush of them).
    expect(GATE_HINT_S).toBeGreaterThanOrEqual(5);
    expect(GATE_HINT_S).toBeLessThanOrEqual(8);
    expect(hints.length).toBe(1 + Math.floor((120 - GATE_HINT_S) / GATE_HINT_EVERY_S));
    // Go: the train rides on and never stops at the same gate again.
    expect(sim.releaseGate()).toEqual([{ type: 'gateGo', gate }]);
    const after = run(sim, 20, gate);
    expect(after.events).toEqual([]);
    expect(sim.s).toBeGreaterThan(100);
  });

  it('a red signal: the train brakes smoothly and stops just before it', () => {
    const sim = new TrainSim(0);
    run(sim, 10, null);
    const at = sim.s + 120;
    const gate: Gate = { id: 'sig-7', kind: 'signal', s: at };
    const { events, speeds } = run(sim, 40, gate);
    const types = events.map((e) => e.type);
    expect(types[0]).toBe('awaitGate');
    expect(types.length).toBeGreaterThan(1);
    expect(new Set(types.slice(1))).toEqual(new Set(['gateHint']));
    expect(sim.s).toBeLessThanOrEqual(at + 1e-6);
    expect(sim.s).toBeGreaterThan(at - 0.4);
    // No jolt: the speed falls by at most a little every frame, until the last creep is over,
    // as at a station's platform.
    for (let i = 1; i < speeds.length; i++) {
      const drop = speeds[i - 1]! - speeds[i]!;
      expect(drop).toBeLessThan(speeds[i] === 0 ? 1 : 0.1);
    }
    sim.releaseGate();
    run(sim, 10, gate);
    expect(sim.s).toBeGreaterThan(at + 30);
  });

  it('a junction: the train waits before it until the child picks, also when held or long', () => {
    const sim = new TrainSim(0);
    run(sim, 8, null);
    const gate: Gate = { id: 'jn-3', kind: 'junction', s: sim.s + 60 };
    run(sim, 300, gate);
    expect(sim.gate).toEqual(gate);
    expect(sim.s).toBeCloseTo(gate.s, 0);
    // The stop button changes nothing about the wait.
    sim.toggleHold();
    run(sim, 10, gate);
    expect(sim.gate).toEqual(gate);
    sim.toggleHold();
    sim.releaseGate();
    run(sim, 10, gate);
    expect(sim.gate).toBeNull();
    expect(sim.s).toBeGreaterThan(gate.s + 20);
  });

  it('a gate the train is already past is no gate', () => {
    const sim = new TrainSim(100);
    const { events } = run(sim, 5, { id: 'sig-1', kind: 'signal', s: 90 });
    expect(events).toEqual([]);
    expect(sim.s).toBeGreaterThan(100);
  });

  it('a station before the gate comes first; the gate after it', () => {
    const sim = new TrainSim(0);
    const events: SimEvent[] = [];
    const stop = { pieceId: 1, s: 80, kind: 'station' as const };
    const gate: Gate = { id: 'jn-1', kind: 'junction', s: 150 };
    for (let t = 0; t < 30; t += DT) events.push(...sim.update(DT, stop, 0, gate));
    expect(events[0]!.type).toBe('arrive');
    expect(sim.s).toBeCloseTo(80, 1);
    expect(events.some((e) => e.type === 'awaitGate')).toBe(false);
  });
});

describe('light signals on the track', () => {
  it('stand on some plain and hilly pieces only, never two pieces in a row', () => {
    const worlds: WorldId[] = ['meadow', 'mountains', 'sea', 'city'];
    const route = new Route({
      seed: 4242,
      startWorld: 'meadow',
      worlds,
      isVisited: () => true,
      stations: true,
    });
    const at: number[] = [];
    let pieces = 0;
    for (let i = 0; i < 300; i++) {
      const p = route.last;
      if (p.signalS !== undefined) {
        expect(['plain', 'hills']).toContain(p.spec.kind);
        at.push(p.s0 + p.signalS);
      }
      pieces++;
      route.commit();
    }
    expect(at.length).toBeGreaterThan(pieces * 0.12);
    // At 10 m/s, more than 300 m apart is more than 30 s of riding between red signals.
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThan(300);
  });

  it('are planned from the piece alone', () => {
    const spec = { kind: 'plain', seed: 10 } as Parameters<typeof signalIndex>[0];
    expect(signalIndex(spec)).toBe(4.5);
    expect(signalIndex({ ...spec, seed: 12 })).toBeUndefined();
    expect(signalIndex({ ...spec, kind: 'station' })).toBeUndefined();
    expect(signalIndex({ ...spec, kind: 'tunnel' })).toBeUndefined();
  });
});
