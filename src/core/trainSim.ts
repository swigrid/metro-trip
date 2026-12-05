import { approach } from './math';
import type { StopPoint } from './route';

export const CRUISE_SPEED = 10;
const ACCEL = 1.8;
/** Comfortable service braking used for stations (m/s²). */
const SERVICE_DECEL = 1.2;
/** Stronger braking when the child presses stop. */
const HOLD_DECEL = 4.5;
/**
 * How fast braking and pulling away build up and fade (m/s³). Stop and go
 * tapped in quick turns blend into a smooth ride instead of jolts.
 */
export const JERK = 12;
/** After the stop button the train starts again on its own. */
export const AUTO_RESUME_S = 3;
/** While the train waits for a tap on a door button, the prompt is repeated this often (seconds). */
export const REMIND_S = 18;

/**
 * A station stop. The train stops on its own, but the doors are the child's:
 * the train waits for a tap to open them and for another one to close them,
 * and never leaves the platform before that.
 *
 *   arrived → awaitOpen → (tap) doorsOpening → boarding → awaitClose → (tap) doorsClosing → none
 */
export type StationPhase =
  | 'none'
  /** Standing still: the chime and the parent's announcement, while the camera turns to the doors. */
  | 'arrived'
  /** The open-doors button wiggles; nothing happens until it is tapped. */
  | 'awaitOpen'
  | 'doorsOpening'
  /** Passengers get off and on; ends when the game reports that everyone is in. */
  | 'boarding'
  /** The close-doors button wiggles; nothing happens until it is tapped. */
  | 'awaitClose'
  | 'doorsClosing';

/** Which door button the child should see now. */
export type DoorPrompt = 'open' | 'close';

/**
 * The driver mode ("Strojvodca"): between events the train rides on its own,
 * but at an event it stops and waits for the child: to start (also after a
 * station), at a red signal, before a junction. In the trip mode ("Výlet")
 * the game passes no gates and everything goes by itself.
 */
export type GateKind = 'start' | 'signal' | 'junction';

export interface Gate {
  /** Each gate is waited at once: after the child's go the train passes it. */
  id: string;
  kind: GateKind;
  /** Route distance where the front of the train stops. */
  s: number;
}

/** Waiting at a gate, a gentle hint comes after this long and then again this often (seconds). */
export const GATE_HINT_S = 6;
export const GATE_HINT_EVERY_S = 12;
/** A gate this far behind the front is gone (the train passed it before it was set). */
const GATE_PASSED_M = 2;

export type SimEvent =
  | { type: 'arrive'; stop: StopPoint }
  | { type: 'awaitOpen'; stop: StopPoint }
  | { type: 'doorsOpen'; stop: StopPoint }
  | { type: 'boarding'; stop: StopPoint }
  | { type: 'awaitClose'; stop: StopPoint }
  | { type: 'doorsClose'; stop: StopPoint }
  /** The child has not tapped the door button for a while: say the prompt again. */
  | { type: 'remind'; stop: StopPoint; prompt: DoorPrompt; count: number }
  | { type: 'depart'; stop: StopPoint }
  | { type: 'depot'; stop: StopPoint }
  | { type: 'resume' }
  /** The train stands at a gate and waits for the child. */
  | { type: 'awaitGate'; gate: Gate }
  /** Still waiting: a gentle hint (`count` hints so far). */
  | { type: 'gateHint'; gate: Gate; count: number }
  /** The child said go: the train rides on past the gate. */
  | { type: 'gateGo'; gate: Gate };

/** Seconds spent in the timed phases of a station stop. */
export const DWELL = {
  /** Minimum; the game extends it to fit the chime and a recorded announcement. */
  arrived: 0.7,
  doorsOpening: 1.2,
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
  /** Current acceleration (m/s², negative when braking). */
  accel = 0;
  cruise = CRUISE_SPEED;
  /** The child pressed stop. */
  held = false;
  holdLeft = 0;
  phase: StationPhase = 'none';
  phaseLeft = 0;
  /** Seconds the train has been waiting for the current door tap. */
  waiting = 0;
  /** How many times the current prompt was repeated. */
  reminders = 0;
  stop: StopPoint | null = null;
  asleep = false;
  /** The gate the train waits at (driver mode), how long it has waited and how many hints came. */
  gate: Gate | null = null;
  gateWaiting = 0;
  gateHints = 0;
  private readonly served = new Set<number>();
  private readonly passedGates = new Set<string>();

  constructor(startS = 0) {
    this.s = startS;
  }

  get dwelling(): boolean {
    return this.phase !== 'none';
  }

  get stopped(): boolean {
    return this.speed < 0.05;
  }

  /** The door button to show: only while the train waits for that tap. */
  get doorPrompt(): DoorPrompt | null {
    if (this.asleep) return null;
    return this.phase === 'awaitOpen' ? 'open' : this.phase === 'awaitClose' ? 'close' : null;
  }

  /** Stop button: hold the train; pressing again releases it. */
  toggleHold(): boolean {
    if (this.asleep) return false;
    this.held = !this.held;
    this.holdLeft = AUTO_RESUME_S;
    return this.held;
  }

  /** The child's go at a gate: the train rides on and passes it. */
  releaseGate(): SimEvent[] {
    const g = this.gate;
    if (!g) return [];
    this.passedGates.add(g.id);
    this.gate = null;
    return [{ type: 'gateGo', gate: g }];
  }

  /** Has the train been let past this gate already? */
  passed(id: string): boolean {
    return this.passedGates.has(id);
  }

  /** Let the chime and a recorded announcement play to their end before the door button shows. */
  extendAnnouncement(seconds: number): void {
    if (this.phase === 'arrived') this.phaseLeft = Math.max(this.phaseLeft, seconds);
  }

  /** The child tapped the open-doors button. */
  openDoors(): SimEvent[] {
    if (this.phase !== 'awaitOpen' || !this.stop) return [];
    this.enter('doorsOpening', DWELL.doorsOpening);
    return [{ type: 'doorsOpen', stop: this.stop }];
  }

  /** Everyone got off and on: the close-doors button may show. */
  boarded(): SimEvent[] {
    if (this.phase !== 'boarding' || !this.stop) return [];
    this.enter('awaitClose', 0);
    return [{ type: 'awaitClose', stop: this.stop }];
  }

  /** The child tapped the close-doors button. */
  closeDoors(): SimEvent[] {
    if (this.phase !== 'awaitClose' || !this.stop) return [];
    this.enter('doorsClosing', DWELL.doorsClosing);
    return [{ type: 'doorsClose', stop: this.stop }];
  }

  /**
   * Advance by `dt` seconds. `offsetToFront` converts a stop point (where the
   * middle of the train should stand) to the front position.
   */
  update(
    dt: number,
    nextStop: StopPoint | null,
    offsetToFront: number,
    gate: Gate | null = null,
  ): SimEvent[] {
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
      // Standing at the platform: the train never moves here, whatever the time.
      this.speed = 0;
      this.accel = 0;
      this.advanceDwell(dt, events);
      return events;
    }

    if (this.gate) {
      // Waiting for the child: the train never moves on by itself; now and then a gentle hint.
      this.speed = 0;
      this.accel = 0;
      this.gateWaiting += dt;
      if (this.gateWaiting >= GATE_HINT_S + this.gateHints * GATE_HINT_EVERY_S) {
        this.gateHints++;
        events.push({ type: 'gateHint', gate: this.gate, count: this.gateHints });
      }
      return events;
    }

    const stop = nextStop && !this.served.has(nextStop.pieceId) ? nextStop : null;
    const free = this.held ? 0 : this.cruise;
    let target = free;
    const g = gate && !this.passedGates.has(gate.id) && gate.s - this.s > -GATE_PASSED_M ? gate : null;
    if (g) {
      const dist = g.s - this.s;
      target = Math.min(target, Math.sqrt(2 * SERVICE_DECEL * Math.max(0, dist)));
      if (dist <= 0.35 && this.speed < 0.9) {
        this.speed = 0;
        this.accel = 0;
        this.gate = g;
        this.gateWaiting = 0;
        this.gateHints = 0;
        events.push({ type: 'awaitGate', gate: g });
        return events;
      }
    }
    if (stop) {
      const dist = stop.s + offsetToFront - this.s;
      target = Math.min(target, Math.sqrt(2 * SERVICE_DECEL * Math.max(0, dist)));
      if (dist <= 0.35 && this.speed < 0.9) {
        this.s = stop.s + offsetToFront;
        this.speed = 0;
        this.accel = 0;
        this.arrive(stop, events);
        return events;
      }
    }
    const rate = target > this.speed ? ACCEL : this.held ? HOLD_DECEL : SERVICE_DECEL * 2.5;
    if (target < free) {
      // Braking for a station: follow the braking curve exactly, to stop at the platform.
      const v = approach(this.speed, target, rate * dt);
      this.accel = dt > 0 ? (v - this.speed) / dt : 0;
      this.speed = v;
    } else this.ease(target, rate, dt);
    this.s += this.speed * dt;
    return events;
  }

  /** Speed up or slow down towards `target`, building up and fading the push smoothly. */
  private ease(target: number, rate: number, dt: number): void {
    const want = target > this.speed ? rate : target < this.speed ? -rate : 0;
    this.accel = approach(this.accel, want, JERK * dt);
    const v = this.speed + this.accel * dt;
    // Reaching the target ends the push (as before); stopping never rolls backwards.
    if (
      (this.accel > 0 && this.speed <= target && v >= target) ||
      (this.accel < 0 && this.speed >= target && v <= target)
    ) {
      this.speed = target;
      this.accel = 0;
    } else if (v <= 0) {
      this.speed = 0;
      this.accel = Math.max(0, this.accel);
    } else this.speed = v;
  }

  private enter(phase: StationPhase, seconds: number): void {
    this.phase = phase;
    this.phaseLeft = seconds;
    this.waiting = 0;
    this.reminders = 0;
  }

  private arrive(stop: StopPoint, events: SimEvent[]): void {
    this.stop = stop;
    this.served.add(stop.pieceId);
    if (stop.kind === 'depot') {
      this.asleep = true;
      events.push({ type: 'depot', stop });
      return;
    }
    this.enter('arrived', DWELL.arrived);
    events.push({ type: 'arrive', stop });
  }

  private advanceDwell(dt: number, events: SimEvent[]): void {
    const stop = this.stop!;
    const prompt = this.doorPrompt;
    if (prompt) {
      // Only a tap moves on from here; now and then the prompt is said again.
      this.waiting += dt;
      if (this.waiting >= REMIND_S * (this.reminders + 1)) {
        this.reminders++;
        events.push({ type: 'remind', stop, prompt, count: this.reminders });
      }
      return;
    }
    // Boarding ends when the game reports that everyone is in (`boarded`).
    if (this.phase === 'boarding') return;
    this.phaseLeft -= dt;
    if (this.phaseLeft > 0) return;
    switch (this.phase) {
      case 'arrived':
        this.enter('awaitOpen', 0);
        events.push({ type: 'awaitOpen', stop });
        break;
      case 'doorsOpening':
        this.enter('boarding', 0);
        events.push({ type: 'boarding', stop });
        break;
      case 'doorsClosing':
        // A held train waits with closed doors until it is released.
        if (this.held) {
          this.phaseLeft = 0.1;
          break;
        }
        this.enter('none', 0);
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
    this.accel = 0;
    this.held = false;
    this.enter('none', 0);
    this.stop = null;
    this.asleep = false;
    this.served.clear();
    this.gate = null;
    this.passedGates.clear();
  }
}
