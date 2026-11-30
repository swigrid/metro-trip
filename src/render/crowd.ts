import { Vector3, type Group } from 'three';
import type { Rng } from '../core/rng';
import { makeObject, person } from './props';
import type { TapRegistry, Tappable } from './tappables';

type State = 'wait' | 'toDoor' | 'boarding' | 'gone' | 'out' | 'toExit';

interface Walker {
  tp: Tappable;
  state: State;
  target: Vector3;
  /** Point inside the car (boarding) or the door itself (alighting). */
  via: Vector3 | null;
  delay: number;
  phase: number;
}

const WALK = 1.5;
/** A passenger who got off is out of the way once this far from the door (metres). */
const CLEAR_OF_DOOR = 1.6;
const tmp = new Vector3();

/** Passengers on a platform: they wait, board through the open doors, and others get off. */
export class Crowd {
  private readonly walkers: Walker[] = [];

  constructor(
    private readonly group: Group,
    private readonly taps: TapRegistry,
    private readonly owned: Tappable[],
    private readonly rng: Rng,
    waiting: Vector3[],
    private readonly exit: Vector3,
    private readonly faceTrack: number,
  ) {
    for (const p of waiting) this.spawn(p, 'wait', p.clone());
  }

  private spawn(at: Vector3, state: State, target: Vector3): Walker {
    const obj = makeObject((b) => person(b, this.rng));
    obj.position.copy(at);
    obj.rotation.y = this.faceTrack + this.rng.range(-0.4, 0.4);
    this.group.add(obj);
    const tp = this.taps.add(obj, 'person', { radius: 1.1 });
    this.owned.push(tp);
    const w: Walker = { tp, state, target, via: null, delay: 0, phase: this.rng.next() * 6 };
    this.walkers.push(w);
    return w;
  }

  /** Doors are open: some passengers get off, then the waiting ones get on. */
  board(doors: Vector3[], insideOffset: Vector3[]): void {
    if (!doors.length) return;
    const leaving = this.rng.int(1, Math.min(4, doors.length));
    for (let i = 0; i < leaving; i++) {
      const k = this.rng.int(0, doors.length - 1);
      const inside = doors[k]!.clone().add(insideOffset[k]!);
      const w = this.spawn(inside, 'out', doors[k]!.clone());
      w.tp.obj.visible = false;
      w.delay = i * 0.6;
    }
    let i = 0;
    for (const w of this.walkers) {
      if (w.state !== 'wait') continue;
      let best = 0;
      for (let k = 1; k < doors.length; k++)
        if (doors[k]!.distanceTo(w.tp.obj.position) < doors[best]!.distanceTo(w.tp.obj.position)) best = k;
      w.state = 'toDoor';
      w.target = doors[best]!.clone();
      w.via = doors[best]!.clone().add(insideOffset[best]!);
      w.delay = 1.6 + i++ * 0.35;
    }
  }

  /**
   * Everyone who was getting on is inside the train and everyone getting off
   * has stepped away from the doors (true before anyone moved, too).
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
      const goal = w.state === 'boarding' ? w.via! : w.target;
      tmp.copy(goal).sub(o.position);
      tmp.y = 0;
      const d = tmp.length();
      const step = WALK * dt;
      if (d > step) {
        tmp.multiplyScalar(step / d);
        o.position.add(tmp);
        o.rotation.y = Math.atan2(-tmp.z, tmp.x);
        o.position.y = goal.y + Math.abs(Math.sin(time * 9 + w.phase)) * 0.08;
        continue;
      }
      o.position.copy(goal);
      if (w.state === 'toDoor') w.state = 'boarding';
      else if (w.state === 'boarding') {
        w.state = 'gone';
        o.visible = false;
      } else if (w.state === 'out') {
        w.state = 'toExit';
        // Remember the door, to know when the passenger has stepped clear of it.
        w.via = w.target;
        w.target = this.exit.clone();
      } else if (w.state === 'toExit') {
        w.state = 'gone';
        o.visible = false;
      }
    }
  }
}
