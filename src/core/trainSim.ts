import { approach } from './math';
import type { StopPoint } from './route';

export const CRUISE_SPEED = 10;
const ACCEL = 1.8;
/** Comfortable service braking used for stations (m/s²). */
const SERVICE_DECEL = 1.2;
/** Stronger braking when the child presses stop. */
const HOLD_DECEL = 4.5;
/** After the stop button the train starts again on its own. */
export const AUTO_RESUME_S = 3;

export type StationPhase = 'none' | 'arrived' | 'doorsOpen' | 'boarding' | 'announce' | 'doorsClosing';

export type SimEvent =
  | { type: 'arrive'; stop: StopPoint }
  | { type: 'doorsOpen'; stop: StopPoint }
  | { type: 'boarding'; stop: StopPoint }
  | { type: 'announce'; stop: StopPoint }
  | { type: 'doorsClose'; stop: StopPoint }
  | { type: 'depart'; stop: StopPoint }
  | { type: 'depot'; stop: StopPoint }
  | { type: 'resume' };

/** Seconds spent in each phase of a station stop. */
export const DWELL = {
  arrived: 0.7,
  doorsOpen: 1.2,
  boarding: 5.5,
  /** Minimum; the game can extend it to fit a recorded announcement. */
  announce: 2.6,
  doorsClosing: 1.6,
} as const;

/**
 * Train motion as a small state machine. It only knows distances and time;
 * the route tells it where the next stop is and the game reacts to events.
 */
export class TrainSim {
  /** Route distance of the front of the train. */
  s: number;
  speed = 0;
  cruise = CRUISE_SPEED;
  /** The child pressed stop. */
  held = false;
  holdLeft = 0;
  phase: StationPhase = 'none';
  phaseLeft = 0;
  stop: StopPoint | null = null;
  asleep = false;
  private readonly served = new Set<number>();
  private announceExtra = 0;

  constructor(startS = 0) {
    this.s = startS;
  }

  get dwelling(): boolean {
    return this.phase !== 'none';
  }

  get stopped(): boolean {
    return this.speed < 0.05;
  }

  /** Stop button: hold the train; pressing again releases it. */
  toggleHold(): boolean {
    if (this.asleep) return false;
    this.held = !this.held;
    this.holdLeft = AUTO_RESUME_S;
    return this.held;
  }

  /** Let a recorded announcement play to its end before the doors close. */
  extendAnnouncement(seconds: number): void {
    if (this.phase === 'announce') this.phaseLeft = Math.max(this.phaseLeft, seconds);
    else this.announceExtra = Math.max(0, seconds - DWELL.announce);
  }

  /**
   * Advance by `dt` seconds. `offsetToFront` converts a stop point (where the
   * middle of the train should stand) to the front position.
   */
  update(dt: number, nextStop: StopPoint | null, offsetToFront: number): SimEvent[] {
    const events: SimEvent[] = [];
    if (this.asleep) return events;

    if (this.held && this.stopped) {
      this.holdLeft -= dt;
      if (this.holdLeft <= 0) {
        this.held = false;
        events.push({ type: 'resume' });
      }
    }

    if (this.dwelling) {
      this.advanceDwell(dt, events);
      return events;
    }

    const stop = nextStop && !this.served.has(nextStop.pieceId) ? nextStop : null;
    let target = this.held ? 0 : this.cruise;
    if (stop) {
      const dist = stop.s + offsetToFront - this.s;
      target = Math.min(target, Math.sqrt(2 * SERVICE_DECEL * Math.max(0, dist)));
      if (dist <= 0.35 && this.speed < 0.9) {
        this.s = stop.s + offsetToFront;
        this.speed = 0;
        this.arrive(stop, events);
        return events;
      }
    }
    const rate = target > this.speed ? ACCEL : this.held ? HOLD_DECEL : SERVICE_DECEL * 2.5;
    this.speed = approach(this.speed, target, rate * dt);
    this.s += this.speed * dt;
    return events;
  }

  private arrive(stop: StopPoint, events: SimEvent[]): void {
    this.stop = stop;
    this.served.add(stop.pieceId);
    if (stop.kind === 'depot') {
      this.asleep = true;
      events.push({ type: 'depot', stop });
      return;
    }
    this.phase = 'arrived';
    this.phaseLeft = DWELL.arrived;
    events.push({ type: 'arrive', stop });
  }

  private advanceDwell(dt: number, events: SimEvent[]): void {
    const stop = this.stop!;
    this.phaseLeft -= dt;
    if (this.phaseLeft > 0) return;
    switch (this.phase) {
      case 'arrived':
        this.phase = 'doorsOpen';
        this.phaseLeft = DWELL.doorsOpen;
        events.push({ type: 'doorsOpen', stop });
        break;
      case 'doorsOpen':
        this.phase = 'boarding';
        this.phaseLeft = DWELL.boarding;
        events.push({ type: 'boarding', stop });
        break;
      case 'boarding':
        this.phase = 'announce';
        this.phaseLeft = DWELL.announce + this.announceExtra;
        this.announceExtra = 0;
        events.push({ type: 'announce', stop });
        break;
      case 'announce':
        this.phase = 'doorsClosing';
        this.phaseLeft = DWELL.doorsClosing;
        events.push({ type: 'doorsClose', stop });
        break;
      case 'doorsClosing':
        // A held train waits with closed doors until it is released.
        if (this.held) {
          this.phaseLeft = 0.1;
          break;
        }
        this.phase = 'none';
        this.stop = null;
        events.push({ type: 'depart', stop });
        break;
      default:
        break;
    }
  }

  /** Forget everything (new day). */
  reset(startS = 0): void {
    this.s = startS;
    this.speed = 0;
    this.held = false;
    this.phase = 'none';
    this.stop = null;
    this.asleep = false;
    this.served.clear();
  }
}
