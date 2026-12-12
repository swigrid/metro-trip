import type { Camera, Object3D } from 'three';
import { Raycaster, Vector2, Vector3 } from 'three';

/** Every kind of thing a child can tap; each has its own reaction and sound. */
export type TapKind =
  | 'train'
  /** A train coming the other way on the second track. */
  | 'oncoming'
  | 'cow'
  | 'duck'
  | 'sheep'
  | 'windmill'
  | 'balloon'
  | 'snowman'
  | 'chalet'
  | 'deer'
  | 'boat'
  | 'lighthouse'
  | 'seagull'
  | 'crab'
  | 'house'
  | 'car'
  | 'fireworks'
  | 'camel'
  | 'cactus'
  | 'pyramid'
  | 'parrot'
  | 'monkey'
  | 'frog'
  | 'umbrella'
  | 'crane'
  | 'ship'
  | 'tug'
  | 'person'
  | 'tree'
  | 'cloud'
  /** A level crossing: its lamps flash and its bell rings. */
  | 'crossing'
  /** A light signal beside the track (in the driver mode a red one lets the train go). */
  | 'signal'
  /** Things that come along the line to spot and tap (the seek-and-find, see core/seek.ts). */
  | 'tractor'
  | 'eagle'
  | 'dolphin'
  | 'helicopter'
  | 'jeep'
  | 'elephant'
  | 'seaplane'
  | 'butterfly'
  /** What grows in the favourite world (see grow.ts). */
  | 'sledge'
  | 'snowBlower'
  | 'kite'
  | 'rabbit'
  | 'surfer'
  | 'whale'
  | 'bigWheel'
  | 'airship'
  | 'waterfall'
  /** The Christmas world (see core/christmas.ts): Santa's sleigh and the presents it drops... */
  | 'sleigh'
  | 'present'
  /** ...its seek-and-find thing and its scenery... */
  | 'polarBear'
  | 'reindeer'
  | 'elf'
  | 'gingerbread'
  | 'workshop'
  | 'xmasTree'
  /** ...and what grows there when it is the favourite world. */
  | 'skater'
  | 'gingerbreadMan'
  /** The big moments of the worlds (core/scenic.ts): what they are built round. */
  | 'viaduct'
  | 'falls'
  | 'mountain'
  | 'skyscraper'
  | 'puddle'
  | 'liftBridge';

export type Motion = 'jump' | 'spin' | 'wiggle' | 'pulse' | 'none';

export interface Tappable {
  kind: TapKind;
  obj: Object3D;
  /** Rough size, used for forgiving taps near the object. */
  radius: number;
  motion: Motion;
  /** Reaction time left (seconds); 0 when idle. */
  t: number;
  duration: number;
  baseY: number;
  baseRotY: number;
  baseScale: number;
  /** Extra reaction (lights, particles...) started on tap. */
  onTap?: (tp: Tappable) => void;
  /** Called every frame (idle animation and custom reactions). */
  animate?: (tp: Tappable, dt: number, time: number) => void;
}

export interface TapOptions {
  radius?: number;
  motion?: Motion;
  duration?: number;
  onTap?: Tappable['onTap'];
  animate?: Tappable['animate'];
}

const DEFAULT_MOTION: Partial<Record<TapKind, Motion>> = {
  cow: 'jump',
  duck: 'jump',
  sheep: 'jump',
  snowman: 'wiggle',
  deer: 'jump',
  boat: 'wiggle',
  seagull: 'jump',
  crab: 'spin',
  house: 'pulse',
  car: 'jump',
  camel: 'wiggle',
  cactus: 'wiggle',
  parrot: 'jump',
  monkey: 'jump',
  frog: 'jump',
  umbrella: 'spin',
  person: 'jump',
  tree: 'wiggle',
  chalet: 'pulse',
  pyramid: 'pulse',
  tug: 'wiggle',
  ship: 'none',
  crane: 'none',
  windmill: 'none',
  balloon: 'none',
  lighthouse: 'none',
  fireworks: 'none',
  cloud: 'pulse',
  train: 'none',
  oncoming: 'none',
  crossing: 'none',
  signal: 'none',
  sleigh: 'none',
  present: 'none',
  polarBear: 'jump',
  reindeer: 'jump',
  elf: 'jump',
  gingerbread: 'pulse',
  workshop: 'pulse',
  xmasTree: 'wiggle',
  skater: 'spin',
  gingerbreadMan: 'jump',
};

const ray = new Raycaster();

/** Only objects that are actually visible can be tapped (pieces build hidden). */
const isShown = (o: Object3D): boolean => {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
};
const tmp = new Vector3();

export class TapRegistry {
  readonly list: Tappable[] = [];

  add(obj: Object3D, kind: TapKind, opts: TapOptions = {}): Tappable {
    const tp: Tappable = {
      kind,
      obj,
      radius: opts.radius ?? 1.5,
      motion: opts.motion ?? DEFAULT_MOTION[kind] ?? 'jump',
      t: 0,
      duration: opts.duration ?? 1,
      baseY: obj.position.y,
      baseRotY: obj.rotation.y,
      baseScale: obj.scale.x,
      ...(opts.onTap ? { onTap: opts.onTap } : {}),
      ...(opts.animate ? { animate: opts.animate } : {}),
    };
    obj.userData.tap = tp;
    this.list.push(tp);
    return tp;
  }

  remove(tp: Tappable): void {
    const i = this.list.indexOf(tp);
    if (i >= 0) this.list.splice(i, 1);
  }

  /**
   * Find what a finger touched: an exact ray hit first, then the nearest
   * tappable within a generous screen distance (small hands are imprecise).
   */
  pick(clientX: number, clientY: number, rect: DOMRect, camera: Camera): Tappable | null {
    const shown = this.list.filter((t) => isShown(t.obj));
    const ndc = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(
      shown.map((t) => t.obj),
      true,
    );
    for (const h of hits) {
      let o: Object3D | null = h.object;
      while (o && !o.userData.tap) o = o.parent;
      if (o) return o.userData.tap as Tappable;
    }
    let best: Tappable | null = null;
    let bestD = Infinity;
    const camPos = camera.getWorldPosition(new Vector3());
    for (const tp of shown) {
      tp.obj.getWorldPosition(tmp);
      const dist = tmp.distanceTo(camPos);
      if (dist > 160) continue;
      tmp.project(camera);
      if (tmp.z > 1 || tmp.z < -1) continue;
      const sx = ((tmp.x + 1) / 2) * rect.width + rect.left;
      const sy = ((1 - tmp.y) / 2) * rect.height + rect.top;
      const d = Math.hypot(sx - clientX, sy - clientY);
      // Allowed slack: at least 46 px, more for big objects close by.
      const slack = Math.max(46, Math.min(140, (tp.radius / Math.max(dist, 1)) * rect.height * 0.9));
      if (d < slack && d < bestD) {
        best = tp;
        bestD = d;
      }
    }
    return best;
  }

  trigger(tp: Tappable): void {
    tp.t = tp.duration;
    tp.onTap?.(tp);
  }

  update(dt: number, time: number): void {
    for (const tp of this.list) {
      if (tp.t > 0) {
        tp.t = Math.max(0, tp.t - dt);
        const k = 1 - tp.t / tp.duration;
        const o = tp.obj;
        switch (tp.motion) {
          case 'jump':
            o.position.y = tp.baseY + Math.sin(k * Math.PI) * 1.6 * Math.max(0.6, tp.radius / 1.5);
            break;
          case 'spin':
            o.rotation.y = tp.baseRotY + k * Math.PI * 2;
            break;
          case 'wiggle':
            o.rotation.z = Math.sin(k * Math.PI * 6) * 0.18 * (1 - k);
            break;
          case 'pulse':
            o.scale.setScalar(tp.baseScale * (1 + Math.sin(k * Math.PI) * 0.14));
            break;
          default:
            break;
        }
        if (tp.t === 0) {
          o.position.y = tp.baseY;
          o.rotation.y = tp.baseRotY;
          o.rotation.z = 0;
          o.scale.setScalar(tp.baseScale);
        }
      }
      tp.animate?.(tp, dt, time);
    }
  }
}
