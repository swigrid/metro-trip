import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import type { Piece } from '../core/path';
import type { Route } from '../core/route';
import { fitShot, NO_HUD, type ScreenFrame, type Shot } from './framing';

export type CamMode = 'chase' | 'side' | 'cab' | 'bird';
export const CAM_MODES: readonly CamMode[] = ['chase', 'side', 'cab', 'bird'];

/** What the camera needs to know about the train and the track this frame. */
export interface RigInput {
  route: Route;
  /** Route distance of the front of the train. */
  sFront: number;
  trainLength: number;
  inTunnel: boolean;
  /** World position of the first car. */
  front: Vector3;
  /** The upcoming junction while its buttons are shown, so the split is in the picture too. */
  junction: { s: number; branches: readonly Piece[] } | null;
}

/** Field-of-view limits and how far each view may back away to fit everything. */
const LIMITS: Record<CamMode, { fov: number; maxFov: number; maxHFov: number; dolly: number }> = {
  chase: { fov: 56, maxFov: 72, maxHFov: 95, dolly: 22 },
  side: { fov: 56, maxFov: 66, maxHFov: 95, dolly: 64 },
  cab: { fov: 64, maxFov: 90, maxHFov: 120, dolly: 0 },
  bird: { fov: 56, maxFov: 62, maxHFov: 95, dolly: 110 },
};
/** In a tunnel the camera must not back into the walls. */
const TUNNEL_DOLLY = 2.5;
/** Height of the contact wire above the formation (with a little air). */
const WIRE = 5.8;
const ROOF = 3.7;

export interface IdealShot extends Shot {
  look: Vector3;
  /** The points that had to be in the picture (for tests and debugging). */
  points: Vector3[];
}

/** Four camera views that always keep the train, the track ahead and the junction in the picture. */
export class CameraRig {
  mode: CamMode = 'chase';
  /** Shape of the screen and where the buttons are; set by the game on resize. */
  screen: ScreenFrame = NO_HUD;
  private readonly offset = new Vector3(-30, 25, -30);
  private readonly lookOffset = new Vector3();
  private snap = true;
  /** Last ideal shot (debugging and tests). */
  last: IdealShot | null = null;

  constructor(readonly camera: PerspectiveCamera) {}

  setMode(m: CamMode): void {
    if (m === this.mode) return;
    this.mode = m;
    // Cab view is attached to the train; the others glide to their new spot.
    if (m === 'cab') this.snap = true;
  }

  /** The ideal camera for a view: designed position, required points and the fitted shot. */
  shot(mode: CamMode, inp: RigInput, screen: ScreenFrame = this.screen): IdealShot {
    const { route, sFront, trainLength: L, inTunnel } = inp;
    const heading = route.headingAt(sFront - 2);
    const fx = Math.cos(heading);
    const fz = Math.sin(heading);
    const rx = -fz;
    const rz = fx;
    const eye = new Vector3();
    const look = new Vector3();
    const pts: Vector3[] = [];
    /** Point at route distance `s`, `lat` metres to the side and `h` above the formation. */
    const at = (s: number, lat: number, h: number) => {
      const p = route.pointAt(s);
      const hd = route.headingAt(s);
      p.x += -Math.sin(hd) * lat;
      p.z += Math.cos(hd) * lat;
      p.y += h;
      pts.push(p);
    };
    /** The train as a box, `w` metres to each side, from the wheels to the roof. */
    const train = (w: number, top = ROOF, behind = 0) => {
      for (const s of [sFront + 0.6, sFront - L - behind])
        for (const lat of [-w, w]) {
          at(s, lat, 0.4);
          at(s, lat, top);
        }
    };
    const junction = () => {
      const j = inp.junction;
      // Right before the switch the train itself shows where it goes.
      if (!j || j.s - sFront < 16) return;
      at(j.s, -2, 0);
      at(j.s, 2, 0);
      for (const b of j.branches) {
        const p = b.path.pointAt(Math.min(14, b.path.length));
        p.y += 0.2;
        pts.push(p);
      }
    };

    switch (mode) {
      case 'chase': {
        // Low enough that the overhead wire runs above the camera, against the sky.
        // Stay on the side away from the poles so the camera never brushes them.
        const sCam = sFront - L - (inTunnel ? 8 : 11);
        route.pointAt(sCam, eye);
        const away = -route.locate(sCam).piece.spec.poleSide * (inTunnel ? 0.4 : 1.4);
        eye.set(eye.x + rx * away, eye.y + (inTunnel ? 3.6 : 4.7), eye.z + rz * away);
        route.pointAt(sFront + 10, look);
        look.y += 2.4;
        // The train with some landscape beside it, the wire above and the track ahead.
        train(inTunnel ? 1.4 : 2.6);
        at(sFront - 2, 0, inTunnel ? 4.9 : WIRE);
        for (const ds of [15, 30]) for (const lat of [-2.5, 2.5]) at(sFront + ds, lat, 0);
        junction();
        break;
      }
      case 'side': {
        // Aim between the tail and the track just ahead of the nose.
        const mid = route.pointAt(sFront + (inTunnel ? 0 : 3) - L / 2);
        if (inTunnel) {
          route.pointAt(sFront - L - 6, eye);
          eye.y += 3;
        } else eye.set(mid.x + rx * 16, mid.y + 5.2, mid.z + rz * 16);
        look.set(mid.x, mid.y + 1.6, mid.z);
        // The whole train from nose to tail, the wire above it and a bit of track ahead.
        if (inTunnel) train(1.3);
        else {
          train(1.3, WIRE);
          at(sFront + 6, 0, 0);
        }
        break;
      }
      case 'cab': {
        // Just ahead of the windscreen, at the driver's eye height.
        route.pointAt(sFront + 1.3, eye);
        eye.y += 2.5;
        route.pointAt(sFront + 18, look);
        look.y += 2.1;
        // The track ahead, the wire above it and the junction.
        for (const ds of [12, 24]) for (const lat of [-2, 2]) at(sFront + ds, lat, 0);
        at(sFront + 10, 0, inTunnel ? 4.9 : WIRE - 0.2);
        junction();
        break;
      }
      default: {
        const lead = inp.front;
        eye.set(lead.x - fx * 26, lead.y + 52, lead.z - fz * 26);
        look.set(lead.x + fx * 16, lead.y, lead.z + fz * 16);
        // The train with the land around it and a long stretch of track ahead.
        train(4, ROOF, 4);
        for (const ds of [20, 40]) for (const lat of [-4, 4]) at(sFront + ds, lat, 0);
        junction();
        break;
      }
    }

    const lim = LIMITS[mode];
    const fitted = fitShot(
      {
        eye,
        look,
        points: pts,
        fov: lim.fov,
        maxFov: lim.maxFov,
        maxHFov: lim.maxHFov,
        maxDolly: inTunnel && mode !== 'bird' ? Math.min(lim.dolly, TUNNEL_DOLLY) : lim.dolly,
      },
      screen,
    );
    return { ...fitted, look, points: pts };
  }

  update(dt: number, inp: RigInput): void {
    const ideal = this.shot(this.mode, inp);
    this.last = ideal;
    // Smooth relative to the train, so a moving train never drifts out of the picture.
    const lead = inp.front;
    const wantOffset = ideal.eye.clone().sub(lead);
    const wantLook = ideal.look.clone().sub(lead);
    if (this.snap || this.mode === 'cab') {
      this.offset.copy(wantOffset);
      this.lookOffset.copy(wantLook);
      this.snap = false;
      this.camera.fov = ideal.fov;
      this.camera.updateProjectionMatrix();
    } else {
      this.offset.lerp(wantOffset, 1 - Math.pow(inp.inTunnel ? 0.0004 : 0.025, dt));
      this.lookOffset.lerp(wantLook, 1 - Math.pow(0.004, dt));
    }
    this.camera.position.copy(lead).add(this.offset);
    this.camera.lookAt(tmp.copy(lead).add(this.lookOffset));
    if (Math.abs(this.camera.fov - ideal.fov) > 0.01) {
      this.camera.fov += (ideal.fov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
  }
}

const tmp = new Vector3();
