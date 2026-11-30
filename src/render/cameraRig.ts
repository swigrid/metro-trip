import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import type { Piece } from '../core/path';
import type { Route } from '../core/route';
import { SECOND_LAT, SECOND_SIDE } from '../core/doubleTrack';
import { wrapAngle } from '../core/math';
import { fitShot, NO_HUD, type ScreenFrame, type Shot } from './framing';

export type CamMode = 'chase' | 'side' | 'cab' | 'bird';
export const CAM_MODES: readonly CamMode[] = ['chase', 'side', 'cab', 'bird'];

/** What the camera needs to know about the train and the track this frame. */
export interface RigInput {
  route: Route;
  /** Route distance of the front of the train. */
  sFront: number;
  trainLength: number;
  /**
   * Tunnel shots: the train is in a tunnel, is about to enter one, or the
   * camera behind it has not left it yet. Switching glides (see `update`).
   */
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
/** Seconds the camera takes to glide to the doors and back (the shortest glide). */
export const GLIDE_S = 1.8;
/** A longer glide (into a tunnel, out to a view that backs away from the buttons) averages at most this (m/s). */
const GLIDE_PACE = 15;
/**
 * When the spot a glide heads for jumps by more than this in one frame (the
 * junction buttons came or went), the glide starts afresh from where the
 * camera is, instead of jumping along with it (metres).
 */
const GLIDE_RETARGET = 2;
/** Extra height when the glide crosses over the train to the other side (metres). */
const GLIDE_LIFT = 2.2;

/**
 * How the camera follows its ideal spot relative to the train: a critically
 * damped spring, so it eases in as well as out (an exponential follow starts
 * at full speed, which looks like a jolt when the shot changes, for example
 * when the big junction buttons appear and the camera backs away from them),
 * and never faster than `maxSpeed` (m/s). Inside a tunnel it follows closely,
 * so it never drifts into the walls.
 */
export const FOLLOW = {
  eye: { time: 0.34, maxSpeed: 30 },
  look: { time: 0.22, maxSpeed: 45 },
  tunnel: { time: 0.12, maxSpeed: Infinity },
  /** Right after the child picks another view: there quickly (still eased in and out). */
  picked: { time: 0.2, maxSpeed: Infinity },
} as const;
/** Seconds after the child picked a view during which the camera follows `FOLLOW.picked`. */
const PICKED_S = 1.5;

/**
 * One step of a critically damped spring from `cur` towards `target`
 * (Game Programming Gems 4, "Critically Damped Ease-In/Ease-Out Smoothing"),
 * with the distance it may cover limited to `maxSpeed * time`. Updates `cur` and `vel`.
 */
export function smoothDamp(
  cur: Vector3,
  vel: Vector3,
  target: Vector3,
  time: number,
  maxSpeed: number,
  dt: number,
): void {
  if (dt <= 0) return;
  const omega = 2 / time;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = dampChange.copy(cur).sub(target);
  const maxChange = maxSpeed * time;
  if (change.length() > maxChange) change.setLength(maxChange);
  const goal = dampGoal.copy(cur).sub(change);
  const temp = dampTemp.copy(vel).addScaledVector(change, omega).multiplyScalar(dt);
  vel.addScaledVector(temp, -omega).multiplyScalar(decay);
  const next = dampNext.copy(change).add(temp).multiplyScalar(decay).add(goal);
  // Never overshoot the target.
  if (dampA.copy(target).sub(cur).dot(dampB.copy(next).sub(target)) > 0) {
    next.copy(target);
    vel.set(0, 0, 0);
  }
  cur.copy(next);
}
const dampChange = new Vector3();
const dampGoal = new Vector3();
const dampTemp = new Vector3();
const dampNext = new Vector3();
const dampA = new Vector3();
const dampB = new Vector3();

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** A glide in progress: where it started (relative to the train) and how far it has come (0..1). */
interface Glide {
  t: number;
  eye: Vector3;
  look: Vector3;
  fov: number;
  /**
   * How it moves sideways, decided on its first step and kept: a moving train
   * keeps changing where the camera should end up, and switching the easing
   * halfway would make the camera jump.
   */
  path?: { out: boolean; crossing: boolean; seconds: number; heading: number };
  /** Take longer when the way is long (tunnels, the view backing off the buttons); the doors glide in `GLIDE_S`. */
  paced: boolean;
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
  /** How fast the eye and the aim are moving relative to the train (m/s). */
  private readonly offsetVel = new Vector3();
  private readonly lookVel = new Vector3();
  /** The ideal spot of the last frame (relative to the train). */
  private readonly lastWant = new Vector3();
  /** Seconds left of the quick follow after the child picked a view. */
  private picked = 0;
  private snap = true;
  /** Showing the doors at a station. */
  private focused = false;
  /** Showing the tunnel version of the view. */
  private tunnel = false;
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
    this.picked = PICKED_S;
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
        // Stay on the side away from the second track, so a train coming the other
        // way passes well clear of the camera, and away from the masts beyond it.
        const sCam = sFront - L - (inTunnel ? 8 : 11);
        route.pointAt(sCam, eye);
        const away = -SECOND_SIDE * (inTunnel ? 0.4 : 1.4);
        eye.set(eye.x + rx * away, eye.y + (inTunnel ? 3.6 : 4.7), eye.z + rz * away);
        route.pointAt(sFront + 10, look);
        look.y += 2.4;
        // The train with some landscape beside it, the wire above and the track ahead...
        train(inTunnel ? 1.4 : 2.6);
        at(sFront - 2, 0, inTunnel ? 4.9 : WIRE);
        for (const ds of [15, 30]) for (const lat of [-2.5, 2.5]) at(sFront + ds, lat, 0);
        // ...and further on the second track beside it, where trains come the other way.
        if (!inTunnel) at(sFront + 30, SECOND_LAT, 0);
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
        // The track ahead, the second track beside it, the wire above and the junction.
        for (const ds of [12, 24]) for (const lat of [-2, 2]) at(sFront + ds, lat, 0);
        at(sFront + 24, SECOND_LAT, 0);
        at(sFront + 10, 0, inTunnel ? 4.9 : WIRE - 0.2);
        junction();
        break;
      }
      default: {
        const lead = inp.front;
        eye.set(lead.x - fx * 26, lead.y + 52, lead.z - fz * 26);
        look.set(lead.x + fx * 16, lead.y, lead.z + fz * 16);
        // The train with the land around it and a long stretch of both tracks ahead.
        train(4, ROOF, 4);
        for (const ds of [20, 40]) for (const lat of [-4, 4]) at(sFront + ds, lat, 0);
        for (const ds of [20, 40]) at(sFront + ds, SECOND_LAT + SECOND_SIDE * 2, 0);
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
    const tunnelChanged = inp.inTunnel !== this.tunnel;
    this.tunnel = inp.inTunnel;
    // Turn to the doors after stopping, and back to the picked view when leaving.
    // Into a tunnel and out of it the camera glides too (the side view moves in
    // behind the train before the portal), so it never swings round in a blink.
    if (focus !== this.focused) {
      this.focused = focus;
      if (!this.snap) this.startGlide(false);
    } else if (tunnelChanged && !focus && this.mode !== 'cab' && !this.snap) this.startGlide(true);
    const mode: ShotMode = focus ? 'doors' : this.mode;
    const ideal = this.shot(mode, inp);
    this.last = ideal;
    this.showing = mode;
    // Smooth relative to the train, so a moving train never drifts out of the picture.
    const lead = inp.front;
    const wantOffset = ideal.eye.clone().sub(lead);
    const wantLook = ideal.look.clone().sub(lead);
    this.picked = Math.max(0, this.picked - dt);
    if (this.glide && this.lastWant.distanceTo(wantOffset) > GLIDE_RETARGET)
      this.startGlide(this.glide.paced);
    this.lastWant.copy(wantOffset);
    if (this.snap || this.glide || mode === 'cab') {
      // A glide brings its own easing; the follow starts afresh after it.
      this.offsetVel.set(0, 0, 0);
      this.lookVel.set(0, 0, 0);
    }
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
      const quick = this.picked > 0 ? FOLLOW.picked : inp.inTunnel ? FOLLOW.tunnel : null;
      const eye = quick ?? FOLLOW.eye;
      const look = quick ?? FOLLOW.look;
      smoothDamp(this.offset, this.offsetVel, wantOffset, eye.time, eye.maxSpeed, dt);
      smoothDamp(this.lookOffset, this.lookVel, wantLook, look.time, look.maxSpeed, dt);
    }
    this.camera.position.copy(lead).add(this.offset);
    this.camera.lookAt(tmp.copy(lead).add(this.lookOffset));
    if (!this.glide && Math.abs(this.camera.fov - ideal.fov) > 0.01) {
      this.camera.fov += (ideal.fov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
  }

  /** Glide from where the camera is now to wherever the view wants it. */
  private startGlide(paced: boolean): void {
    this.glide = {
      t: 0,
      eye: this.offset.clone(),
      look: this.lookOffset.clone(),
      fov: this.camera.fov,
      paced,
    };
  }

  /**
   * One step of the glide to the doors or back: eased in and out, so it starts
   * and ends gently. Sideways it moves first when stepping away from the train
   * and last when stepping in towards it (so it never cuts through a car), and
   * it rises over the roof when it has to cross to the other side.
   */
  private glideTo(dt: number, inp: RigInput, g: Glide, want: Vector3, wantLook: Vector3, fov: number): void {
    const h = inp.route.headingAt(inp.sFront - 2);
    const rx = -Math.sin(h);
    const rz = Math.cos(h);
    const lat0 = g.eye.x * rx + g.eye.z * rz;
    const lat1 = want.x * rx + want.z * rz;
    // From one side of the train to the other (not from or to the cab, which sits on the track).
    if (!g.path) {
      const crossing = lat0 * lat1 < 0 && Math.min(Math.abs(lat0), Math.abs(lat1)) > 1.5;
      const seconds = g.paced ? Math.max(GLIDE_S, g.eye.distanceTo(want) / GLIDE_PACE) : GLIDE_S;
      g.path = { crossing, out: crossing || Math.abs(lat1) > Math.abs(lat0), seconds, heading: h };
    }
    const { crossing, out, seconds, heading } = g.path;
    g.t = Math.min(1, g.t + dt / seconds);
    if (g.paced) {
      // On the move (into a tunnel and out): one gentle ease in the train's own frame,
      // so the start turns with the train on a curve and the end meets the view without a dash.
      const turn = -wrapAngle(h - heading);
      const k = smooth(g.t);
      this.offset.lerpVectors(tmp.copy(g.eye).applyAxisAngle(UP, turn), want, k);
      this.lookOffset.lerpVectors(tmp.copy(g.look).applyAxisAngle(UP, turn), wantLook, k);
      this.camera.fov = g.fov + (fov - g.fov) * k;
      this.camera.updateProjectionMatrix();
      return;
    }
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
const UP = new Vector3(0, 1, 0);
