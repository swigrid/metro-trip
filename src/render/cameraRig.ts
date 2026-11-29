import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import type { Route } from '../core/route';

export type CamMode = 'chase' | 'side' | 'cab' | 'bird';
export const CAM_MODES: readonly CamMode[] = ['chase', 'side', 'cab', 'bird'];

const want = new Vector3();
const look = new Vector3();
const tmp = new Vector3();

/** Four camera views that always keep the metro in the picture. */
export class CameraRig {
  mode: CamMode = 'chase';
  private readonly pos = new Vector3(-30, 25, -30);
  private readonly target = new Vector3();
  private snap = true;

  constructor(readonly camera: PerspectiveCamera) {}

  setMode(m: CamMode): void {
    if (m === this.mode) return;
    this.mode = m;
    // Cab view is attached to the train; the others glide to their new spot.
    if (m === 'cab') this.snap = true;
  }

  update(
    dt: number,
    route: Route,
    sFront: number,
    trainLength: number,
    inTunnel: boolean,
    frontPos: Vector3,
  ): void {
    const heading = route.headingAt(sFront - 2);
    const fx = Math.cos(heading);
    const fz = Math.sin(heading);
    const rx = -fz;
    const rz = fx;
    const lead = frontPos;
    switch (this.mode) {
      case 'chase': {
        // Low enough that the overhead wire runs above the camera, against the sky.
        // Stay on the side away from the poles so the camera never brushes them.
        const sCam = sFront - trainLength - (inTunnel ? 8 : 11);
        route.pointAt(sCam, want);
        const away = -route.locate(sCam).piece.spec.poleSide * (inTunnel ? 0.4 : 1.4);
        want.set(want.x + rx * away, want.y + (inTunnel ? 3.6 : 4.7), want.z + rz * away);
        route.pointAt(sFront + 10, look);
        look.y += 2.4;
        break;
      }
      case 'side': {
        const mid = route.pointAt(sFront - trainLength / 2, tmp);
        if (inTunnel) {
          route.pointAt(sFront - trainLength - 6, want);
          want.y += 3;
        } else want.set(mid.x + rx * 16, mid.y + 5.2, mid.z + rz * 16);
        look.set(mid.x, mid.y + 1.6, mid.z);
        break;
      }
      case 'cab': {
        // Just ahead of the windscreen, at the driver's eye height.
        route.pointAt(sFront + 1.3, want);
        want.y += 2.5;
        route.pointAt(sFront + 18, look);
        look.y += 2.1;
        break;
      }
      default: {
        want.set(lead.x - fx * 26, lead.y + 52, lead.z - fz * 26);
        look.set(lead.x + fx * 16, lead.y, lead.z + fz * 16);
        break;
      }
    }
    if (this.snap || this.mode === 'cab') {
      this.pos.copy(want);
      this.target.copy(look);
      this.snap = false;
    } else {
      const k = 1 - Math.pow(inTunnel ? 0.0004 : 0.025, dt);
      this.pos.lerp(want, k);
      this.target.lerp(look, 1 - Math.pow(0.004, dt));
    }
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.target);
    const fov = this.mode === 'cab' ? 64 : 56;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
  }
}
