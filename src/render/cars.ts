import { Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { CAR_COLOURS } from '../core/roadTraffic';
import { GeoBuilder } from './kit';
import { MAT } from './materials';

/** Car paints (an instance colour over the white body). */
const PAINTS = [0xd8342b, 0x2e86de, 0xffd23f, 0xf2f4f6, 0x2ea84f, 0xf39c12] as const;
if (PAINTS.length !== CAR_COLOURS) throw new Error('One paint per car colour');

/** Tail lights glow brighter while a car brakes or stands still. */
const TAIL_DIM = 0.45;

const tmpM = new Matrix4();
const tmpQ = new Quaternion();
const tmpQ2 = new Quaternion();
const tmpP = new Vector3();
const tmpS = new Vector3();
const tmpC = new Color();
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(0, 0, 1);

/**
 * Every car at every level crossing, drawn as three instanced meshes (bodies,
 * head lamps, tail lamps), so a road full of waiting cars costs three draw
 * calls. The crossings hand over their cars each frame (`begin`, `add`, `end`).
 */
export class CarFleet {
  readonly group = new Group();
  readonly bodies: InstancedMesh;
  private readonly heads: InstancedMesh;
  private readonly tails: InstancedMesh;
  private n = 0;
  /** Cars drawn last frame (tests and debugging). */
  count = 0;

  constructor(readonly capacity = 96) {
    const body = new GeoBuilder();
    // White where the paint goes: the instance colour paints it.
    body.box(3.2, 0.7, 1.5, 0xffffff, { y: 0.55 });
    body.box(1.8, 0.6, 1.4, 0xffffff, { x: -0.2, y: 1.15 });
    body.box(1.82, 0.42, 1.42, 0x25303c, { x: -0.2, y: 1.15 });
    body.box(0.12, 0.22, 1.52, 0x9aa3ad, { x: 1.62, y: 0.38 });
    body.box(0.12, 0.22, 1.52, 0x9aa3ad, { x: -1.62, y: 0.38 });
    for (const [x, z] of [
      [-1.05, -0.72],
      [-1.05, 0.72],
      [1.05, -0.72],
      [1.05, 0.72],
    ] as const)
      body.cyl(0.32, 0.32, 0.22, 0x1d1f24, { x, y: 0.32, z, rx: Math.PI / 2 }, 8);
    const head = new GeoBuilder();
    const tail = new GeoBuilder();
    for (const z of [-0.5, 0.5]) {
      head.box(0.06, 0.2, 0.3, 0xfff6c8, { x: 1.62, y: 0.62, z });
      tail.box(0.06, 0.18, 0.3, 0xff2a1f, { x: -1.62, y: 0.62, z });
    }
    this.bodies = new InstancedMesh(body.build()!, MAT.scenery, capacity);
    this.heads = new InstancedMesh(head.build()!, MAT.glow, capacity);
    this.tails = new InstancedMesh(tail.build()!, MAT.glow, capacity);
    for (const m of [this.bodies, this.heads, this.tails]) {
      // They are all over the scene: the culling by one bounding sphere would be wrong.
      m.frustumCulled = false;
      m.count = 0;
      // Instance colours exist from the start, so the shader is the same one that warmUp compiles.
      for (let i = 0; i < capacity; i++) m.setColorAt(i, tmpC.setRGB(1, 1, 1));
      this.group.add(m);
    }
    this.bodies.castShadow = true;
  }

  begin(): void {
    this.n = 0;
  }

  /**
   * One car: where it stands, its heading (direction (cos, 0, sin)), nose-up
   * pitch on a ramp, its size (1; a tapped car's jump may change it), paint,
   * whether it brakes and how bright its head lamps are (they flash on a tap).
   */
  add(
    pos: Vector3,
    heading: number,
    pitch: number,
    size: number,
    colour: number,
    braking: boolean,
    heads = 1,
  ): void {
    if (this.n >= this.capacity || size <= 0.01) return;
    tmpQ.setFromAxisAngle(UP, -heading);
    tmpQ2.setFromAxisAngle(SIDE, pitch);
    tmpQ.multiply(tmpQ2);
    tmpM.compose(tmpP.copy(pos), tmpQ, tmpS.setScalar(size));
    const i = this.n++;
    this.bodies.setMatrixAt(i, tmpM);
    this.heads.setMatrixAt(i, tmpM);
    this.tails.setMatrixAt(i, tmpM);
    this.bodies.setColorAt(i, tmpC.setHex(PAINTS[colour % PAINTS.length]!));
    this.tails.setColorAt(i, tmpC.setScalar(braking ? 1 : TAIL_DIM));
    this.heads.setColorAt(i, tmpC.setScalar(heads));
  }

  end(): void {
    this.count = this.n;
    for (const m of [this.bodies, this.heads, this.tails]) {
      m.count = this.n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const m of [this.bodies, this.heads, this.tails]) {
      m.geometry.dispose();
      m.dispose();
    }
  }
}
