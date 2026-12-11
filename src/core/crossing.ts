/*
 * Level crossings: a road crosses the double track. Every train that comes,
 * ours or one coming the other way, sets the crossing off: red lights flash in
 * turn and a bell rings, then the barriers come down, and once the last train
 * has passed they rise again and the road opens. Cars wait at the stop line
 * meanwhile (see roadTraffic.ts). Only distances and time live here; the game
 * draws the crossing and plays its bell.
 */
import { SECOND_LAT } from './doubleTrack';
import type { Rng } from './rng';
import type { WorldId } from './types';

/** How big the road is: a city street, a country road, a narrow lane or a field track. */
export type RoadKind = 'avenue' | 'road' | 'lane' | 'track';
/**
 * full: barriers across the whole road, lights and a bell; half: barriers
 * across the lane coming in, lights and a bell; lights: lights and a bell
 * only; cross: no signals at all, only the warning cross (a field track).
 */
export type CrossingKind = 'full' | 'half' | 'lights' | 'cross';

export interface RoadSpec {
  /** Half the width of the road and how far each lane is from its middle (metres). */
  halfWidth: number;
  lane: number;
  /** Cruising speed of its cars (m/s). */
  speed: readonly [number, number];
  /** Seconds between two cars coming from the same side. */
  every: readonly [number, number];
  /** At most this many cars wait on each side: a small queue, never an endless one. */
  queue: number;
}

export const ROADS: Record<RoadKind, RoadSpec> = {
  avenue: { halfWidth: 3.6, lane: 1.8, speed: [7, 9], every: [3, 6], queue: 4 },
  road: { halfWidth: 3, lane: 1.5, speed: [6.5, 8.5], every: [4, 8], queue: 3 },
  lane: { halfWidth: 2.4, lane: 1.2, speed: [5.5, 7], every: [6, 11], queue: 3 },
  track: { halfWidth: 2, lane: 1, speed: [4, 5.5], every: [8, 15], queue: 2 },
};

/** The bigger the road, the more the crossing has: big streets get full barriers, field tracks a cross. */
export const CROSSING_FOR_ROAD: Record<RoadKind, CrossingKind> = {
  avenue: 'full',
  road: 'half',
  lane: 'lights',
  track: 'cross',
};

export interface Equipment {
  barriers: 'full' | 'half' | null;
  lights: boolean;
  bell: boolean;
}

export const EQUIPMENT: Record<CrossingKind, Equipment> = {
  full: { barriers: 'full', lights: true, bell: true },
  half: { barriers: 'half', lights: true, bell: true },
  lights: { barriers: null, lights: true, bell: true },
  cross: { barriers: null, lights: false, bell: false },
};

/** Roads that cross the line in each world (weights): streets in the city, lanes and tracks in the country. */
export const WORLD_ROADS: Record<WorldId, Partial<Record<RoadKind, number>>> = {
  meadow: { road: 1, lane: 2, track: 2 },
  mountains: { road: 2, lane: 1 },
  sea: { road: 2, lane: 2 },
  city: { avenue: 1 },
  desert: { lane: 1, track: 2 },
  jungle: { lane: 1, track: 2 },
  harbor: { avenue: 2, road: 1 },
  rainbow: { road: 1, lane: 1, track: 1 },
  christmas: { lane: 2, track: 1 },
};

/** The road a crossing piece in this world gets. */
export function pickRoad(world: WorldId, rng: Rng): RoadKind {
  return rng.weighted(Object.entries(WORLD_ROADS[world]) as [RoadKind, number][]);
}

export const crossingKind = (road: RoadKind): CrossingKind => CROSSING_FOR_ROAD[road];

/**
 * The danger zone across both tracks, as distances to the right of our
 * track's centre: no car may stand there, and none may drive in while the
 * crossing warns.
 */
export const ZONE = { lo: Math.min(0, SECOND_LAT) - 2.4, hi: Math.max(0, SECOND_LAT) + 2.4 } as const;
/** Barriers and the signals beside them stand this far outside the zone (metres)... */
export const BARRIER_OUT = 1.3;
/** ...and cars stop with their front this far outside it. */
export const STOP_OUT = 3;
/** Height of the road over the tracks (level with the rails) and the length of its ramps (metres). */
export const DECK_Y = 0.44;
const DECK_OUT = 0.5;
const RAMP = 3;
/** A road lies just above the ground, a beach or the city's avenues. */
export const ROAD_Y = 0.06;

/**
 * Height of the road's surface at `r` metres to the right of our track: it
 * rises to the rails over the line. Away from it the road lies on the ground,
 * `ground` high on each side (left, right): a harbour's quay is higher.
 */
export function roadHeight(r: number, ground: readonly [number, number] = [ROAD_Y, ROAD_Y]): number {
  const lo = ZONE.lo - DECK_OUT;
  const hi = ZONE.hi + DECK_OUT;
  const d = r < lo ? lo - r : r > hi ? r - hi : 0;
  const base = r < 0 ? ground[0] : ground[1];
  if (d >= RAMP) return base;
  const k = d / RAMP;
  return DECK_Y + (base - DECK_Y) * k * k * (3 - 2 * k);
}

/** A train sets the crossing off when its front is this close (metres along the line)... */
export const APPROACH_M = 80;
/** ...and has passed once its last car is this far past the road's edge. */
export const CLEAR_M = 2;
/** Seconds of lights and bell before the barriers start to come down. */
export const WARN_S = 2.5;
/** Seconds the barriers take to come down and to rise again. */
export const LOWER_S = 4;
export const RAISE_S = 3.5;
/** Without barriers the road opens this soon after the lights go out (seconds). */
export const OPEN_S = 0.8;
/** Each of the two red lamps is lit this long, in turn; the bell rings at every change (seconds). */
export const BLINK_S = 0.45;

/**
 * The camera shows the crossing while our train's front is between this far
 * before it and this far behind its last car past it (metres), so it sees the
 * lights come on, the barriers come down and the train arrive.
 */
export const SHOT_AHEAD_M = 100;
export const SHOT_AFTER_M = 10;
/**
 * Where that camera stands, in the crossing's frame (metres): this far ahead
 * of the crossing along the line, out to the right of our track (away from
 * the second one) and up, so both signals, both barriers and the cars on both
 * sides stand apart in the picture. It looks back over the crossing at the
 * train coming (`look`: ahead, out, up) and may back off along its view up to
 * `maxDolly` to fit a narrow screen.
 */
export const CROSSING_CAM = {
  ahead: 18,
  out: 12,
  up: 6,
  look: { ahead: -10, out: -2, up: 1.2 },
  maxDolly: 40,
} as const;

/** A train on either track, in route distances along our track. */
export interface CrossingTrain {
  front: number;
  /** Route distance of its last car. */
  tail: number;
  /** 1: runs our way (towards larger distances), -1: comes the other way. */
  dir: 1 | -1;
}

/**
 * Does this train hold the crossing at route distance `at`: its front is
 * near or past it and its last car has not yet cleared the road (`clear`
 * metres past the crossing's middle)?
 */
export function holds(t: CrossingTrain, at: number, clear: number, approach = APPROACH_M): boolean {
  const ahead = (at - t.front) * t.dir;
  const tailPast = (t.tail - at) * t.dir;
  return ahead <= approach && tailPast < clear;
}

/** Is any part of this train on the road (within `half` metres of the crossing's middle)? */
export function onRoad(t: CrossingTrain, at: number, half: number): boolean {
  const lo = Math.min(t.front, t.tail);
  const hi = Math.max(t.front, t.tail);
  return hi >= at - half && lo <= at + half;
}

/**
 *   idle → warning → lowering → down → raising → idle
 *
 * idle: the road is open. warning: lights and bell. lowering: the barriers
 * come down. down: they are across the road until the last train has
 * passed. raising: lights and bell stop, the barriers rise and the road
 * opens when they are up. A train that comes while they rise brings them
 * straight down again.
 */
export type CrossingPhase = 'idle' | 'warning' | 'lowering' | 'down' | 'raising';

export type CrossingEvent =
  /** A train is coming: lights and bell start. */
  | 'warn'
  /** The barriers start to come down. */
  | 'lower'
  /** They are across the road. */
  | 'down'
  /** The last train has passed: lights and bell stop, the barriers rise. */
  | 'clear'
  /** The road is open again. */
  | 'open'
  /** The lit lamp changed (the bell rings each time). */
  | 'blink';

export class LevelCrossing {
  readonly equipment: Equipment;
  phase: CrossingPhase = 'idle';
  /** How far the barriers are down: 0 up, 1 across the road (also run without barriers, for timing). */
  barrier = 0;
  /** Trains holding the crossing now. */
  trains = 0;
  /** Times it started to warn (tests and debugging). */
  warnings = 0;
  private t = 0;
  /** Seconds the lights have been flashing. */
  private flashT = 0;

  constructor(
    readonly kind: CrossingKind,
    /** Route distance of the crossing (where the road's middle crosses our track). */
    readonly at: number,
    /** How far past `at` a train's last car must be before the road is clear (metres). */
    readonly clear: number,
  ) {
    this.equipment = EQUIPMENT[kind];
  }

  /** The road is open: cars may drive onto the tracks. */
  get open(): boolean {
    return this.phase === 'idle';
  }

  /** The lights flash (on a crossing that has them) and the bell rings. */
  get warning(): boolean {
    return this.phase === 'warning' || this.phase === 'lowering' || this.phase === 'down';
  }

  /** Which of the two lamps is lit (0 or 1), or null when they are dark or the crossing has none. */
  get lamp(): 0 | 1 | null {
    if (!this.warning || !this.equipment.lights) return null;
    return Math.floor(this.flashT / BLINK_S) % 2 === 0 ? 0 : 1;
  }

  update(dt: number, trains: readonly CrossingTrain[]): CrossingEvent[] {
    const events: CrossingEvent[] = [];
    this.trains = 0;
    for (const t of trains) if (holds(t, this.at, this.clear)) this.trains++;
    const busy = this.trains > 0;
    this.t += dt;
    if (this.warning) {
      const before = this.lamp;
      this.flashT += dt;
      if (this.lamp !== before) events.push('blink');
    }
    switch (this.phase) {
      case 'idle':
        if (busy) this.warn(events, 'warning');
        break;
      case 'warning':
        if (this.t >= WARN_S) {
          this.go('lowering');
          events.push('lower');
        }
        break;
      case 'lowering':
        this.barrier = Math.min(1, this.barrier + dt / LOWER_S);
        if (this.barrier >= 1) {
          this.go('down');
          events.push('down');
        }
        break;
      case 'down':
        if (!busy) {
          this.go('raising');
          events.push('clear');
        }
        break;
      case 'raising': {
        if (busy) {
          // Another train is coming: lights and bell again, and the barriers straight back down.
          this.warn(events, 'lowering');
          events.push('lower');
          break;
        }
        const seconds = this.equipment.barriers ? RAISE_S : OPEN_S;
        this.barrier = Math.max(0, this.barrier - dt / seconds);
        if (this.barrier <= 0) {
          this.go('idle');
          events.push('open');
        }
        break;
      }
      default:
        break;
    }
    return events;
  }

  private warn(events: CrossingEvent[], phase: CrossingPhase): void {
    this.go(phase);
    this.flashT = 0;
    this.warnings++;
    events.push('warn');
    if (this.equipment.lights) events.push('blink');
  }

  private go(phase: CrossingPhase): void {
    this.phase = phase;
    this.t = 0;
  }
}
