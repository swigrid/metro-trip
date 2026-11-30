import { Group, Mesh, MeshBasicMaterial, Shape, ShapeGeometry, type Scene } from 'three';
import { SECOND_SIDE } from '../core/doubleTrack';
import type { Pose } from '../core/math';
import { GeoBuilder } from './kit';
import { MAT } from './materials';
import { GAUGE_HALF, RAIL_TOP } from './trackView';

/**
 * The visible switch at a junction: moving blades and a switch stand whose
 * arrow points to the chosen branch.
 */
export class JunctionView {
  readonly group = new Group();
  private readonly blades: Group;
  private readonly arrow: Group;
  private readonly arrowMat = new MeshBasicMaterial({ color: 0xffd23f });
  private bladeNow = 0;
  private arrowNow = 0;
  private bladeTarget = 0;
  private arrowTarget = 0;

  constructor(
    scene: Scene,
    pose: Pose,
    /** +1 when the turning branch goes right. */
    private readonly turnSign: number,
  ) {
    this.group.position.set(pose.x, 0, pose.z);
    this.group.rotation.y = -pose.ang;
    const b = new GeoBuilder();
    // Switch stand beside our track, on the side away from the second track.
    const sx = 4;
    const sz = -SECOND_SIDE * 2.7;
    b.box(0.5, 0.4, 0.5, 0x3a3f46, { x: sx, y: 0.2, z: sz });
    b.cyl(0.07, 0.07, 1.9, 0x2b2f36, { x: sx, y: 1.15, z: sz }, 6);
    b.box(0.9, 0.9, 0.12, 0x1d2633, { x: sx, y: 2.3, z: sz, ry: Math.PI / 2 });
    b.box(0.15, 0.7, 0.15, 0xd8342b, { x: sx + 0.5, y: 0.6, z: sz, rz: 0.5 });
    // Point motor box between the sleepers.
    b.box(1.2, 0.35, 0.6, 0x5a6270, { x: 1.8, y: 0.35, z: -turnSign * 1.9 });
    b.box(0.1, 0.1, 1.2, 0x8a929c, { x: 1.8, y: 0.4, z: -turnSign * 1.25 });
    this.group.add(new Mesh(b.build()!, MAT.scenery));

    this.arrow = new Group();
    const shape = new Shape();
    shape.moveTo(-0.08, -0.3);
    shape.lineTo(0.08, -0.3);
    shape.lineTo(0.08, 0.05);
    shape.lineTo(0.22, 0.05);
    shape.lineTo(0, 0.32);
    shape.lineTo(-0.22, 0.05);
    shape.lineTo(-0.08, 0.05);
    shape.closePath();
    for (const side of [-1, 1]) {
      const m = new Mesh(new ShapeGeometry(shape), this.arrowMat);
      m.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      m.position.x = side * 0.07;
      this.arrow.add(m);
    }
    this.arrow.position.set(sx, 2.3, sz);
    this.group.add(this.arrow);

    // Blades: two short rails pivoting at their heel.
    this.blades = new Group();
    const bl = new GeoBuilder();
    for (const z of [-GAUGE_HALF + 0.12, GAUGE_HALF - 0.12])
      bl.box(7, 0.1, 0.1, 0xc9d0d8, { x: 3.5, y: RAIL_TOP - 0.05, z });
    bl.box(0.2, 0.08, 1.2, 0x8a929c, { x: 0.3, y: RAIL_TOP - 0.1 });
    const bm = new Mesh(bl.build()!, MAT.rail);
    bm.position.x = -7;
    this.blades.add(bm);
    this.blades.position.x = 7.5;
    this.group.add(this.blades);
    scene.add(this.group);
    this.set(false, true);
  }

  /** Point the blades and the arrow at the straight or turning branch. */
  set(turn: boolean, instant = false): void {
    this.bladeTarget = turn ? this.turnSign * 0.018 : -this.turnSign * 0.018;
    // The arrow is drawn pointing up; rotate it to point ahead (straight) or to the turn side.
    this.arrowTarget = turn ? this.turnSign * -0.9 : 0;
    if (instant) {
      this.bladeNow = this.bladeTarget;
      this.arrowNow = this.arrowTarget;
    }
  }

  update(dt: number, time: number, highlight: boolean): void {
    const k = Math.min(1, dt * 12);
    this.bladeNow += (this.bladeTarget - this.bladeNow) * k;
    this.arrowNow += (this.arrowTarget - this.arrowNow) * k;
    this.blades.rotation.y = this.bladeNow;
    this.arrow.rotation.x = this.arrowNow;
    this.arrowMat.color.setHex(highlight && Math.floor(time * 3) % 2 ? 0xfff3b0 : 0xffd23f);
  }

  dispose(scene: Scene): void {
    scene.remove(this.group);
    this.group.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    this.arrowMat.dispose();
  }
}
