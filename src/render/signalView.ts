/*
 * A light signal beside our track: a mast with a dark head and two lamps,
 * red above, green below (our own simple design). In the trip mode it stays
 * green. In the driver mode it shows red until the child taps it (or presses
 * the controller's button); then it turns green and the train rides on.
 * The lamps light up through their material, without new lights.
 */
import { Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { Piece } from '../core/path';
import { GeoBuilder } from './kit';
import { MAT } from './materials';

/**
 * The signal stands this far to the right of our track (metres), away from
 * the second track, and its lamps hang lower than the camera behind the
 * train: the camera, which rides on that side, passes beside and above it.
 */
export const SIGNAL_LAT = 4.8;
/** Height of the lamps above the rail (metres). */
export const SIGNAL_HEAD = 3.1;

export type Aspect = 'red' | 'green';

const SIGNAL_SCALE = 1.15;

const LIT = { red: 0xff2d1f, green: 0x2ee86a } as const;
const DARK = { red: 0x4a1612, green: 0x123d22 } as const;

export class SignalView {
  readonly group = new Group();
  /** Where the signal stands (route-local arc length), and its place on the ground. */
  readonly at: number;
  readonly position = new Vector3();
  aspect: Aspect = 'green';
  private readonly red = new MeshBasicMaterial({ color: DARK.red });
  private readonly green = new MeshBasicMaterial({ color: LIT.green });
  private blink = 0;

  constructor(piece: Piece) {
    const s = piece.signalS!;
    this.at = s;
    const p = piece.path.pointAt(s);
    const h = piece.path.headingAt(s);
    p.x += -Math.sin(h) * SIGNAL_LAT;
    p.z += Math.cos(h) * SIGNAL_LAT;
    this.position.copy(p);
    this.group.position.copy(p);
    // Its lamps face the train coming along the track; a little bigger than life, for small eyes.
    this.group.rotation.y = -h;
    this.group.scale.setScalar(SIGNAL_SCALE);
    const b = new GeoBuilder();
    b.box(0.6, 0.25, 0.6, 0x6b7480, { y: 0.12 });
    b.cyl(0.09, 0.11, SIGNAL_HEAD + 0.6, 0x3b4250, { y: (SIGNAL_HEAD + 0.6) / 2 }, 8);
    // The head: a dark plate with a white rim, and hoods over the lamps.
    b.box(0.16, 1.5, 0.78, 0xf2f4f7, { x: -0.06, y: SIGNAL_HEAD });
    b.box(0.2, 1.38, 0.66, 0x1d2129, { x: -0.04, y: SIGNAL_HEAD });
    for (const y of [SIGNAL_HEAD + 0.32, SIGNAL_HEAD - 0.32])
      b.box(0.32, 0.06, 0.4, 0x1d2129, { x: -0.2, y: y + 0.2 });
    // A ladder up the mast.
    for (let y = 0.6; y < SIGNAL_HEAD - 0.8; y += 0.45) b.box(0.05, 0.04, 0.36, 0x8a929c, { x: 0.14, y });
    const mast = new Mesh(b.build()!, MAT.scenery);
    mast.castShadow = true;
    this.group.add(mast);
    const lamp = (mat: MeshBasicMaterial, y: number) => {
      const g = new GeoBuilder();
      g.cyl(0.19, 0.19, 0.08, 0xffffff, { x: -0.16, y, rz: Math.PI / 2 }, 12);
      this.group.add(new Mesh(g.build()!, mat));
    };
    lamp(this.red, SIGNAL_HEAD + 0.32);
    lamp(this.green, SIGNAL_HEAD - 0.32);
  }

  /** Red (stop) or green (go). */
  setAspect(a: Aspect): void {
    if (a === this.aspect) return;
    this.aspect = a;
    this.paint(true);
  }

  /** Tapped: the lit lamp flashes for a moment. */
  flash(): void {
    this.blink = 0.9;
  }

  update(dt: number, time: number): void {
    if (this.blink <= 0) return;
    this.blink = Math.max(0, this.blink - dt);
    this.paint(this.blink === 0 || Math.floor(time * 10) % 2 === 0);
  }

  private paint(on: boolean): void {
    const red = this.aspect === 'red';
    this.red.color.setHex(red && on ? LIT.red : DARK.red);
    this.green.color.setHex(!red && on ? LIT.green : DARK.green);
  }

  /** The point between the lamps, for the camera and the controller's focus. */
  head(out = new Vector3()): Vector3 {
    return out.copy(this.position).setY(this.position.y + SIGNAL_HEAD * SIGNAL_SCALE);
  }

  dispose(): void {
    this.red.dispose();
    this.green.dispose();
  }
}
