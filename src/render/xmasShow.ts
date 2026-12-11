/*
 * What moves about in the Christmas world on its own (see core/christmas.ts):
 * Santa's sleigh with his reindeer flying over the train, the presents it
 * drops on little parachutes, elves racing the train on a sledge, and the
 * swirl of sparks and snowflakes when the train turns into the Christmas
 * express. Only the drawing and the motion are here; the game decides when.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Group,
  Matrix4,
  Mesh,
  Points,
  PointsMaterial,
  Vector3,
  type Object3D,
  type Scene,
} from 'three';
import type { Rng } from '../core/rng';
import type { Surprise } from '../core/christmas';
import { GeoBuilder } from './kit';
import { MAT } from './materials';
import { makeObject, placed } from './props';
import { glowTexture } from './sparks';
import type { TapRegistry, Tappable } from './tappables';
import * as X from './xmasProps';

const tA = new Vector3();
const tB = new Vector3();
const tC = new Vector3();
const tM = new Matrix4();
const UP = new Vector3(0, 1, 0);

/** Where the train is, for things that move with it: its front, its heading, its speed. */
export interface Frame {
  front: Vector3;
  /** Heading of the line at the front (radians, as PiecePath.headingAt). */
  heading: number;
  speed: number;
  /** The train's length (the sleigh swoops down beside its middle). */
  length?: number;
}

/** A point `fwd` metres ahead of the train's front, `up` high and `right` to the right of it. */
function local(f: Frame, fwd: number, up: number, right: number, out: Vector3): Vector3 {
  const fx = Math.cos(f.heading);
  const fz = Math.sin(f.heading);
  return out.set(f.front.x + fx * fwd - fz * right, f.front.y + up, f.front.z + fz * fwd + fx * right);
}

/** A direction in the train's frame (x ahead, y up, z right) turned into the world. */
function localDir(f: Frame, v: Vector3, out: Vector3): Vector3 {
  const fx = Math.cos(f.heading);
  const fz = Math.sin(f.heading);
  return out.set(fx * v.x - fz * v.z, v.y, fz * v.x + fx * v.z);
}

// ---------- Santa's sleigh ----------

/** Seconds of one flight over the train, and of the loop a tap adds. */
export const FLIGHT_S = 11;
export const TAP_LOOP_S = 3;
const TAP_LOOP_R = 7;

/**
 * The flight in the train's frame (x ahead, y up, z right): from far ahead
 * on the left, down towards the train, a loop the loop over it, alongside
 * it a while (dropping presents) and up into the night sky.
 */
function flightCurve(side: 1 | -1): CatmullRomCurve3 {
  const pts: Vector3[] = [
    new Vector3(150, 34, -45 * side),
    new Vector3(90, 26, -28 * side),
    new Vector3(40, 18, -10 * side),
    new Vector3(14, 15, -2 * side),
  ];
  // The loop: round a circle standing across the line, moving back over the train.
  const c = new Vector3(4, 21, 0);
  const R = 6.5;
  for (let k = 1; k <= 7; k++) {
    const a = -Math.PI / 2 + (k / 8) * Math.PI * 2;
    pts.push(new Vector3(c.x + Math.cos(a) * R * 1.1, c.y + Math.sin(a) * R, 0));
  }
  pts.push(
    new Vector3(10, 15, 2 * side),
    new Vector3(30, 14, 9 * side),
    new Vector3(55, 16, 14 * side),
    new Vector3(95, 30, 20 * side),
    new Vector3(160, 62, 30 * side),
  );
  return new CatmullRomCurve3(pts, false, 'centripetal');
}

/** The sleigh with Santa and four reindeer in two pairs before it, all facing +x. */
function sleighModel(): { group: Group; deer: Group[] } {
  const group = new Group();
  group.add(
    makeObject((b, glow) => {
      X.sleighBody(b);
      placed(b, { x: 0.2, z: 0, y: 1.0 }, X.santa);
      // Two lanterns at the front and a glowing golden trim, so it shows against the night sky.
      for (const z of [-0.85, 0.85]) {
        b.box(0.08, 0.9, 0.08, X.GOLD, { x: 1.2, y: 1.5, z });
        glow.sphere(0.24, 0xffe7a0, { x: 1.2, y: 2.05, z }, 8, 6);
      }
      glow.box(2.44, 0.1, 1.54, 0xffd23f, { y: 1.12 });
    }),
  );
  const deer: Group[] = [];
  for (const [x, z] of [
    [4.4, -0.7],
    [4.4, 0.7],
    [7.4, -0.7],
    [7.4, 0.7],
  ] as const) {
    const d = makeObject((b) => X.reindeer(b));
    d.scale.setScalar(0.85);
    d.position.set(x, 0.2, z);
    group.add(d);
    deer.push(d);
  }
  // The reins and the harness lines from the sleigh to the deer, golden.
  const lines = new GeoBuilder();
  for (const z of [-0.7, 0.7]) {
    lines.rod(new Vector3(1.5, 1.0, z * 0.8), new Vector3(4.4, 1.4, z), 0.05, X.GOLD);
    lines.rod(new Vector3(4.6, 1.4, z), new Vector3(7.4, 1.4, z), 0.05, X.GOLD);
  }
  group.add(new Mesh(lines.build()!, MAT.scenery));
  group.scale.setScalar(1.7);
  return { group, deer };
}

/** Santa's sleigh: flies over the train now and then; a tap makes it loop at once. */
export class Sleigh {
  readonly group: Group;
  private readonly deer: Group[];
  private curve: CatmullRomCurve3 | null = null;
  /** Seconds into the flight (-1: not flying). */
  t = -1;
  /** Seconds into a loop a tap added (-1: none). */
  loopT = -1;
  /** Things that happened since the game last asked: the loop came, presents fell. */
  readonly events: ('loop' | 'drop' | 'gone')[] = [];
  private dropped = false;
  private looped = false;
  readonly tap: Tappable;
  private readonly frame: Frame = { front: new Vector3(), heading: 0, speed: 0 };

  constructor(
    private readonly scene: Scene,
    taps: TapRegistry,
  ) {
    const m = sleighModel();
    this.group = m.group;
    this.deer = m.deer;
    this.group.visible = false;
    scene.add(this.group);
    this.tap = taps.add(this.group, 'sleigh', { radius: 6, motion: 'none' });
  }

  get flying(): boolean {
    return this.t >= 0;
  }

  /** Off it goes over the train, coming in from the `side` (1 = from the right). */
  /** The side of the line it comes in from (1 = the right). */
  private side: 1 | -1 = 1;

  fly(side: 1 | -1): void {
    this.side = side;
    this.curve = flightCurve(side);
    this.t = 0;
    this.loopT = -1;
    this.dropped = this.looped = false;
    this.group.visible = true;
  }

  /** A tap: a loop the loop right where it is (taps while looping change nothing). */
  loop(): boolean {
    if (!this.flying || this.loopT >= 0) return false;
    this.loopT = 0;
    return true;
  }

  get position(): Vector3 {
    return this.group.position;
  }

  update(dt: number, f: Frame, time: number): void {
    if (!this.flying || !this.curve) return;
    this.frame.front.copy(f.front);
    this.frame.heading = f.heading;
    this.frame.speed = f.speed;
    if (this.loopT >= 0) {
      this.loopT += dt;
      if (this.loopT >= TAP_LOOP_S) this.loopT = -1;
    } else this.t += dt;
    const u = Math.min(1, this.t / FLIGHT_S);
    const p = this.curve.getPointAt(u, tA);
    const tan = this.curve.getTangentAt(u, tB);
    if (this.loopT >= 0) {
      // It swoops down close beside the front of the train for the loop (so the child sees it
      // well), then back up to its way...
      const near = Math.sin((this.loopT / TAP_LOOP_S) * Math.PI);
      p.lerp(tC.set(-0.4 * (f.length ?? 20) + 4, 8, 11 * this.side), Math.min(1, near * 1.3));
      // ...and loops a full circle standing along the flight: up, over, back down.
      const a = (this.loopT / TAP_LOOP_S) * Math.PI * 2;
      const fwd = tC.set(tan.x, 0, tan.z).normalize();
      p.addScaledVector(fwd, Math.sin(a) * TAP_LOOP_R);
      p.y += (1 - Math.cos(a)) * TAP_LOOP_R;
      tan.copy(fwd).multiplyScalar(Math.cos(a)).setY(Math.sin(a)).normalize();
    }
    local(this.frame, p.x, p.y, p.z, this.group.position);
    const dir = localDir(this.frame, tan, tC).normalize();
    // Upright except in a loop, where it turns over with it (up points into the circle).
    const right = tA.crossVectors(dir, UP);
    if (right.lengthSq() < 1e-4) right.set(-Math.sin(f.heading), 0, Math.cos(f.heading));
    right.normalize();
    const up = tB.crossVectors(right, dir).normalize();
    tM.makeBasis(dir, up, right);
    this.group.quaternion.setFromRotationMatrix(tM);
    // The reindeer gallop in the air.
    this.deer.forEach((d, i) => {
      d.position.y = 0.2 + Math.sin(time * 9 + i * 1.3) * 0.18;
      d.rotation.z = Math.sin(time * 9 + i * 1.3) * 0.12;
    });
    if (!this.looped && u > 0.36) {
      this.looped = true;
      this.events.push('loop');
    }
    if (!this.dropped && u > 0.62) {
      this.dropped = true;
      this.events.push('drop');
    }
    if (u >= 1) {
      this.t = -1;
      this.group.visible = false;
      this.events.push('gone');
    }
  }

  dispose(): void {
    this.scene.remove(this.group);
  }
}

// ---------- presents ----------

/** One present: falls on a little parachute, lands, and opens with a toy jumping out. */
export class Present {
  readonly group = new Group();
  private readonly lid: Group;
  private readonly box: Group;
  private readonly chute: Group;
  private toy: Group | null = null;
  readonly tap: Tappable;
  /** Seconds since it was unwrapped (-1: still wrapped). */
  opened = -1;
  /** It has finished and may go. */
  done = false;
  private readonly from = new Vector3();
  private fallT = 0;
  private readonly fallS: number;
  private readonly spin: number;
  private readonly w: number;

  constructor(
    scene: Scene,
    taps: TapRegistry,
    rng: Rng,
    from: Vector3,
    readonly at: Vector3,
    /** Route distance of the spot it lands on (it goes once the train is far past). */
    readonly s: number,
  ) {
    const [paper, ribbon] = rng.pick(X.WRAPS);
    const w = (this.w = rng.range(0.9, 1.2));
    this.box = makeObject((b) => X.presentBox(b, w, w * 0.85, paper, ribbon));
    this.lid = makeObject((b) => X.presentLid(b, w, paper, ribbon), false);
    this.lid.position.y = w * 0.85 - 0.02;
    this.chute = makeObject((b) => {
      b.sphere(1.6, 0xd8342b, { y: 3.2, sy: 0.55 }, 10, 5);
      b.sphere(1.62, 0xf7f9fb, { y: 3.21, sy: 0.56, ry: 0.32 }, 10, 5);
      for (const [x, z] of [
        [1.2, 0],
        [-1.2, 0],
        [0, 1.2],
        [0, -1.2],
      ] as const)
        b.rod(new Vector3(0, w * 0.9, 0), new Vector3(x, 3.0, z), 0.03, 0xf7f9fb);
    }, false);
    this.group.add(this.box, this.lid, this.chute);
    this.group.position.copy(from);
    this.from.copy(from);
    this.fallS = Math.max(1.8, (from.y - at.y) / 6);
    this.spin = rng.range(-1.5, 1.5);
    scene.add(this.group);
    this.tap = taps.add(this.group, 'present', { radius: 1.6, motion: 'none' });
  }

  get landed(): boolean {
    return this.fallT >= this.fallS;
  }

  /** Where it is, a little above its middle (the camera and the controller's ring). */
  get centre(): Vector3 {
    return this.group.getWorldPosition(new Vector3()).setY(this.group.position.y + this.w * 0.5);
  }

  /** Unwrap it: the lid flies off and `toy` jumps out (returns false if it was open already). */
  unwrap(toy: Surprise): boolean {
    if (this.opened >= 0) return false;
    this.opened = 0;
    this.toy = makeObject((b) => toyModel(b, toy));
    this.toy.scale.setScalar(0.01);
    this.toy.position.y = this.w * 0.5;
    this.group.add(this.toy);
    return true;
  }

  update(dt: number, time: number): void {
    if (!this.landed) {
      this.fallT = Math.min(this.fallS, this.fallT + dt);
      const k = this.fallT / this.fallS;
      // Drifts down under its parachute, swaying a little.
      const e = 1 - (1 - k) * (1 - k);
      this.group.position.lerpVectors(this.from, this.at, e);
      this.group.rotation.y += dt * this.spin;
      this.group.rotation.z = Math.sin(time * 2.5 + this.spin) * 0.12 * (1 - k);
      this.chute.scale.setScalar(1);
      if (this.landed) this.group.rotation.z = 0;
    } else if (this.chute.visible) {
      // The parachute folds away once it is down.
      const s = this.chute.scale.x - dt * 2.5;
      this.chute.scale.setScalar(Math.max(0.01, s));
      if (s <= 0.01) this.chute.visible = false;
    }
    if (this.opened < 0) {
      // Waiting to be opened: a little hop now and then.
      if (this.landed)
        this.box.position.y =
          this.lid.position.y * 0 + Math.max(0, Math.sin(time * 3 + this.spin * 4)) * 0.06;
      this.lid.position.y = this.w * 0.85 - 0.02 + this.box.position.y;
      return;
    }
    this.opened += dt;
    const o = this.opened;
    // The lid flies up, turning over, and falls beside the box.
    this.lid.position.set(
      Math.min(o, 0.8) * 1.4,
      this.w * 0.85 + Math.sin(Math.min(1, o / 0.8) * Math.PI) * 1.8,
      0,
    );
    this.lid.rotation.z = -Math.min(1, o / 0.8) * Math.PI * 1.2;
    // The toy springs up out of the box, bounces and turns to show itself.
    if (this.toy) {
      const k = Math.min(1, o / 0.45);
      const pop = k < 1 ? k * 1.35 : 1 + Math.sin(Math.min(1, (o - 0.45) / 0.4) * Math.PI) * 0.15;
      this.toy.scale.setScalar(Math.max(0.01, Math.min(1.35, pop)) * 1.5);
      this.toy.position.y =
        this.w * 0.5 + Math.sin(Math.min(1, o / 0.9) * Math.PI) * 1.4 + (o > 0.9 ? this.w * 0.4 : 0);
      this.toy.rotation.y = o * 2.2;
    }
    // After a while all of it goes in a twinkle.
    if (o > 5) {
      const s = Math.max(0.01, 1 - (o - 5) * 2);
      this.group.scale.setScalar(s);
      if (s <= 0.01) this.done = true;
    }
  }

  dispose(scene: Scene, taps: TapRegistry): void {
    scene.remove(this.group);
    taps.remove(this.tap);
    this.group.traverse((o: Object3D) => {
      const m = o as Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
  }
}

function toyModel(b: GeoBuilder, toy: Surprise): void {
  switch (toy) {
    case 'teddy':
      X.teddy(b);
      break;
    case 'ball':
      X.ball(b);
      break;
    case 'toyTrain':
      X.toyTrain(b);
      break;
    default:
      X.jackInBox(b);
      break;
  }
}

// ---------- the elves' race ----------

/** Seconds the elves race the train before they tumble into the snow. */
export const RACE_S = 13;

/** Two elves on a sledge, bursting out of the snow beside the line and racing the train. */
export class ElfRace {
  readonly group = new Group();
  private readonly sledge: Group;
  private readonly elves: Group[] = [];
  readonly tap: Tappable;
  /** Seconds into the race (-1: none). */
  t = -1;
  /** Route distance of the sledge, and how far it is to the side of the line. */
  s = 0;
  lateral = 10;
  private lead = 0;
  private cheer = 0;
  readonly events: ('burst' | 'tumble' | 'gone')[] = [];
  private tumbled = false;

  constructor(
    private readonly scene: Scene,
    taps: TapRegistry,
  ) {
    this.sledge = makeObject((b) => X.toboggan(b));
    this.group.add(this.sledge);
    [X.GREEN, X.RED].forEach((coat, i) => {
      const e = makeObject((b) => X.elf(b, coat, true));
      e.position.set(0.5 - i * 0.9, 0.2, 0);
      this.sledge.add(e);
      this.elves.push(e);
    });
    this.group.scale.setScalar(1.5);
    this.group.visible = false;
    scene.add(this.group);
    this.tap = taps.add(this.group, 'elf', { radius: 2.4, motion: 'none' });
  }

  get racing(): boolean {
    return this.t >= 0;
  }

  /** Off they go at route distance `s`, `lateral` metres beside the line. */
  start(s: number, lateral: number): void {
    this.t = 0;
    this.s = s;
    this.lateral = lateral;
    this.lead = 0;
    this.tumbled = false;
    this.group.visible = true;
    this.group.scale.setScalar(0.01);
    this.events.push('burst');
  }

  /** A tap: they cheer and pull ahead for a moment. */
  hooray(): void {
    this.cheer = 1.2;
  }

  update(
    dt: number,
    sFront: number,
    speed: number,
    place: (s: number, lat: number, out: Vector3) => number,
    time: number,
  ): void {
    if (!this.racing) return;
    this.t += dt;
    const t = this.t;
    // A little faster than the train, then just as fast, cheering when tapped.
    const target = t < RACE_S ? 6 + Math.sin(t * 0.9) * 4 + (this.cheer > 0 ? 6 : 0) : this.lead;
    this.cheer = Math.max(0, this.cheer - dt);
    this.lead += Math.max(-4, Math.min(4, target - this.lead)) * dt;
    this.s = t < RACE_S ? sFront + this.lead : this.s;
    const h = place(this.s, this.lateral, this.group.position);
    this.group.rotation.set(0, -h, 0);
    const grow = Math.min(1, t / 0.35);
    if (t < RACE_S) {
      this.group.scale.setScalar(Math.max(0.01, grow) * 1.5);
      // Bumping over the snow, now and then a jump.
      const hop = Math.max(0, Math.sin(t * 2.1)) ** 6 * 1.4;
      this.group.position.y += 0.05 + Math.abs(Math.sin(t * 11)) * 0.06 + hop;
      this.sledge.rotation.z = hop > 0.1 ? -0.25 : Math.sin(t * 7) * 0.05;
      this.elves.forEach((e, i) => {
        e.rotation.x = Math.sin(time * 6 + i) * 0.15;
        e.position.y = 0.2 + (this.cheer > 0 ? Math.abs(Math.sin(time * 12 + i)) * 0.4 : 0);
      });
      void speed;
      return;
    }
    // The end: the sledge flips, the elves fly up and land in the snow, and all goes in a puff.
    if (!this.tumbled) {
      this.tumbled = true;
      this.events.push('tumble');
    }
    const k = t - RACE_S;
    this.sledge.rotation.x = Math.min(Math.PI, k * 5);
    this.elves.forEach((e, i) => {
      e.position.y = 0.2 + Math.sin(Math.min(1, k / 0.9) * Math.PI) * (2 + i);
      e.rotation.z = k * (4 + i * 2);
    });
    if (k > 1.2) {
      const s = Math.max(0.01, 1.5 * (1 - (k - 1.2) * 2.5));
      this.group.scale.setScalar(s);
      if (s <= 0.02) {
        this.t = -1;
        this.group.visible = false;
        this.sledge.rotation.set(0, 0, 0);
        this.events.push('gone');
      }
    }
  }

  dispose(): void {
    this.scene.remove(this.group);
  }
}

// ---------- the change into the Christmas express ----------

const SWIRL_N = 260;
const SWIRL_COLOURS = [0xffd23f, 0xffffff, 0xff3b30, 0x34c759, 0xfff1a0, 0xbfe6ff];

/**
 * A whirl of golden sparks and snowflakes winding round the train while it
 * turns into the Christmas express (or back): it follows the train, grows,
 * spins faster and fades out.
 */
export class Swirl {
  private readonly pos = new Float32Array(SWIRL_N * 3).fill(-999);
  private readonly col = new Float32Array(SWIRL_N * 3);
  private readonly seed: { a: number; r: number; h: number; v: number; u: number }[] = [];
  private readonly geo = new BufferGeometry();
  private readonly points: Points;
  /** Seconds into the whirl (-1: none). */
  t = -1;
  private length = 20;

  constructor(scene: Scene, rng: Rng) {
    const c = new Color();
    for (let i = 0; i < SWIRL_N; i++) {
      this.seed.push({
        a: rng.next() * Math.PI * 2,
        r: rng.range(2.2, 4.2),
        h: rng.range(0, 5),
        v: rng.range(2, 5),
        u: rng.next(),
      });
      c.setHex(SWIRL_COLOURS[i % SWIRL_COLOURS.length]!);
      this.col.set([c.r, c.g, c.b], i * 3);
    }
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new BufferAttribute(this.col, 3));
    const tex = glowTexture();
    this.points = new Points(
      this.geo,
      new PointsMaterial({
        size: 0.55,
        vertexColors: true,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        fog: false,
        ...(tex ? { map: tex } : {}),
      }),
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
  }

  start(trainLength: number): void {
    this.t = 0;
    this.length = trainLength;
    this.points.visible = true;
  }

  get active(): boolean {
    return this.t >= 0;
  }

  /**
   * `seconds` long; `along(d, out)` gives the point `d` metres behind the
   * front on the track (the whirl winds round the whole train).
   */
  update(dt: number, seconds: number, along: (d: number, out: Vector3) => Vector3, heading: number): void {
    if (this.t < 0) return;
    this.t += dt;
    const k = this.t / seconds;
    if (k >= 1) {
      this.t = -1;
      this.points.visible = false;
      return;
    }
    // In, round and round faster, then out and away.
    const swell = Math.sin(Math.min(1, k * 1.25) * Math.PI);
    const rx = -Math.sin(heading);
    const rz = Math.cos(heading);
    for (let i = 0; i < SWIRL_N; i++) {
      const p = this.seed[i]!;
      const a = p.a + this.t * p.v * (1 + k * 2);
      const r = p.r * (0.6 + swell * 0.7) + k * k * 4;
      along(p.u * (this.length + 6) - 3, tA);
      this.pos[i * 3] = tA.x + rx * Math.cos(a) * r;
      this.pos[i * 3 + 1] = tA.y + 2 + Math.sin(a) * r * 0.9 + p.h * k;
      this.pos[i * 3 + 2] = tA.z + rz * Math.cos(a) * r;
    }
    this.geo.attributes.position!.needsUpdate = true;
    (this.points.material as PointsMaterial).opacity = Math.min(1, swell * 1.6);
  }
}

// ---------- the sleigh's trail of stardust ----------

const TRAIL_N = 160;

/** Golden stardust left in the air behind Santa's sleigh, twinkling out. */
export class Trail {
  private readonly pos = new Float32Array(TRAIL_N * 3).fill(-999);
  private readonly col = new Float32Array(TRAIL_N * 3);
  private readonly life = new Float32Array(TRAIL_N);
  private readonly geo = new BufferGeometry();
  private next = 0;
  private acc = 0;
  private readonly c = new Color();

  constructor(scene: Scene) {
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new BufferAttribute(this.col, 3));
    const tex = glowTexture();
    const pts = new Points(
      this.geo,
      new PointsMaterial({
        size: 0.9,
        vertexColors: true,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        fog: false,
        ...(tex ? { map: tex } : {}),
      }),
    );
    pts.frustumCulled = false;
    scene.add(pts);
  }

  /** Leave dust where `at` is now (while `on`), and let the old dust fall and fade. */
  update(dt: number, at: Vector3, on: boolean): void {
    this.acc += dt;
    while (on && this.acc > 0.025) {
      this.acc -= 0.025;
      const i = this.next;
      this.next = (this.next + 1) % TRAIL_N;
      const r = () => Math.random() - 0.5;
      this.pos.set([at.x + r() * 1.2, at.y + r() * 0.8, at.z + r() * 1.2], i * 3);
      this.life[i] = 1.4;
    }
    if (!on) this.acc = 0;
    for (let i = 0; i < TRAIL_N; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i] = this.life[i]! - dt;
      this.pos[i * 3 + 1] = this.pos[i * 3 + 1]! - dt * 0.8;
      const k = Math.max(0, this.life[i]! / 1.4);
      this.c.setHex(i % 3 ? 0xffd23f : 0xfff6d0).multiplyScalar(k);
      this.col.set([this.c.r, this.c.g, this.c.b], i * 3);
      if (this.life[i]! <= 0) this.pos[i * 3 + 1] = -999;
    }
    this.geo.attributes.position!.needsUpdate = true;
    this.geo.attributes.color!.needsUpdate = true;
  }
}
