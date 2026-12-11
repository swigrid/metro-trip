/*
 * The seek-and-find things (our own simple designs): one per world, each with
 * its own way of moving. Ground things drive or walk slowly to and fro along
 * a free lane beside the line, flying things circle above the land beside
 * it, the dolphin leaps in the water. The game finds a place where nothing
 * stands in their way (see Game.placeSeek).
 */
import { Group, Mesh, Vector3, type Object3D } from 'three';
import type { SeekKind } from '../core/album';
import { GeoBuilder } from './kit';
import { MAT } from './materials';
import { makeObject } from './props';
import { polarBear } from './xmasProps';

export type SeekMotion = 'ground' | 'air' | 'water';

export const SEEK_MOTION: Record<SeekKind, SeekMotion> = {
  tractor: 'ground',
  jeep: 'ground',
  elephant: 'ground',
  eagle: 'air',
  helicopter: 'air',
  seaplane: 'air',
  butterfly: 'air',
  dolphin: 'water',
  polarBear: 'ground',
};

/** How far a ground thing goes along its lane before it turns round (metres); the game checks it is free. */
export const LANE_M = 32;
/** How wide a circle a flying thing flies, and how high (metres). */
const AIR: Record<string, { r: number; y: number; speed: number }> = {
  eagle: { r: 13, y: 15, speed: 0.45 },
  helicopter: { r: 9, y: 19, speed: 0.35 },
  seaplane: { r: 22, y: 11, speed: 0.3 },
  butterfly: { r: 3.5, y: 3.6, speed: 0.9 },
};
/** Speed of ground things along their lane (m/s). */
const GROUND_SPEED: Record<string, number> = { tractor: 1.8, jeep: 3.2, elephant: 1.1, polarBear: 1.2 };
/** Bigger than life, like toys, so small eyes spot them from the train. */
const SEEK_SCALE: Record<SeekKind, number> = {
  tractor: 1.7,
  jeep: 1.7,
  elephant: 1.6,
  eagle: 2.4,
  helicopter: 1.6,
  seaplane: 1.5,
  butterfly: 1.8,
  dolphin: 1.8,
  polarBear: 1.25,
};
/** How much room a thing needs around its centre (metres), for the game's placing. */
export const SEEK_ROOM: Record<SeekKind, number> = {
  tractor: 4.4,
  jeep: 4.2,
  elephant: 4.6,
  eagle: 14,
  helicopter: 10,
  seaplane: 23,
  butterfly: 4.5,
  dolphin: 6,
  polarBear: 3.8,
};

const parts = (o: Object3D, name: string) => o.getObjectByName(name);

function wheel(b: GeoBuilder, r: number, x: number, z: number): void {
  b.cyl(r, r, 0.4, 0x2b2f36, { x, y: r, z, rx: Math.PI / 2 }, 12);
  b.cyl(r * 0.45, r * 0.45, 0.42, 0xffd23f, { x, y: r, z, rx: Math.PI / 2 }, 8);
}

/** A seek-and-find thing's model (also for what grows in a favourite world, see grow.ts). */
export function build(kind: SeekKind): Group {
  switch (kind) {
    case 'polarBear':
      // Our own polar bear in a scarf and a bobble hat (the Christmas world).
      return makeObject((b) => polarBear(b));
    case 'tractor':
      return makeObject((b) => {
        b.box(2.6, 0.9, 1.4, 0x2ea84f, { x: 0.4, y: 1.25 });
        b.box(1.4, 1.5, 1.4, 0x2ea84f, { x: -0.6, y: 2.2 });
        b.box(1.2, 0.9, 1.42, 0x9fd3ff, { x: -0.6, y: 2.45 });
        b.box(1.6, 0.12, 1.6, 0x2ea84f, { x: -0.6, y: 3.0 });
        b.cyl(0.1, 0.1, 1.2, 0x3a3f46, { x: 1.2, y: 2.2 }, 6);
        for (const z of [-0.85, 0.85]) {
          wheel(b, 0.85, -0.7, z);
          wheel(b, 0.5, 1.3, z);
        }
      });
    case 'jeep':
      return makeObject((b) => {
        b.box(3.2, 0.8, 1.7, 0xc8945a, { y: 1.0 });
        b.box(1.6, 0.7, 1.6, 0x9fd3ff, { x: -0.3, y: 1.75 });
        b.box(1.62, 0.1, 1.62, 0x3a3f46, { x: -0.3, y: 2.15 });
        b.box(0.5, 0.6, 0.6, 0x3a3f46, { x: -1.7, y: 1.2 });
        for (const x of [-1.05, 1.05]) for (const z of [-0.85, 0.85]) wheel(b, 0.5, x, z);
      });
    case 'elephant': {
      const g = makeObject((b) => {
        b.sphere(1.5, 0x9aa3ad, { y: 2.3, sx: 1.4, sy: 1.0, sz: 1.0 }, 10, 8);
        b.sphere(0.95, 0x9aa3ad, { x: 2.0, y: 2.9 }, 9, 7);
        for (const z of [-0.85, 0.85]) b.sphere(0.6, 0xb5bec8, { x: 1.7, y: 3.0, z, sx: 0.3 }, 8, 6);
        b.cone(0.12, 0.6, 0xf2f0dc, { x: 2.6, y: 2.4, z: 0.4, rz: -1.2 }, 6);
        b.cone(0.12, 0.6, 0xf2f0dc, { x: 2.6, y: 2.4, z: -0.4, rz: -1.2 }, 6);
        b.cyl(0.25, 0.16, 1.8, 0x9aa3ad, { x: 2.85, y: 1.9, rz: -0.25 }, 8);
      });
      const legs = new Group();
      legs.name = 'legs';
      const lb = new GeoBuilder();
      for (const [x, z] of [
        [-1.1, -0.6],
        [-1.1, 0.6],
        [1.1, -0.6],
        [1.1, 0.6],
      ] as const)
        lb.cyl(0.32, 0.32, 1.5, 0x8a929c, { x, y: 0.75, z }, 8);
      legs.add(new Mesh(lb.build()!, MAT.scenery));
      g.add(legs);
      return g;
    }
    case 'eagle': {
      const g = makeObject((b) => {
        b.sphere(0.45, 0x6b3f22, { sx: 2.2, sy: 0.8, sz: 0.9 }, 8, 6);
        b.sphere(0.3, 0xffffff, { x: 0.95, y: 0.15 }, 8, 6);
        b.cone(0.1, 0.3, 0xffb21f, { x: 1.3, y: 0.1, rz: -Math.PI / 2 }, 5);
        b.box(0.6, 0.06, 0.5, 0xffffff, { x: -1.1 });
      });
      for (const side of [-1, 1]) {
        const w = new GeoBuilder();
        w.box(0.7, 0.06, 2.4, 0x7a4a28, { z: side * 1.2 });
        w.box(0.45, 0.05, 0.8, 0x5b3a1f, { x: -0.1, z: side * 2.6 });
        const wing = new Group();
        wing.name = side < 0 ? 'wingL' : 'wingR';
        wing.add(new Mesh(w.build()!, MAT.scenery));
        g.add(wing);
      }
      return g;
    }
    case 'helicopter': {
      const g = makeObject((b, glow) => {
        b.sphere(1.1, 0xe8453c, { sx: 1.5, sy: 1.0, sz: 0.95 }, 10, 8);
        b.sphere(0.8, 0x9fd3ff, { x: 0.8, y: 0.15, sx: 0.8, sz: 0.8 }, 8, 6);
        b.box(2.6, 0.35, 0.3, 0xe8453c, { x: -2.2, y: 0.25 });
        b.box(0.4, 0.9, 0.12, 0xe8453c, { x: -3.4, y: 0.6 });
        b.cyl(0.08, 0.08, 0.5, 0x3a3f46, { y: 1.2 }, 6);
        for (const z of [-0.7, 0.7]) {
          b.box(2.4, 0.08, 0.08, 0x3a3f46, { y: -1.15, z });
          b.box(0.08, 0.5, 0.08, 0x3a3f46, { x: 0.5, y: -0.9, z });
          b.box(0.08, 0.5, 0.08, 0x3a3f46, { x: -0.5, y: -0.9, z });
        }
        glow.sphere(0.12, 0xff3b30, { y: -0.9 }, 6, 4);
      }, true);
      const rotor = new Group();
      rotor.name = 'rotor';
      rotor.position.y = 1.45;
      const rb = new GeoBuilder();
      rb.box(7, 0.05, 0.3, 0x2b2f36);
      rb.box(0.3, 0.05, 7, 0x2b2f36);
      rotor.add(new Mesh(rb.build()!, MAT.scenery));
      g.add(rotor);
      return g;
    }
    case 'seaplane': {
      const g = makeObject((b) => {
        b.sphere(0.7, 0xffffff, { sx: 3.2, sy: 0.9, sz: 0.9 }, 10, 6);
        b.box(0.9, 0.12, 7.5, 0xffd23f, { x: 0.3, y: 0.5 });
        b.box(0.6, 0.1, 2.4, 0xffd23f, { x: -2.0, y: 0.3 });
        b.box(0.5, 1.0, 0.1, 0xffd23f, { x: -2.1, y: 0.8 });
        b.sphere(0.4, 0x9fd3ff, { x: 1.0, y: 0.45, sx: 1.2, sz: 0.8 }, 8, 6);
        for (const z of [-1.2, 1.2]) {
          b.box(3.0, 0.3, 0.4, 0xe8453c, { y: -1.2, z });
          b.box(0.1, 0.9, 0.1, 0x3a3f46, { x: 0.4, y: -0.7, z: z * 0.8 });
        }
      });
      const prop = new Group();
      prop.name = 'rotor';
      prop.position.x = 2.3;
      const pb = new GeoBuilder();
      pb.box(0.06, 1.6, 0.16, 0x2b2f36);
      prop.add(new Mesh(pb.build()!, MAT.scenery));
      g.add(prop);
      return g;
    }
    case 'butterfly': {
      const g = makeObject((b) => {
        b.cyl(0.05, 0.05, 0.5, 0x3a3f46, { rz: Math.PI / 2 }, 6);
      }, false);
      for (const side of [-1, 1]) {
        const w = new GeoBuilder();
        w.box(0.5, 0.02, 0.55, 0xff5aa8, { x: 0.1, z: side * 0.3 });
        w.box(0.35, 0.02, 0.4, 0xffd23f, { x: -0.25, z: side * 0.25 });
        const wing = new Group();
        wing.name = side < 0 ? 'wingL' : 'wingR';
        wing.add(new Mesh(w.build()!, MAT.scenery));
        g.add(wing);
      }
      g.scale.setScalar(1.8);
      return g;
    }
    default:
      return makeObject((b) => {
        b.sphere(0.8, 0x5a9fd6, { sx: 2.2, sy: 0.7, sz: 0.7 }, 10, 6);
        b.sphere(0.45, 0x5a9fd6, { x: 1.6, y: 0.05, sx: 1.2, sy: 0.6, sz: 0.6 }, 8, 6);
        b.box(0.5, 0.7, 0.08, 0x4a8fc6, { x: -0.1, y: 0.7, rz: -0.4 });
        b.box(0.5, 0.06, 1.2, 0x4a8fc6, { x: -1.9 });
        b.sphere(0.5, 0xd6ecff, { x: 0.2, y: -0.3, sx: 2.6, sy: 0.4, sz: 0.5 }, 8, 6);
      });
  }
}

/** One seek-and-find thing in the scene and how it moves. */
export class SeekView {
  readonly group: Group;
  readonly motion: SeekMotion;
  private t = 0;
  /** Distance along its lane (ground), and which way it goes now. */
  private along = 0;
  private dir = 1;
  private readonly tmp = new Vector3();

  constructor(
    readonly kind: SeekKind,
    /** The start (ground), the middle of its circle (air) or of its leaps (water). */
    private readonly origin: Vector3,
    /** Heading of the line beside it (radians, as `PiecePath.headingAt`). */
    private readonly heading: number,
  ) {
    this.motion = SEEK_MOTION[kind];
    this.group = build(kind);
    this.group.scale.multiplyScalar(SEEK_SCALE[kind]);
    this.group.name = `seek-${kind}`;
    this.update(0, 0);
  }

  /** How big it is to tap (metres). */
  get radius(): number {
    return 2 * SEEK_SCALE[this.kind];
  }

  /** The middle of the thing in the scene (for the camera and the controller's focus). */
  get position(): Vector3 {
    return this.group.getWorldPosition(this.tmp).setY(this.group.position.y + 1);
  }

  update(dt: number, time: number): void {
    this.t += dt;
    const g = this.group;
    const fx = Math.cos(this.heading);
    const fz = Math.sin(this.heading);
    if (this.motion === 'ground') {
      const v = GROUND_SPEED[this.kind] ?? 1.5;
      this.along += this.dir * v * dt;
      if (this.along > LANE_M) this.dir = -1;
      if (this.along < 0) this.dir = 1;
      g.position.set(this.origin.x + fx * this.along, this.origin.y, this.origin.z + fz * this.along);
      // Faces the way it goes (turning round smoothly at the ends of its lane).
      const want = -this.heading + (this.dir < 0 ? Math.PI : 0);
      let d = want - g.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      g.rotation.y += d * Math.min(1, dt * 3);
      const legs = parts(g, 'legs');
      if (legs) legs.position.y = Math.abs(Math.sin(time * 4)) * 0.12;
      else g.position.y = this.origin.y + Math.abs(Math.sin(time * 9)) * 0.04;
      return;
    }
    if (this.motion === 'air') {
      const a = AIR[this.kind]!;
      const ang = this.t * a.speed;
      // Butterflies flutter up and down a little; the others glide.
      const bob = this.kind === 'butterfly' ? Math.sin(time * 5) * 0.4 : Math.sin(time * 0.8) * 0.6;
      g.position.set(
        this.origin.x + Math.cos(ang) * a.r,
        this.origin.y + a.y + bob,
        this.origin.z + Math.sin(ang) * a.r,
      );
      // Along the circle (anticlockwise seen from above).
      g.rotation.y = -(ang + Math.PI / 2);
      g.rotation.z = this.kind === 'butterfly' ? 0 : 0.18;
      const flap = this.kind === 'butterfly' ? Math.sin(time * 18) * 0.9 : Math.sin(time * 3.5) * 0.35;
      const wl = parts(g, 'wingL');
      const wr = parts(g, 'wingR');
      if (wl) wl.rotation.x = flap;
      if (wr) wr.rotation.x = -flap;
      const rotor = parts(g, 'rotor');
      if (rotor) {
        if (this.kind === 'helicopter') rotor.rotation.y += dt * 22;
        else rotor.rotation.x += dt * 30;
      }
      return;
    }
    // The dolphin: a leap out of the water every couple of seconds, along the shore.
    const period = 2.6;
    const k = (this.t % period) / period;
    const leap = k < 0.55 ? Math.sin((k / 0.55) * Math.PI) : 0;
    const swim = Math.sin(this.t * 0.25) * 10;
    g.position.set(this.origin.x + fx * swim, this.origin.y - 0.6 + leap * 3.4, this.origin.z + fz * swim);
    g.rotation.y = -this.heading + (Math.cos(this.t * 0.25) < 0 ? Math.PI : 0);
    g.rotation.z = k < 0.55 ? Math.cos((k / 0.55) * Math.PI) * 0.7 : 0;
    g.visible = leap > 0.02 || g.position.y > this.origin.y - 0.5;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
  }
}
