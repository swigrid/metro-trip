/*
 * Trains coming the other way on the second track. Now and then one comes
 * towards ours, rolls slowly through stations, greets ours once with its horn
 * and lights as they meet, answers the child's horn and leaves once it is
 * behind ours and out of sight. Only distances and time live here; the game
 * draws the trains and plays their horns.
 */
import { Vector3 } from 'three';
import { PLATFORM_HALF, SECOND_SIDE } from './doubleTrack';
import { approach, type Vec3 } from './math';
import type { Piece } from './path';
import { Rng } from './rng';
import type { Route } from './route';

/** Seconds between two trains coming the other way. */
export const ONCOMING_GAP_S = { min: 30, max: 90 } as const;
/** Cruising speed of a train coming the other way (m/s); each picks its own. */
export const ONCOMING_CRUISE = { min: 8, max: 10.5 } as const;
/** Through a station they roll slowly (m/s), and they never stop there. */
export const STATION_PASS_SPEED = 4;
/** The slow stretch reaches this far beyond each end of the platform (metres). */
const STATION_SLOW_MARGIN = 8;
const ACCEL = 1;
const DECEL = 0.9;
/** A train appears at least this far ahead of ours, along the line (metres)... */
export const SPAWN_AHEAD_M = 140;
/** ...and out of sight; when it cannot yet, it tries again this soon (seconds). */
export const RETRY_S = 0.5;
/** It greets ours once: horn and lights, when the fronts are this close and still approaching (metres). */
export const GREET_M = 45;
/** It answers the child's horn when its front is this close to ours (metres)... */
export const ANSWER_M = 150;
/** ...right after the child's horn has ended (seconds)... */
export const ANSWER_AFTER_S = 0.3;
/** ...but never sounds its horn again this soon after the last time (seconds). */
export const HORN_COOLDOWN_S = 3;
/** When the next train is due while one is still about, it comes along only now and then. */
export const SECOND_TRAIN_CHANCE = 0.25;
export const MAX_TRAINS = 2;
/** Two trains on the second track keep at least this gap (metres). */
export const FOLLOW_GAP_M = 40;
/** A train that has passed ours leaves once it is this far behind our last car and out of sight (metres). */
export const GONE_BEHIND_M = 40;

/**
 * The second track along a run of pieces that follow one another on the
 * route (each piece starts where the one before it ends). Distances along it
 * (`u`) are measured on the second track itself, from the start of the first piece.
 */
export class OncomingLine {
  readonly pieces: readonly Piece[];
  readonly length: number;
  private readonly starts: number[] = [];

  constructor(pieces: readonly Piece[]) {
    this.pieces = pieces;
    let u = 0;
    for (const p of pieces) {
      this.starts.push(u);
      u += p.path2.length;
    }
    this.length = u;
  }

  /** The piece under `u` and the distance along its second track (clamped to the line). */
  locate(u: number): { piece: Piece; local: number } {
    const v = Math.max(0, Math.min(this.length, u));
    let i = this.pieces.length - 1;
    while (i > 0 && this.starts[i]! > v) i--;
    const piece = this.pieces[i]!;
    return { piece, local: Math.min(piece.path2.length, v - this.starts[i]!) };
  }

  pointAt(u: number, out = new Vector3()): Vector3 {
    const { piece, local } = this.locate(u);
    return piece.path2.pointAt(local, out);
  }

  /** Route distance (along our track) beside `u`. */
  routeS(u: number): number {
    const { piece, local } = this.locate(u);
    return piece.s0 + piece.path2.baseS(local);
  }

  has(piece: Piece): boolean {
    return this.pieces.includes(piece);
  }
}

/** Do two pieces follow one another on the route? */
const follows = (a: Piece, b: Piece): boolean => Math.abs(a.s0 + a.path.length - b.s0) < 0.01;

/**
 * Where trains may come from now: the track the train has left behind, the
 * route's committed pieces and, past the upcoming junction, the branch on
 * the second track's side. A train coming along that branch never crosses
 * our track at the junction, whichever way the child sends ours (the other
 * branch's second track crosses it there). Null when no train may come
 * (heading home to the depot).
 */
export function oncomingLine(route: Route, behind: readonly Piece[], homeward: boolean): OncomingLine | null {
  if (homeward || !route.candidates?.turn) return null;
  const c = route.candidates;
  const outer = Math.sign(c.turn!.spec.bias) === SECOND_SIDE ? c.turn! : c.straight;
  const run = [...route.chain, outer];
  // Prepend the pieces left behind that still join on.
  const back = [...behind].sort((a, b) => b.s0 - a.s0);
  for (const p of back) if (follows(p, run[0]!)) run.unshift(p);
  for (let i = 1; i < run.length; i++) if (!follows(run[i - 1]!, run[i]!)) return null;
  return new OncomingLine(run);
}

export interface Oncoming {
  readonly id: number;
  /** The train set it is drawn as (any of them, metro or steam). */
  readonly setId: string;
  readonly length: number;
  readonly line: OncomingLine;
  /** Where its front is along its line; it runs towards 0. */
  u: number;
  speed: number;
  readonly cruise: number;
  /** It has greeted ours (or had sounded its horn for ours before they met). */
  greeted: boolean;
  /** Traffic time of its last horn (greeting, answer or tap). */
  lastHorn: number;
  /** When it will answer the child's horn (traffic time), if it will. */
  answerAt: number | null;
  /** Distance between its front and ours (metres). */
  dist: number;
}

export type TrafficEvent =
  | { type: 'spawn'; train: Oncoming }
  /** The trains meet: it sounds its horn and flashes its lights. */
  | { type: 'greet'; train: Oncoming }
  /** It answers the child's horn: its own horn and lights. */
  | { type: 'answer'; train: Oncoming }
  /** It has gone: behind ours and out of sight (or its track has). */
  | { type: 'gone'; train: Oncoming };

/** What the traffic needs to know about our train and the camera each frame. */
export interface TrafficView {
  /** Route distance of our train's front, its world position and the train's length. */
  ourS: number;
  ourFront: Vec3;
  ourLength: number;
  /** Where a train could come from now (see `oncomingLine`), or null when none may. */
  line(): OncomingLine | null;
  /** Can the camera see any part of this train (or the spot where it would appear)? */
  inSight(t: Oncoming): boolean;
  /** Is this piece's track still in the scene? */
  hasTrack(p: Piece): boolean;
}

/** Picks which train comes next and when, from its own seed so a ride can be repeated in tests. */
export class OncomingPlanner {
  private readonly rng: Rng;
  private last: string | null = null;

  constructor(
    seed: number,
    readonly sets: readonly string[],
  ) {
    this.rng = new Rng(seed);
  }

  /** Seconds until the next train. */
  gap(): number {
    return this.rng.range(ONCOMING_GAP_S.min, ONCOMING_GAP_S.max);
  }

  /**
   * Any train set, metro or steam, but not the same one twice in a row and
   * not `avoid` (the child's own train: the other trains are other trains).
   */
  pick(avoid: string | null = null, only: readonly string[] | null = null): string {
    const sets = only ? this.sets.filter((s) => only.includes(s)) : this.sets;
    const pool = sets.length ? sets : this.sets;
    const others = pool.filter((s) => s !== this.last && s !== avoid);
    const id = this.rng.pick(others.length ? others : pool);
    this.last = id;
    return id;
  }

  cruise(): number {
    return this.rng.range(ONCOMING_CRUISE.min, ONCOMING_CRUISE.max);
  }

  /** May a second train come while one is still about? */
  second(): boolean {
    return this.rng.chance(SECOND_TRAIN_CHANCE);
  }
}

const tA = new Vector3();

/** Route distance of a train's front and of its tail. */
export const frontS = (t: Oncoming): number => t.line.routeS(t.u);
export const tailS = (t: Oncoming): number => t.line.routeS(t.u + t.length);

/** The trains on the second track. Driven by `update` from the game loop. */
export class OncomingTraffic {
  readonly trains: Oncoming[] = [];
  /** Seconds since the start. */
  time = 0;
  /** Seconds until the next train is due. */
  due: number;
  greetings = 0;
  answers = 0;
  private nextId = 1;
  /** The set of the train that is due, kept while it waits for a free spot. */
  private pending: string | null = null;
  /** Whether the due train may join one that is still about (asked once per train). */
  private allowSecond: boolean | null = null;
  /** The child's own train set: a train coming the other way is always another one. */
  avoid: string | null = null;
  /** Only these sets come the other way now (steam trains in a world without an overhead line). */
  only: readonly string[] | null = null;

  constructor(
    readonly planner: OncomingPlanner,
    /** Length of a train set (metres). */
    private readonly lengthOf: (setId: string) => number,
    /** Seconds until the first train (by default half a usual gap). */
    firstIn = planner.gap() / 2,
  ) {
    this.due = firstIn;
  }

  /** The train set that comes next (picked now, so its model can be built ahead of time). */
  get upcoming(): string {
    // The child may have picked that very train in the meantime.
    if (this.pending === this.avoid || (this.pending && this.only && !this.only.includes(this.pending)))
      this.pending = null;
    return (this.pending ??= this.planner.pick(this.avoid, this.only));
  }

  update(dt: number, view: TrafficView): TrafficEvent[] {
    const events: TrafficEvent[] = [];
    this.time += dt;
    this.due -= dt;
    if (this.due <= 0) this.spawn(view, events);
    this.move(dt);
    const front = tA.set(view.ourFront.x, view.ourFront.y, view.ourFront.z);
    for (const t of [...this.trains]) {
      const d = t.line.pointAt(t.u).distanceTo(front);
      t.dist = d;
      if (!t.greeted && d < GREET_M && frontS(t) >= view.ourS) {
        t.greeted = true;
        // A horn it sounded on the way (an answer or a tap) was its greeting already.
        if (t.lastHorn === -Infinity && t.answerAt === null) {
          t.lastHorn = this.time;
          t.answerAt = null;
          this.greetings++;
          events.push({ type: 'greet', train: t });
        }
      }
      if (t.answerAt !== null && this.time >= t.answerAt) {
        t.answerAt = null;
        t.lastHorn = this.time;
        this.answers++;
        events.push({ type: 'answer', train: t });
      }
      if (this.isGone(t, view)) {
        this.trains.splice(this.trains.indexOf(t), 1);
        events.push({ type: 'gone', train: t });
      }
    }
    return events;
  }

  /**
   * The child sounded our horn, which lasts `hornS` seconds. The nearest train
   * close by answers right after it (unless it sounded its own just now).
   */
  honked(ourFront: Vec3, hornS: number): Oncoming | null {
    let best: Oncoming | null = null;
    let bestD = ANSWER_M;
    const front = tA.set(ourFront.x, ourFront.y, ourFront.z);
    for (const t of this.trains) {
      if (t.answerAt !== null || this.time - t.lastHorn < HORN_COOLDOWN_S) continue;
      const d = t.line.pointAt(t.u).distanceTo(front);
      if (d < bestD) {
        best = t;
        bestD = d;
      }
    }
    if (best) best.answerAt = this.time + hornS + ANSWER_AFTER_S;
    return best;
  }

  /** The child tapped this train: it sounds its horn now (the game plays it). */
  tapped(t: Oncoming): void {
    t.lastHorn = this.time;
    t.answerAt = null;
  }

  /** Forget a train right away (its track went, a new day). */
  remove(t: Oncoming): void {
    const i = this.trains.indexOf(t);
    if (i >= 0) this.trains.splice(i, 1);
  }

  private spawn(view: TrafficView, events: TrafficEvent[]): void {
    this.due = RETRY_S;
    if (this.trains.length >= MAX_TRAINS) return;
    if (this.trains.length > 0) {
      this.allowSecond ??= this.planner.second();
      if (!this.allowSecond) return;
    }
    const line = view.line();
    if (!line) return;
    const setId = this.upcoming;
    const length = this.lengthOf(setId);
    // At the far end of the line, its last car just on it.
    const u = line.length - length - 1;
    if (u <= 0 || line.routeS(u) - view.ourS < SPAWN_AHEAD_M) return;
    const t: Oncoming = {
      id: this.nextId,
      setId,
      length,
      line,
      u,
      speed: 0,
      cruise: 0,
      greeted: false,
      lastHorn: -Infinity,
      answerAt: null,
      dist: Infinity,
    };
    // Well behind any train that is already on its way.
    for (const o of this.trains) if (frontS(t) < tailS(o) + FOLLOW_GAP_M * 2) return;
    if (view.inSight(t)) return;
    const cruise = this.planner.cruise();
    const train: Oncoming = { ...t, cruise, speed: cruise };
    this.nextId++;
    this.trains.push(train);
    events.push({ type: 'spawn', train });
    this.pending = null;
    this.allowSecond = null;
    this.due = this.planner.gap();
  }

  /** Slowest speed a train may have now: slow through stations, braking gently before them. */
  private limit(t: Oncoming): number {
    let v = t.cruise;
    const f = frontS(t);
    const r = tailS(t);
    for (const p of t.line.pieces) {
      if (p.stationS === undefined) continue;
      const c = p.s0 + p.stationS;
      const lo = c - PLATFORM_HALF - STATION_SLOW_MARGIN;
      const hi = c + PLATFORM_HALF + STATION_SLOW_MARGIN;
      // It runs towards smaller route distances: it reaches a station's far end (`hi`) first.
      if (r >= lo && f <= hi) v = Math.min(v, STATION_PASS_SPEED);
      else if (f > hi)
        v = Math.min(v, Math.sqrt(STATION_PASS_SPEED * STATION_PASS_SPEED + 2 * DECEL * (f - hi)));
    }
    return v;
  }

  private move(dt: number): void {
    // Leaders first: the one nearest the start of the line is ahead.
    const order = [...this.trains].sort((a, b) => frontS(a) - frontS(b));
    for (let i = 0; i < order.length; i++) {
      const t = order[i]!;
      let target = this.limit(t);
      const lead = order[i - 1];
      if (lead) {
        const gap = frontS(t) - tailS(lead);
        target = Math.min(target, Math.max(0, lead.speed + (gap - FOLLOW_GAP_M) * 0.5));
      }
      t.speed = approach(t.speed, target, (target > t.speed ? ACCEL : DECEL * 2) * dt);
      t.u = Math.max(0, t.u - t.speed * dt);
    }
  }

  private isGone(t: Oncoming, view: TrafficView): boolean {
    // The end of its line, or the track under it has gone from the scene.
    if (t.u <= 0) return true;
    if (!view.hasTrack(t.line.locate(t.u).piece)) return true;
    const behind = frontS(t) < view.ourS - view.ourLength - GONE_BEHIND_M;
    return behind && !view.inSight(t);
  }
}

/** Built train models waiting to be used again, by train set (the oldest goes when it is full). */
export class ModelPool<T> {
  private readonly free: { key: string; model: T }[] = [];

  constructor(
    private readonly max: number,
    private readonly drop: (model: T) => void,
  ) {}

  get size(): number {
    return this.free.length;
  }

  has(key: string): boolean {
    return this.free.some((f) => f.key === key);
  }

  /** A model of this set built earlier, or null. */
  take(key: string): T | null {
    const i = this.free.findIndex((f) => f.key === key);
    return i < 0 ? null : this.free.splice(i, 1)[0]!.model;
  }

  give(key: string, model: T): void {
    this.free.push({ key, model });
    while (this.free.length > this.max) this.drop(this.free.shift()!.model);
  }

  clear(): void {
    for (const f of this.free.splice(0)) this.drop(f.model);
  }
}
