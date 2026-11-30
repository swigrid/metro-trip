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
  /** At a station: the doors on the platform side. While set, the camera shows them close up. */
  doors?: DoorFocus | null;
}

/** The train's doorways at a station, for the close-up of the doors. */
export interface DoorFocus {
  /** Side of the platform: 1 = right of travel, -1 = left. */
  side: 1 | -1;
  /** Route distances of every doorway on the train (front to back). */
  s: readonly number[];
  /** Route distance of the middle of the train (the platform's centre). */
  mid: number;
  /** Half the doorway's width, its bottom and top above the formation and half the car's width. */
  halfWidth: number;
  bottom: number;
  top: number;
  carHalf: number;
}

/** Screens narrower than this show one door up close, wider ones two. */
export const ONE_DOOR_ASPECT = 0.9;

/** The doorways the close-up shows: those nearest the middle of the train, two on a wide screen. */
export function focusDoors(d: DoorFocus, aspect: number): number[] {
  const n = aspect < ONE_DOOR_ASPECT ? 1 : 2;
  return [...d.s].sort((a, b) => Math.abs(a - d.mid) - Math.abs(b - d.mid)).slice(0, n);
}

/** Every camera view: the four the child picks and the close-up of the doors at a station. */
export type ShotMode = CamMode | 'doors';

/** Field-of-view limits and how far each view may back away to fit everything. */
const LIMITS: Record<ShotMode, { fov: number; maxFov: number; maxHFov: number; dolly: number }> = {
  chase: { fov: 56, maxFov: 72, maxHFov: 95, dolly: 22 },
  side: { fov: 56, maxFov: 66, maxHFov: 95, dolly: 64 },
  cab: { fov: 64, maxFov: 90, maxHFov: 120, dolly: 0 },
  bird: { fov: 56, maxFov: 62, maxHFov: 95, dolly: 110 },
  // Scenery is kept away from the platform, so the camera may back off a little there.
  doors: { fov: 50, maxFov: 78, maxHFov: 100, dolly: 4 },
};
/**
 * The close-up of the doors: the camera stands behind the platform's railing
 * (where scenery is kept away), `DOOR_CAM.out` metres from the track, square
 * to the doors and `DOOR_CAM.up` metres high: above the passengers' heads and
 * the railing, below the platform roof. Square on, the roof column in the
 * middle of the platform falls between the doors instead of in front of one.
 */
export const DOOR_CAM = { back: 0, out: 11, up: 3.4 };
/** Seconds the camera takes to glide to the doors and back. */
export const GLIDE_S = 1.8;
/** Extra height when the glide crosses over the train to the other side (metres). */
const GLIDE_LIFT = 2.2;

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** A glide in progress: where it started (relative to the train) and how far it has come (0..1). */
interface Glide {
  t: number;
  eye: Vector3;
  look: Vector3;
  fov: number;
}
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
  /** The view the child picked. A station's close-up of the doors only covers it for a while. */
  mode: CamMode = 'chase';
  /** Shape of the screen and where the buttons are; set by the game on resize. */
  screen: ScreenFrame = NO_HUD;
  private readonly offset = new Vector3(-30, 25, -30);
  private readonly lookOffset = new Vector3();
  private snap = true;
  /** Showing the doors at a station. */
  private focused = false;
  /** Gliding to or from the doors (cab view follows the train exactly only once it is back). */
  private glide: Glide | null = null;
  /** Last ideal shot (debugging and tests). */
  last: IdealShot | null = null;
  /** The view shown last: the picked one or the doors. */
  showing: ShotMode = 'chase';

  constructor(readonly camera: PerspectiveCamera) {}

  setMode(m: CamMode): void {
    if (m === this.mode) return;
    this.mode = m;
    // Cab view is attached to the train; the others glide to their new spot. At a
    // station the doors stay in the picture and the new view comes after it.
    if (m === 'cab' && !this.focused && !this.glide) this.snap = true;
  }

  /** The ideal camera for a view: designed position, required points and the fitted shot. */
  shot(mode: ShotMode, inp: RigInput, screen: ScreenFrame = this.screen): IdealShot {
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
      case 'doors': {
        const d = inp.doors;
        if (!d) return this.shot(this.mode, inp, screen);
        const doors = focusDoors(d, screen.aspect);
        const s0 = Math.min(...doors);
        const s1 = Math.max(...doors);
        const sm = (s0 + s1) / 2;
        const side = d.side;
        const place = (out: Vector3, s: number, lat: number, h: number) => {
          route.pointAt(s, out);
          const hd = route.headingAt(s);
          out.x += -Math.sin(hd) * lat;
          out.z += Math.cos(hd) * lat;
          out.y += h;
        };
        place(eye, sm - DOOR_CAM.back, side * DOOR_CAM.out, DOOR_CAM.up);
        // Aim low, so the doors stand in the upper part of the picture, above the door button.
        place(look, sm + 0.2, side * d.carHalf, d.bottom + 0.15);
        // Each doorway with its open leaves, and the passengers' heads just in front of it.
        for (const s of doors) {
          for (const ds of [-1, 1]) {
            at(s + ds * (d.halfWidth * 2 + 0.15), side * (d.carHalf + 0.05), d.bottom - 0.05);
            at(s + ds * (d.halfWidth * 2 + 0.15), side * (d.carHalf + 0.05), d.top + 0.2);
          }
          at(s, side * (d.carHalf + 0.9), d.bottom + 1.9);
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
    const focus = !!inp.doors;
    if (focus !== this.focused) {
      // Turn to the doors after stopping, and back to the picked view when leaving.
      this.focused = focus;
      if (!this.snap)
        this.glide = {
          t: 0,
          eye: this.offset.clone(),
          look: this.lookOffset.clone(),
          fov: this.camera.fov,
        };
    }
    const mode: ShotMode = focus ? 'doors' : this.mode;
    const ideal = this.shot(mode, inp);
    this.last = ideal;
    this.showing = mode;
    // Smooth relative to the train, so a moving train never drifts out of the picture.
    const lead = inp.front;
    const wantOffset = ideal.eye.clone().sub(lead);
    const wantLook = ideal.look.clone().sub(lead);
    if (this.snap) {
      this.offset.copy(wantOffset);
      this.lookOffset.copy(wantLook);
      this.snap = false;
      this.glide = null;
      this.camera.fov = ideal.fov;
      this.camera.updateProjectionMatrix();
    } else if (this.glide) {
      this.glideTo(dt, inp, this.glide, wantOffset, wantLook, ideal.fov);
      if (this.glide.t >= 1) this.glide = null;
    } else if (mode === 'cab') {
      // The cab view is attached to the train.
      this.offset.copy(wantOffset);
      this.lookOffset.copy(wantLook);
    } else {
      this.offset.lerp(wantOffset, 1 - Math.pow(inp.inTunnel ? 0.0004 : 0.025, dt));
      this.lookOffset.lerp(wantLook, 1 - Math.pow(0.004, dt));
    }
    this.camera.position.copy(lead).add(this.offset);
    this.camera.lookAt(tmp.copy(lead).add(this.lookOffset));
    if (!this.glide && Math.abs(this.camera.fov - ideal.fov) > 0.01) {
      this.camera.fov += (ideal.fov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
  }

  /**
   * One step of the glide to the doors or back: eased in and out, so it starts
   * and ends gently. Sideways it moves first when stepping away from the train
   * and last when stepping in towards it (so it never cuts through a car), and
   * it rises over the roof when it has to cross to the other side.
   */
  private glideTo(dt: number, inp: RigInput, g: Glide, want: Vector3, wantLook: Vector3, fov: number): void {
    g.t = Math.min(1, g.t + dt / GLIDE_S);
    const h = inp.route.headingAt(inp.sFront - 2);
    const rx = -Math.sin(h);
    const rz = Math.cos(h);
    const lat0 = g.eye.x * rx + g.eye.z * rz;
    const lat1 = want.x * rx + want.z * rz;
    // From one side of the train to the other (not from or to the cab, which sits on the track).
    const crossing = lat0 * lat1 < 0 && Math.min(Math.abs(lat0), Math.abs(lat1)) > 1.5;
    const out = crossing || Math.abs(lat1) > Math.abs(lat0);
    const kLat = smooth(out ? clamp01(g.t * 1.6) : clamp01((g.t - 0.35) / 0.65));
    const k = smooth(out ? clamp01((g.t - 0.2) / 0.8) : clamp01(g.t * 1.3));
    // Everything but the sideways part follows one ease...
    this.offset.lerpVectors(g.eye, want, k);
    // ...and the sideways part its own.
    const lat = lat0 + (lat1 - lat0) * kLat - (lat0 + (lat1 - lat0) * k);
    this.offset.x += rx * lat;
    this.offset.z += rz * lat;
    if (crossing) this.offset.y += Math.sin(Math.PI * kLat) * GLIDE_LIFT;
    this.lookOffset.lerpVectors(g.look, wantLook, smooth(clamp01(g.t * 1.25)));
    this.camera.fov = g.fov + (fov - g.fov) * smooth(g.t);
    this.camera.updateProjectionMatrix();
  }
}

const tmp = new Vector3();
