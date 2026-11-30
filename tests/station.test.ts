import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { StopPoint } from '../src/core/route';
import { Rng } from '../src/core/rng';
import { DWELL, REMIND_S, TrainSim, type SimEvent } from '../src/core/trainSim';
import { Crowd } from '../src/render/crowd';
import { TapRegistry, type Tappable } from '../src/render/tappables';

const DT = 1 / 60;

const run = (sim: TrainSim, seconds: number, stop: StopPoint | null = null, offset = 0) => {
  const events: SimEvent[] = [];
  for (let t = 0; t < seconds; t += DT) events.push(...sim.update(DT, stop, offset));
  return events;
};

/** A train cruising towards a station 120 m ahead, run until it stands at the platform. */
function atStation(): { sim: TrainSim; stop: StopPoint; events: SimEvent[] } {
  const sim = new TrainSim();
  run(sim, 8);
  const stop: StopPoint = { pieceId: 5, s: sim.s + 120, kind: 'station' };
  const events: SimEvent[] = [];
  for (let i = 0; i < 60 * 60 && sim.phase !== 'awaitOpen'; i++) events.push(...sim.update(DT, stop, 0));
  return { sim, stop, events };
}

const types = (events: SimEvent[]) => events.map((e) => e.type);

describe('station: the train waits for the child to open and close the doors', () => {
  it('arrives, waits for the open tap, boards, waits for the close tap, then departs', () => {
    const { sim, stop, events } = atStation();
    expect(types(events)).toEqual(['arrive', 'awaitOpen']);
    expect(sim.doorPrompt).toBe('open');
    const at = sim.s;

    // Open: the doors slide open, then the passengers get off and on.
    expect(types(sim.openDoors())).toEqual(['doorsOpen']);
    expect(sim.phase).toBe('doorsOpening');
    expect(sim.doorPrompt).toBeNull();
    expect(types(run(sim, DWELL.doorsOpening + 0.1, stop))).toEqual(['boarding']);
    expect(sim.phase).toBe('boarding');

    // Everyone is in: now the close button may show.
    expect(types(sim.boarded())).toEqual(['awaitClose']);
    expect(sim.doorPrompt).toBe('close');

    // Close: the doors shut, and only then the train sets off.
    expect(types(sim.closeDoors())).toEqual(['doorsClose']);
    expect(sim.doorPrompt).toBeNull();
    const closing = run(sim, DWELL.doorsClosing - 0.1, stop);
    expect(closing).toEqual([]);
    expect(sim.s).toBe(at);
    expect(types(run(sim, 0.3, stop))).toEqual(['depart']);
    expect(sim.phase).toBe('none');
    run(sim, 5, stop);
    expect(sim.speed).toBeGreaterThan(3);
    expect(sim.s).toBeGreaterThan(at + 5);
    // The same station is not served twice.
    expect(run(sim, 10, stop).some((e) => e.type === 'arrive')).toBe(false);
  });

  it('never moves without the taps, however long it waits, and only reminds now and then', () => {
    const { sim, stop } = atStation();
    const at = sim.s;
    const halfHour = 30 * 60;

    // No tap on the open button: the train stands, the doors stay shut.
    let events = run(sim, halfHour, stop);
    expect(sim.s).toBe(at);
    expect(sim.speed).toBe(0);
    expect(sim.phase).toBe('awaitOpen');
    expect(types(events).every((t) => t === 'remind')).toBe(true);
    // A gentle reminder about every 18 seconds, not more often.
    expect(events.length).toBe(Math.floor(halfHour / REMIND_S));
    expect(events[0]).toMatchObject({ type: 'remind', prompt: 'open', count: 1 });
    expect(REMIND_S).toBeGreaterThanOrEqual(15);
    expect(REMIND_S).toBeLessThanOrEqual(20);

    // Boarding never ends by itself either: it waits until everyone is in.
    sim.openDoors();
    events = run(sim, halfHour, stop);
    expect(types(events)).toEqual(['boarding']);
    expect(sim.phase).toBe('boarding');

    // No tap on the close button: still standing.
    sim.boarded();
    events = run(sim, halfHour, stop);
    expect(types(events).every((t) => t === 'remind')).toBe(true);
    expect(events[0]).toMatchObject({ prompt: 'close' });
    expect(sim.phase).toBe('awaitClose');
    expect(sim.s).toBe(at);
    expect(sim.speed).toBe(0);
  });

  it('shows the close button only once everyone is in, and ignores taps out of turn', () => {
    const { sim, stop } = atStation();
    // Closing before the doors were opened does nothing.
    expect(sim.closeDoors()).toEqual([]);
    expect(sim.boarded()).toEqual([]);
    sim.openDoors();
    // A second tap while the doors open does nothing either.
    expect(sim.openDoors()).toEqual([]);
    for (let t = 0; t < 120; t += 0.5) {
      run(sim, 0.5, stop);
      expect(sim.doorPrompt).not.toBe('close');
      expect(sim.closeDoors()).toEqual([]);
    }
    expect(sim.phase).toBe('boarding');
    sim.boarded();
    expect(sim.doorPrompt).toBe('close');
    // The reminder count starts again for the close button.
    expect(sim.reminders).toBe(0);
  });

  it('the stop button during a station breaks nothing', () => {
    const { sim, stop } = atStation();
    const at = sim.s;
    // Stop while waiting for the doors: it turns green and back by itself, the train waits on.
    expect(sim.toggleHold()).toBe(true);
    const events = run(sim, 5, stop);
    expect(types(events)).toContain('resume');
    expect(sim.held).toBe(false);
    expect(sim.phase).toBe('awaitOpen');
    expect(sim.s).toBe(at);

    // Doors still work while the train is held.
    sim.toggleHold();
    sim.openDoors();
    run(sim, DWELL.doorsOpening + 0.1, stop);
    sim.boarded();
    sim.closeDoors();
    sim.held = true;
    sim.holdLeft = 999;
    // Held with the doors closed: it waits until released.
    expect(types(run(sim, 10, stop))).toEqual([]);
    expect(sim.s).toBe(at);
    sim.held = false;
    expect(types(run(sim, 0.5, stop))).toEqual(['depart']);
  });

  it('a new day in the middle of a station starts clean', () => {
    const { sim } = atStation();
    sim.openDoors();
    sim.reset(40);
    expect(sim.phase).toBe('none');
    expect(sim.doorPrompt).toBeNull();
    expect(sim.stop).toBeNull();
    run(sim, 5);
    expect(sim.speed).toBeGreaterThan(3);
  });
});

describe('passengers at a station', () => {
  /** A platform along +x at z = 3, the train's doors at z = 1.75. */
  function platform(seed: number) {
    const rng = new Rng(seed);
    const group = new Group();
    const taps = new TapRegistry();
    const owned: Tappable[] = [];
    const waiting = [-6, -2, 1, 4, 7].map((x) => new Vector3(x, 1, 3.4));
    const crowd = new Crowd(group, taps, owned, rng, waiting, new Vector3(18, 1, 4), Math.PI / 2);
    const doors = [-7.5, -4.6, -0.6, 2.3, 6.3, 9.2].map((x) => new Vector3(x, 1, 1.75));
    const inside = doors.map(() => new Vector3(0, 0, -1.75));
    return { crowd, group, doors, inside };
  }

  it('reports everyone in only after the last passenger stepped into the train', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { crowd, doors, inside } = platform(seed);
      expect(crowd.settled).toBe(true);
      crowd.board(doors, inside);
      expect(crowd.settled).toBe(false);
      let t = 0;
      for (; t < 60 && !crowd.settled; t += DT) crowd.update(DT, t);
      // It takes a few seconds for everyone to walk in, and they all make it.
      expect(t, `seed ${seed}`).toBeGreaterThan(2);
      expect(t, `seed ${seed}`).toBeLessThan(20);
    }
  });

  it('with no doors to walk to nobody has to wait', () => {
    const { crowd } = platform(9);
    crowd.board([], []);
    expect(crowd.settled).toBe(true);
  });
});
