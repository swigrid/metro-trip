import { Vector3, type Group, type Object3D } from 'three';
import type { TravellerLook } from '../core/passengers';
import type { Rng } from '../core/rng';
import { makeObject, makeTraveller, person } from './props';
import { makeFriend } from './friends';
import type { TapRegistry, Tappable } from './tappables';

type State = 'wait' | 'toSpot' | 'toDoor' | 'boarding' | 'gone' | 'out' | 'toWave' | 'wave' | 'toExit';

interface Walker {
  tp: Tappable;
  state: State;
  target: Vector3;
  /** Point inside the car (boarding) or the door itself (alighting). */
  via: Vector3 | null;
  delay: number;
  phase: number;
  /** A traveller's waving arm. */
  arm?: Object3D;
  /** A friend from the favourite world (lure.ts): it bounces as it walks and hops for joy instead of waving. */
  friend?: boolean;
  /** Seconds left waving, and what to call when the waving starts. */
  waveLeft?: number;
  onWave?: (at: Vector3) => void;
}

/** A traveller who gets off here: how they look, and who to tell when they wave from the platform. */
export interface Alighting {
  look: TravellerLook;
  onWave: (at: Vector3) => void;
}

const WALK = 1.5;
/** A passenger who got off is out of the way once this far from the door (metres). */
const CLEAR_OF_DOOR = 1.6;
/** A traveller who got off stops this far out from the door to wave (metres)... */
const WAVE_OUT = 2.1;
/** ...for this long (seconds). */
export const WAVE_S = 2.6;
const tmp = new Vector3();

/**
 * Passengers on a platform: they wait, board through the open doors, and
 * others get off. One of the waiting is a traveller (hat and backpack) who
 * may be heading for another world; travellers who arrive get off first,
 * step out onto the platform and wave before they go.
 */
export class Crowd {
  private readonly walkers: Walker[] = [];
  /** The traveller waiting on this platform. */
  private readonly traveller: Walker | null = null;

  constructor(
    private readonly group: Group,
    private readonly taps: TapRegistry,
    private readonly owned: Tappable[],
    private readonly rng: Rng,
    waiting: Vector3[],
    private readonly exit: Vector3,
    private readonly faceTrack: number,
    /** The traveller waiting here, and where. */
    readonly travellerLook: TravellerLook | null = null,
    travellerAt: Vector3 | null = null,
  ) {
    for (const p of waiting) this.spawn(p, 'wait', p.clone());
    if (travellerLook && travellerAt)
      this.traveller = this.spawn(travellerAt, 'wait', travellerAt.clone(), travellerLook);
  }

  private spawn(at: Vector3, state: State, target: Vector3, look?: TravellerLook): Walker {
    let obj: Object3D;
    let arm: Object3D | undefined;
    if (look?.friend) obj = makeFriend({ ...look, friend: look.friend });
    else if (look) ({ obj, arm } = makeTraveller(look));
    else obj = makeObject((b) => person(b, this.rng));
    obj.position.copy(at);
    obj.rotation.y = this.faceTrack + this.rng.range(-0.4, 0.4);
    this.group.add(obj);
    const tp = this.taps.add(obj, 'person', { radius: 1.1 });
    this.owned.push(tp);
    const w: Walker = { tp, state, target, via: null, delay: 0, phase: this.rng.next() * 6 };
    if (arm) w.arm = arm;
    if (look?.friend) w.friend = true;
    this.walkers.push(w);
    return w;
  }

  /**
   * The traveller waiting on the platform, while they are still outside the
   * train (the bubble with their destination floats over them), else null.
   */
  get travellerOutside(): Object3D | null {
    const t = this.traveller;
    return t && (t.state === 'wait' || t.state === 'toSpot' || t.state === 'toDoor' || t.state === 'boarding')
      ? t.tp.obj
      : null;
  }

  /** The train has stopped: the traveller steps over to wait beside a door (the one the camera shows). */
  travellerTo(spot: Vector3): void {
    const t = this.traveller;
    if (!t || t.state !== 'wait') return;
    t.state = 'toSpot';
    t.target = spot.clone();
  }

  /** The waiting traveller has got on the train. */
  get travellerIn(): boolean {
    return this.traveller?.state === 'gone';
  }

  /**
   * Doors are open: travellers who arrived get off first through `mainDoor`
   * (the one the camera shows), some other passengers get off, then the
   * waiting ones get on.
   */
  board(doors: Vector3[], insideOffset: Vector3[], alighting: readonly Alighting[] = [], mainDoor = 0): void {
    if (!doors.length) return;
    const main = Math.min(Math.max(0, mainDoor), doors.length - 1);
    alighting.forEach((a, i) => {
      const inside = doors[main]!.clone().add(insideOffset[main]!);
      const w = this.spawn(inside, 'out', doors[main]!.clone(), a.look);
      w.tp.obj.visible = false;
      w.delay = 0.3 + i * 1.1;
      w.onWave = a.onWave;
      // Out onto the platform, a little to one side of the door so the next one can pass.
      const out = insideOffset[main]!.clone().setY(0).normalize().negate();
      const aside = (i % 2 ? -0.7 : 0.7) * (i ? 1.4 : 1);
      w.via = doors[main]!.clone()
        .addScaledVector(out, WAVE_OUT)
        .add(new Vector3(out.z * aside, 0, -out.x * aside));
    });
    const extra = alighting.length;
    const leaving = this.rng.int(1, Math.min(4, doors.length));
    for (let i = 0; i < leaving; i++) {
      const k = this.rng.int(0, doors.length - 1);
      const inside = doors[k]!.clone().add(insideOffset[k]!);
      const w = this.spawn(inside, 'out', doors[k]!.clone());
      w.tp.obj.visible = false;
      w.delay = extra * 1.1 + i * 0.6;
    }
    let i = 0;
    for (const w of this.walkers) {
      if (w.state !== 'wait' && w.state !== 'toSpot') continue;
      let best = 0;
      for (let k = 1; k < doors.length; k++)
        if (doors[k]!.distanceTo(w.tp.obj.position) < doors[best]!.distanceTo(w.tp.obj.position)) best = k;
      w.state = 'toDoor';
      w.target = doors[best]!.clone();
      w.via = doors[best]!.clone().add(insideOffset[best]!);
      w.delay = 1.6 + extra * 1.6 + i++ * 0.35;
    }
  }

  /**
   * Everyone who was getting on is inside the train, travellers have waved
   * and everyone getting off has stepped away from the doors (true before
   * anyone moved, too).
   */
  get settled(): boolean {
    return this.walkers.every(
      (w) =>
        w.state === 'wait' ||
        w.state === 'gone' ||
        (w.state === 'toExit' && w.tp.obj.position.distanceTo(w.via!) > CLEAR_OF_DOOR),
    );
  }

  update(dt: number, time: number): void {
    for (const w of this.walkers) {
      if (w.state === 'wait' || w.state === 'gone') continue;
      if (w.delay > 0) {
        w.delay -= dt;
        continue;
      }
      const o = w.tp.obj;
      o.visible = true;
      if (w.state === 'wave') {
        this.wave(w, dt, time);
        continue;
      }
      const goal = w.state === 'boarding' || w.state === 'toWave' ? w.via! : w.target;
      tmp.copy(goal).sub(o.position);
      tmp.y = 0;
      const d = tmp.length();
      const step = WALK * dt;
      if (d > step) {
        tmp.multiplyScalar(step / d);
        o.position.add(tmp);
        o.rotation.y = Math.atan2(-tmp.z, tmp.x);
        o.position.y =
          goal.y + Math.abs(Math.sin(time * (w.friend ? 7 : 9) + w.phase)) * (w.friend ? 0.22 : 0.08);
        continue;
      }
      o.position.copy(goal);
      if (w.state === 'toSpot') {
        w.state = 'wait';
        o.rotation.y = this.faceTrack;
      } else if (w.state === 'toDoor') w.state = 'boarding';
      else if (w.state === 'boarding') {
        w.state = 'gone';
        o.visible = false;
      } else if (w.state === 'out') {
        if (w.onWave) {
          // A traveller turns to face out of the train (the camera) and waves.
          w.state = 'toWave';
          continue;
        }
        w.state = 'toExit';
        // Remember the door, to know when the passenger has stepped clear of it.
        w.via = w.target;
        w.target = this.exit.clone();
      } else if (w.state === 'toWave') {
        w.state = 'wave';
        w.waveLeft = WAVE_S;
        // Facing away from the door (out of the train, towards the camera behind the platform).
        tmp.copy(w.via!).sub(w.target).setY(0);
        o.rotation.y = Math.atan2(-tmp.z, tmp.x);
        w.onWave?.(o.position.clone());
      } else if (w.state === 'toExit') {
        w.state = 'gone';
        o.visible = false;
      }
    }
  }

  /** Wave with the right arm (a friend hops for joy, turning a little), then walk off to the exit. */
  private wave(w: Walker, dt: number, time: number): void {
    w.waveLeft = (w.waveLeft ?? 0) - dt;
    const arm = w.arm;
    const o = w.tp.obj;
    if (w.waveLeft > 0) {
      if (arm) arm.rotation.x = -2.55 + Math.sin(time * 11) * 0.38;
      if (w.friend) {
        o.position.y = w.via!.y + Math.abs(Math.sin(time * 6.5)) * 0.7;
        o.rotation.z = Math.sin(time * 6.5) * 0.12;
      }
      return;
    }
    if (arm) arm.rotation.x = 0;
    if (w.friend) {
      o.position.y = w.via!.y;
      o.rotation.z = 0;
    }
    w.state = 'toExit';
    // The door is behind them now: clear of it as soon as they are on their way.
    w.via = w.target;
    w.target = this.exit.clone();
  }
}
