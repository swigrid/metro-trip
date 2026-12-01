/*
 * Cars on the road over a level crossing. They come from both ends now and
 * then, keep to their lane, slow down over the tracks and wait at the stop
 * line while the crossing warns: a car that has not reached the line when
 * the lights come on never drives onto the tracks, and one already on them
 * drives off. A few cars queue up on each side, never more. A car comes
 * onto the road only where nobody sees it (outside the camera's view or lost
 * in the fog), as near the crossing as that is, so it drives into the
 * picture; it leaves the road the same way, once it is out of sight again.
 * One that gets to the road's end in plain view (a house at a dead end)
 * parks there until then. Positions are distances along the road (`a`, from
 * its start); the game draws the cars.
 */
import { approach } from './math';
import { Rng } from './rng';
import type { RoadSpec } from './crossing';

/** Length of a car, and the gap it keeps to the one ahead when it stops (metres). */
export const CAR_LENGTH = 3.4;
export const CAR_GAP = 1.6;
const ACCEL = 2.2;
/** Ordinary braking, and the firm braking for the stop line (m/s²). */
const BRAKE = 3.5;
const STOP_BRAKE = 6;
/** Over the tracks cars go carefully (m/s), slowing down this far before them (metres). */
export const OVER_TRACKS_SPEED = 4.5;
const SLOW_BEFORE = 14;
/** A new car keeps this far from the cars already in its lane (metres). */
const SPAWN_ROOM = CAR_LENGTH + 5;
/** A new car comes no nearer the stop line than this (metres), and is looked for at this step. */
const SPAWN_MIN = 25;
const SPAWN_STEP = 5;
/** A car that has crossed goes once it is out of sight and this far past the tracks (metres). */
const GONE_PAST = 8;
const RETRY_S = 0.7;
/** Distinct car colours (indices into the game's palette). */
export const CAR_COLOURS = 6;
/**
 * A car is called for our train this many seconds before the crossing warns
 * (while the camera is still behind the train), placed so it reaches the stop
 * line just after the lights come on, but never closer to it than `CALL_MIN_M`.
 */
export const CALL_S = 3;
const CALL_AFTER_S = 1.5;
const CALL_MIN_M = 15;
/** A car this many seconds (or less) after the lights come on still waits for the train. */
const CALL_LATE_S = 4;

export interface RoadCar {
  readonly id: number;
  /** 1: drives towards the road's far end (larger `a`), -1: towards its start. */
  readonly dir: 1 | -1;
  /** Where the middle of the car is along the road (metres from its start). */
  a: number;
  v: number;
  readonly cruise: number;
  readonly colour: number;
  /** It passed its stop line while the road was open (it drives on over the tracks). */
  entered: boolean;
  /** It stands at the stop line or in the queue behind it. */
  waiting: boolean;
  /** Its size: always whole (a car never grows in or shrinks away in sight). */
  size: number;
  /** It reached the road's end and stands there till nobody sees it. */
  leaving: boolean;
}

/** Is a car at road distance `a` out of sight now? Without a camera, nothing is seen. */
export type HiddenAt = (a: number) => boolean;

export interface RoadLayout {
  /** Length of the road (metres). */
  length: number;
  /** The danger zone over both tracks, as distances along the road. */
  zone: readonly [number, number];
  /** Cars stop with their front this far before the zone. */
  stopOut: number;
  spec: RoadSpec;
}

const front = (c: RoadCar): number => c.a + (c.dir * CAR_LENGTH) / 2;
const rear = (c: RoadCar): number => c.a - (c.dir * CAR_LENGTH) / 2;

export class RoadTraffic {
  readonly cars: RoadCar[] = [];
  /** Cars that drove over the tracks (tests and debugging), and where those that went this update were. */
  crossed = 0;
  readonly gone: { id: number; a: number }[] = [];
  private nextId = 1;
  private readonly rng: Rng;
  /** Seconds until the next car from each end (by direction). */
  private readonly due = new Map<1 | -1, number>();
  /** A car was already called for the train that is coming (see `update`). */
  private called = false;

  constructor(
    readonly layout: RoadLayout,
    seed: number,
    /** Cars on the road from the start (as if it had been busy before the train came). */
    initial = 2,
  ) {
    this.rng = new Rng(seed);
    for (const dir of [1, -1] as const) this.due.set(dir, this.rng.range(0.5, layout.spec.every[1]));
    for (let i = 0; i < initial; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      // Somewhere on its way to the crossing, well before the stop line.
      const room = dir > 0 ? this.stopLine(1) : layout.length - this.stopLine(-1);
      const before = this.rng.range(12, Math.max(14, room - 20));
      const a = dir > 0 ? this.stopLine(1) - before : this.stopLine(-1) + before;
      if (a > CAR_LENGTH && a < layout.length - CAR_LENGTH) this.add(dir, a, 1);
    }
  }

  /** Where a car going `dir` stops with its front. */
  stopLine(dir: 1 | -1): number {
    const [z0, z1] = this.layout.zone;
    return dir > 0 ? z0 - this.layout.stopOut : z1 + this.layout.stopOut;
  }

  /** Cars standing at the stop line or queueing behind it, from both ends. */
  get waiting(): number {
    return this.cars.filter((c) => c.waiting).length;
  }

  /** Cars with any part on the tracks' danger zone. */
  onTracks(): RoadCar[] {
    const [z0, z1] = this.layout.zone;
    return this.cars.filter((c) => Math.max(front(c), rear(c)) > z0 && Math.min(front(c), rear(c)) < z1);
  }

  /**
   * Advance by `dt` seconds. `open`: the crossing lets cars onto the tracks.
   * `warnIn`: seconds until our train will set the crossing off, if it is on
   * its way. Then a car is called on the side of `callDir`, so that one
   * waits in the picture when the camera turns to the crossing.
   */
  update(
    dt: number,
    open: boolean,
    warnIn: number | null = null,
    callDir: 1 | -1 = -1,
    hidden: HiddenAt = () => true,
  ): void {
    this.gone.length = 0;
    if (open && warnIn === null) this.called = false;
    if (warnIn !== null && !this.called && open) this.call(callDir, warnIn, hidden);
    for (const dir of [1, -1] as const) {
      const left = (this.due.get(dir) ?? 0) - dt;
      this.due.set(dir, left);
      if (left <= 0)
        this.due.set(dir, this.spawn(dir, hidden) ? this.rng.range(...this.layout.spec.every) : RETRY_S);
      this.drive(dir, dt, open);
    }
    const [z0, z1] = this.layout.zone;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]!;
      const past = c.dir > 0 ? rear(c) - z1 : z0 - rear(c);
      if ((c.leaving || (c.entered && past > GONE_PAST)) && hidden(c.a)) {
        this.gone.push({ id: c.id, a: c.a });
        this.cars.splice(i, 1);
      }
    }
  }

  /** Where a new car going `dir` may come in unseen: as near the crossing as that is, or null. */
  private entry(dir: 1 | -1, hidden: HiddenAt, from = 0): number | null {
    const end = dir > 0 ? CAR_LENGTH / 2 : this.layout.length - CAR_LENGTH / 2;
    const stop = this.stopLine(dir);
    let at: number | null = null;
    let prev: number | null = null;
    // A step short of where the road comes into view: still unseen after it has moved on a little.
    for (let a = end; (stop - a) * dir >= SPAWN_MIN + from; a += dir * SPAWN_STEP) {
      if (!hidden(a)) return at;
      at = prev;
      prev = a;
    }
    return prev;
  }

  /**
   * Make sure a car going `dir` will be at the stop line when the crossing
   * warns in `warnIn` seconds: unless one already will, a new one comes onto
   * the road far enough back to drive up to the line just after the lights
   * come on (and behind any car still on its way there). It comes only where
   * nobody sees it: as soon as that spot is out of sight while the train is on
   * its way, or else, `CALL_S` before the warning, at the nearest unseen spot
   * further back.
   */
  private call(dir: 1 | -1, warnIn: number, hidden: HiddenAt): void {
    const stop = this.stopLine(dir);
    const before = this.cars.filter((c) => c.dir === dir && !c.entered && !c.leaving);
    // A car that reaches the stop line after the lights come on, but well before the train, waits anyway.
    const toStop = (c: RoadCar) => (stop - front(c)) * dir;
    const will = before.some(
      (c) => toStop(c) > c.cruise * warnIn + 2 && toStop(c) < c.cruise * (warnIn + CALL_LATE_S),
    );
    const last = warnIn <= CALL_S;
    if (will || before.length >= this.layout.spec.queue) {
      // Decided only shortly before the warning (a car on its way may still turn up).
      if (last) this.called = true;
      return;
    }
    const cruise = this.rng.range(...this.layout.spec.speed);
    const room = dir > 0 ? stop - CAR_LENGTH / 2 : this.layout.length - CAR_LENGTH / 2 - stop;
    const back = Math.max(CALL_MIN_M, cruise * (warnIn + CALL_AFTER_S));
    if (back > room && !last) return;
    let a: number | null = stop - dir * (Math.min(back, room) + CAR_LENGTH / 2);
    if (!hidden(a)) {
      if (!last) return;
      a = this.entry(dir, hidden, Math.min(back, room));
    }
    this.called = true;
    if (a === null) return;
    const at = a;
    if (this.cars.some((c) => c.dir === dir && Math.abs(c.a - at) < CAR_LENGTH + CAR_GAP + 2)) return;
    this.add(dir, at, 1, cruise);
  }

  /** Add a car going `dir` where nobody sees it, if there is room and the queue is not full. */
  private spawn(dir: 1 | -1, hidden: HiddenAt): boolean {
    const same = this.cars.filter((c) => c.dir === dir);
    if (same.filter((c) => !c.entered).length >= this.layout.spec.queue) return false;
    const at = this.entry(dir, hidden);
    if (at === null) return false;
    // Behind every car still on its way to the crossing, with room to spare.
    if (same.some((c) => !c.entered && (c.a - at) * dir < SPAWN_ROOM)) return false;
    this.add(dir, at, 1);
    return true;
  }

  private add(
    dir: 1 | -1,
    a: number,
    size: number,
    cruise = this.rng.range(...this.layout.spec.speed),
  ): void {
    this.cars.push({
      id: this.nextId++,
      dir,
      a,
      v: cruise,
      cruise,
      colour: this.rng.int(0, CAR_COLOURS - 1),
      entered: false,
      waiting: false,
      size,
      leaving: false,
    });
  }

  /** Move the cars going `dir`, the one furthest along first. */
  private drive(dir: 1 | -1, dt: number, open: boolean): void {
    const lane = this.cars.filter((c) => c.dir === dir).sort((p, q) => (q.a - p.a) * dir);
    const [z0, z1] = this.layout.zone;
    const zoneIn = dir > 0 ? z0 : z1;
    const zoneOut = dir > 0 ? z1 : z0;
    const stop = this.stopLine(dir);
    for (let i = 0; i < lane.length; i++) {
      const c = lane[i]!;
      const lead = lane[i - 1];
      let target = c.cruise;
      // Carefully over the tracks.
      const toZone = (zoneIn - front(c)) * dir;
      const pastZone = (rear(c) - zoneOut) * dir;
      if (toZone < SLOW_BEFORE && pastZone < 0) target = Math.min(target, OVER_TRACKS_SPEED);
      // The stop line: only on with an open road, and never behind a car that has stopped
      // just beyond the tracks (there would be no room to drive off them).
      const toStop = (stop - front(c)) * dir;
      const room = !lead || lead.v > 1.5 || (rear(lead) - zoneOut) * dir >= CAR_LENGTH + CAR_GAP;
      const held = !c.entered && toStop > -1e-6 && !(open && room);
      if (held) target = Math.min(target, Math.sqrt(2 * STOP_BRAKE * Math.max(0, toStop)));
      // The car ahead.
      if (lead) {
        const gap = (rear(lead) - front(c)) * dir;
        target = Math.min(target, Math.sqrt(2 * BRAKE * Math.max(0, gap - CAR_GAP)) + lead.v * 0.5);
        if (gap <= CAR_GAP + 0.05) target = Math.min(target, lead.v);
      }
      c.v = approach(c.v, target, (target > c.v ? ACCEL : STOP_BRAKE) * dt);
      c.a += dir * c.v * dt;
      // Never past the stop line while held, never into the car ahead.
      if (held && (front(c) - stop) * dir > 0) {
        c.a = stop - (dir * CAR_LENGTH) / 2;
        c.v = 0;
      }
      if (lead && (front(c) - (rear(lead) - dir * CAR_GAP)) * dir > 0) {
        c.a = rear(lead) - dir * CAR_GAP - (dir * CAR_LENGTH) / 2;
        c.v = Math.min(c.v, lead.v);
      }
      if (!c.entered && (front(c) - stop) * dir > 0) {
        c.entered = true;
        this.crossed++;
      }
      c.waiting = !c.entered && c.v < 0.3 && (held || (!!lead && lead.waiting));
      // At the far end of the road it stops and waits to be out of sight.
      const end = dir > 0 ? this.layout.length - CAR_LENGTH / 2 : CAR_LENGTH / 2;
      if ((c.a - end) * dir >= 0) {
        c.a = end;
        c.v = 0;
        c.leaving = true;
      }
    }
  }
}
