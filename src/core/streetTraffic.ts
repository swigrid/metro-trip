/*
 * Cars on the city's avenue. Every car makes a trip: in from far away along a
 * side street, onto the avenue, along it and off into another side street,
 * back out of sight. A car comes into being only where nobody can see it
 * (outside the camera's view or lost in the fog) and goes only from such a
 * place: one that reaches the end of its trip in plain view simply waits there
 * until the camera has turned away. Cars keep their lane, slow down in turns
 * and never drive into the car in front of them. Positions are world
 * coordinates; the game draws the cars (see render/cars.ts).
 */
import type { PiecePath } from './path';
import { Rng } from './rng';
import { CAR_COLOURS, CAR_LENGTH } from './roadTraffic';

/** Is a car at (x, z) out of sight now? */
export type Hidden = (x: number, z: number) => boolean;

export interface StreetSpec {
  /** Cruising speed (m/s) and the speed in a turn. */
  speed: readonly [number, number];
  turn: number;
  /** Seconds between two new cars. */
  every: readonly [number, number];
  /** At most this many cars at once. */
  max: number;
}

/** A trip: a path from out of sight to out of sight, and where it joins and leaves the avenue. */
export interface Trip {
  path: PiecePath;
  /** Distance along the path where the street in meets the avenue... */
  inEnd: number;
  /** ...and where the street out begins. */
  outStart: number;
}

export const AVENUE_TRAFFIC: StreetSpec = { speed: [7, 9.5], turn: 4, every: [2.5, 6], max: 4 };

export interface StreetCar {
  readonly id: number;
  readonly trip: number;
  /** Distance along its trip (metres, where the middle of the car is). */
  a: number;
  v: number;
  readonly cruise: number;
  readonly colour: number;
  x: number;
  z: number;
  /** Heading of the car (direction (cos, 0, sin)). */
  heading: number;
  /** It reached the end of its trip and waits there to go out of sight. */
  parked: boolean;
}

/** How close a car follows the one in front when both stand (metres between their middles). */
const STAND_GAP = CAR_LENGTH + 2;
const LOOK = 14;
const BRAKE = 5;
const ACCEL = 2.2;
/** Spots tried along a street for a new car (metres apart). */
const SPAWN_STEP = 6;
const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class StreetTraffic {
  readonly cars: StreetCar[] = [];
  /** Cars that came and went (tests and debugging), and where those that went this update were. */
  spawned = 0;
  despawned = 0;
  readonly gone: { id: number; x: number; z: number }[] = [];
  private nextId = 1;
  private due: number;
  private readonly rng: Rng;

  constructor(
    /** Every trip a car can make, as a path from out of sight to out of sight. */
    readonly trips: readonly Trip[],
    readonly spec: StreetSpec,
    seed: number,
    /** Cars on the avenue from the start, as if it had been busy before the train came. */
    initial = 2,
  ) {
    this.rng = new Rng(seed);
    this.due = this.rng.range(0.5, spec.every[1]);
    if (!trips.length) return;
    for (let i = 0; i < initial * 4 && this.cars.length < initial; i++) {
      const t = this.rng.int(0, trips.length - 1);
      const trip = trips[t]!;
      const path = trip.path;
      const a = this.rng.range(trip.inEnd - 30, trip.outStart + 30);
      const p = path.pointAt(a);
      if (this.cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < STAND_GAP * 2)) continue;
      this.add(t, a);
    }
  }

  private add(trip: number, a: number): StreetCar {
    const cruise = this.rng.range(...this.spec.speed);
    const car: StreetCar = {
      id: this.nextId++,
      trip,
      a,
      v: cruise,
      cruise,
      colour: this.rng.int(0, CAR_COLOURS - 1),
      x: 0,
      z: 0,
      heading: 0,
      parked: false,
    };
    this.place(car);
    this.cars.push(car);
    this.spawned++;
    return car;
  }

  private place(c: StreetCar): void {
    const path = this.trips[c.trip]!.path;
    const p = path.pointAt(c.a);
    c.x = p.x;
    c.z = p.z;
    c.heading = path.headingAt(c.a);
  }

  /**
   * A new car: on a trip whose start is out of sight, as far along it as it
   * can be while still unseen, so it drives into the picture rather than
   * appearing in it. Returns false when no trip has an unseen start with room.
   */
  private spawn(hidden: Hidden): boolean {
    const order = this.trips.map((_, i) => i).sort(() => this.rng.next() - 0.5);
    for (const t of order) {
      const { path, inEnd } = this.trips[t]!;
      let at = -1;
      let prev = -1;
      // The furthest unseen spot of the street in (never on the avenue itself), a step short of
      // where it comes into view, so it is still unseen after it has moved on a little.
      for (let a = CAR_LENGTH; a < inEnd - 10; a += SPAWN_STEP) {
        const p = path.pointAt(a);
        if (!hidden(p.x, p.z)) break;
        at = prev;
        prev = a;
      }
      if (at < 0) continue;
      const p = path.pointAt(at);
      if (this.cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < STAND_GAP * 1.5)) continue;
      this.add(t, at);
      return true;
    }
    return false;
  }

  update(dt: number, hidden: Hidden): void {
    this.gone.length = 0;
    if (!this.trips.length) return;
    this.due -= dt;
    if (this.due <= 0) {
      const ok = this.cars.length < this.spec.max && this.spawn(hidden);
      this.due = ok ? this.rng.range(...this.spec.every) : 0.7;
    }
    for (const c of this.cars) this.drive(c, dt);
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]!;
      // Off the avenue again: it goes as soon as nobody can see it (it waits at the street's end till then).
      const out = c.a > this.trips[c.trip]!.outStart + 10;
      if (out && hidden(c.x, c.z)) {
        this.gone.push({ id: c.id, x: c.x, z: c.z });
        this.cars.splice(i, 1);
        this.despawned++;
      }
    }
  }

  private drive(c: StreetCar, dt: number): void {
    const path = this.trips[c.trip]!.path;
    let target = c.cruise;
    // Slow down for a turn ahead.
    const turn = Math.abs(wrapAngle(path.headingAt(Math.min(path.length, c.a + 8)) - c.heading));
    if (turn > 0.25) target = Math.min(target, this.spec.turn);
    // The car in front, whichever trip it is on.
    const fx = Math.cos(c.heading);
    const fz = Math.sin(c.heading);
    for (const o of this.cars) {
      if (o === c) continue;
      const dx = o.x - c.x;
      const dz = o.z - c.z;
      const ahead = dx * fx + dz * fz;
      if (ahead <= 0 || ahead > LOOK) continue;
      if (Math.abs(-dx * fz + dz * fx) > 1.7) continue;
      target = Math.min(target, Math.sqrt(2 * BRAKE * Math.max(0, ahead - STAND_GAP)));
    }
    const end = path.length - CAR_LENGTH / 2;
    if (c.a >= end) {
      c.a = end;
      c.v = 0;
      c.parked = true;
      this.place(c);
      return;
    }
    target = Math.min(target, Math.sqrt(2 * BRAKE * Math.max(0, end - c.a)) + 0.5);
    c.v += Math.max(-BRAKE * dt, Math.min(ACCEL * dt, target - c.v));
    c.v = Math.max(0, c.v);
    c.a = Math.min(end, c.a + c.v * dt);
    this.place(c);
  }
}
