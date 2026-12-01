import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLATFORM_SIDE, SECOND_LAT } from '../src/core/doubleTrack';
import { inRange } from '../src/core/path';
import { Route } from '../src/core/route';
import { ENABLED_WORLDS } from '../src/core/worlds';
import { ROADS, SHOT_AFTER_M, SHOT_AHEAD_M } from '../src/core/crossing';
import { CRUISE_SPEED } from '../src/core/trainSim';
import type { WorldId } from '../src/core/types';
import type { CrossingFocus } from '../src/render/crossingView';
import {
  CAM_MODES,
  CameraRig,
  focusDoors,
  ONE_DOOR_ASPECT,
  type CamMode,
  type DoorFocus,
  type RigInput,
} from '../src/render/cameraRig';
import { fitShot, screenFrame, type PxRect, type ScreenFrame } from '../src/render/framing';
import { SteamTrain } from '../src/render/steamTrain';
import { TrainModel, trainLength, type TrainBase } from '../src/render/train';
import { TRAIN_SETS, type MetroSet, type SteamSet } from '../src/render/trainSets';

/** Width : height of the screens the game must work on, from an upright iPhone to a 32:9 monitor. */
const ASPECTS: [string, number][] = [
  ['9:19.5 iPhone upright', 9 / 19.5],
  ['3:4 iPad upright', 3 / 4],
  ['4:3 iPad', 4 / 3],
  ['iPad Pro 11', 1194 / 834],
  ['16:9', 16 / 9],
  ['19.5:9 iPhone sideways', 19.5 / 9],
  ['21:9', 21 / 9],
  ['32:9', 32 / 9],
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The HUD as laid out by styles.css (sizes follow the shorter screen side),
 * so the test knows which parts of the screen the buttons cover.
 */
function hudRects(
  width: number,
  height: number,
  junction: boolean,
  safe = { left: 0, right: 0, top: 0, bottom: 0 },
  door = false,
): PxRect[] {
  const vmin = Math.min(width, height) / 100;
  const edge = clamp(2.2 * vmin, 12, 18);
  const stop = clamp(17.5 * vmin, 64, 132);
  const cam = clamp(11 * vmin, 46, 82);
  const horn = clamp(14 * vmin, 56, 104);
  const gap = clamp(1.8 * vmin, 10, 16);
  const camGap = clamp(1.6 * vmin, 8, 12);
  const world = clamp(7.4 * vmin, 28, 56);
  const worldGap = clamp(1 * vmin, 4, 8);
  const trainBtn = clamp(10 * vmin, 52, 76);
  const jn = clamp(22 * vmin, 88, 168);
  const cols = width < height ? 4 : 8;
  const rows = 8 / cols;
  const L = edge + safe.left;
  const R = width - edge - safe.right;
  const T = edge + safe.top;
  const B = height - edge - safe.bottom;
  const rects: PxRect[] = [
    { left: L, right: L + stop, top: B - stop, bottom: B },
    width < height
      ? {
          left: L + (stop - horn) / 2,
          right: L + (stop + horn) / 2,
          top: B - stop - gap - horn,
          bottom: B - stop - gap,
        }
      : { left: L + stop + gap, right: L + stop + gap + horn, top: B - horn, bottom: B },
    { left: R - 4 * cam - 3 * camGap, right: R, top: B - cam, bottom: B },
    { left: L, right: L + cols * world + (cols - 1) * worldGap, top: T, bottom: T + rows * world + worldGap },
    {
      left: width - 120 - safe.right - trainBtn,
      right: width - 120 - safe.right,
      top: T,
      bottom: T + trainBtn,
    },
  ];
  if (junction) {
    const top = height / 2 - jn * 0.6;
    rects.push({ left: L, right: L + jn, top, bottom: top + jn + 10, soft: true });
    rects.push({ left: R - jn, right: R, top, bottom: top + jn + 10, soft: true });
  }
  if (door) {
    // The station door button: between the stop and camera buttons, above the camera row on an upright screen.
    const camsW = 4 * cam + 3 * camGap;
    const leftGroup = stop + gap + horn;
    const upright = width < height;
    const room = R - camsW - (L + leftGroup) - 2 * gap;
    const size = upright ? clamp(26 * vmin, 92, 190) : clamp(Math.min(26 * vmin, room), 92, 190);
    const mid = upright ? width / 2 : (L + leftGroup + R - camsW) / 2;
    const bottom = upright ? B - cam - 2 * gap : B;
    rects.push({ left: mid - size / 2, right: mid + size / 2, top: bottom - size, bottom });
  }
  return rects;
}

function hud(
  width: number,
  height: number,
  junction: boolean,
  safe = { left: 0, right: 0, top: 0, bottom: 0 },
  door = false,
) {
  return screenFrame(width, height, safe, hudRects(width, height, junction, safe, door));
}

/** Screen size in CSS pixels for an aspect ratio, with the shorter side `short` pixels. */
const sizeFor = (aspect: number, short: number): [number, number] =>
  aspect < 1 ? [short, short / aspect] : [short * aspect, short];

/** Ride along a seeded route through straights, curves, tunnels and junctions. */
function ride(seed: number, cars: number, visit: (inp: RigInput) => void): void {
  const route = new Route({
    seed,
    startWorld: 'meadow',
    worlds: ENABLED_WORLDS,
    isVisited: () => false,
    stations: true,
  });
  const L = trainLength(cars);
  const tunnelAt = (s: number) => {
    const { piece, local } = route.locate(s);
    return inRange(piece.tunnel, local, 1);
  };
  for (let s = 40; s < 1500; s += 9) {
    route.update(s);
    // Alternate branches so the ride visits other worlds (tunnels, viaducts, harbour...).
    if (route.junctionsPassed % 2 === 1 && route.candidates?.turn) route.setChoice('turn');
    const j = route.junctionS;
    const c = route.candidates;
    visit({
      route,
      sFront: s,
      trainLength: L,
      inTunnel: tunnelAt(s - 2) || tunnelAt(s - L),
      front: route.pointAt(s - 3.1),
      junction:
        j !== null && c?.turn && j - s > 0 && j - s < 78 ? { s: j, branches: [c.straight, c.turn] } : null,
    });
  }
}

const RIDES: [number, number][] = [
  [11, 3],
  [4242, 5],
];

/** Check every required point with three.js' own projection. */
function offenders(screen: ScreenFrame, shot: ReturnType<CameraRig['shot']>): string[] {
  const rects = screen.blocked.filter((r) => !(shot.softIgnored && r.soft));
  const cam = new PerspectiveCamera(shot.fov, screen.aspect, 0.3, 2000);
  cam.position.copy(shot.eye);
  cam.lookAt(shot.look);
  cam.updateMatrixWorld();
  const m = screen.margin;
  const bad: string[] = [];
  const eps = 1e-3;
  for (const p of shot.points) {
    const v = p.clone().project(cam);
    const inside =
      v.z < 1 &&
      v.x >= -1 + m.left - eps &&
      v.x <= 1 - m.right + eps &&
      v.y >= -1 + m.bottom - eps &&
      v.y <= 1 - m.top + eps &&
      !rects.some((r) => v.x > r.x0 + eps && v.x < r.x1 - eps && v.y > r.y0 + eps && v.y < r.y1 - eps);
    if (!inside) bad.push(`(${v.x.toFixed(2)}, ${v.y.toFixed(2)})`);
  }
  return bad;
}

describe('fitShot', () => {
  const spec = (points: Vector3[]) => ({
    eye: new Vector3(0, 0, 0),
    look: new Vector3(0, 0, -10),
    points,
    fov: 50,
    maxFov: 70,
    maxHFov: 100,
    maxDolly: 30,
  });
  const plain = (aspect: number): ScreenFrame => ({
    aspect,
    margin: { left: 0, right: 0, top: 0, bottom: 0 },
    blocked: [],
  });

  it('keeps the preferred field of view when everything already fits', () => {
    const shot = fitShot(spec([new Vector3(1, 1, -10)]), plain(1.5));
    expect(shot).toMatchObject({ fov: 50, dolly: 0, fits: true });
  });

  it('widens the view just enough for a point near the edge', () => {
    const shot = fitShot(spec([new Vector3(0, 5, -10)]), plain(1.5));
    // tan(fov/2) = 0.5 exactly.
    expect(shot.fov).toBeCloseTo((2 * Math.atan(0.5) * 180) / Math.PI, 2);
    expect(shot.dolly).toBe(0);
  });

  it('backs away along the view axis when the widest view is not enough', () => {
    const shot = fitShot(spec([new Vector3(9, 0, -10)]), plain(0.5));
    expect(shot.fov).toBeCloseTo(70, 3);
    expect(shot.dolly).toBeGreaterThan(0);
    expect(shot.eye.z).toBeCloseTo(shot.dolly, 5);
    expect(shot.fits).toBe(true);
  });

  it('caps the horizontal view on very wide screens', () => {
    const shot = fitShot(spec([new Vector3(0, 0, -10)]), plain(32 / 9));
    const hfov = (2 * Math.atan(Math.tan((shot.fov * Math.PI) / 360) * (32 / 9)) * 180) / Math.PI;
    expect(hfov).toBeLessThanOrEqual(100.001);
  });

  it('reports when even the furthest camera cannot show a point', () => {
    const shot = fitShot({ ...spec([new Vector3(500, 0, -10)]), maxDolly: 5 }, plain(1));
    expect(shot.fits).toBe(false);
  });

  it('keeps points out from under the buttons', () => {
    const screen: ScreenFrame = { ...plain(1), blocked: [{ x0: 0.3, y0: -1, x1: 1, y1: -0.3 }] };
    const p = new Vector3(4, -4, -10);
    const shot = fitShot(spec([p]), screen);
    expect(shot.fits).toBe(true);
    expect(offenders(screen, { ...shot, look: new Vector3(0, 0, -10), points: [p] })).toEqual([]);
  });

  it('lets a soft button cover a point only when there is no other way', () => {
    const screen: ScreenFrame = {
      ...plain(1),
      blocked: [{ x0: -0.2, y0: -0.2, x1: 0.2, y1: 0.2, soft: true }],
    };
    const shot = fitShot(spec([new Vector3(0.5, 0, -10)]), screen);
    expect(shot).toMatchObject({ fits: true, softIgnored: true });
  });
});

describe('camera views on any screen', () => {
  const rig = new CameraRig(new PerspectiveCamera());

  it('rides through tunnels, curves and junctions', () => {
    let n = 0;
    let tunnels = 0;
    let junctions = 0;
    for (const [seed, cars] of RIDES)
      ride(seed, cars, (inp) => {
        n++;
        if (inp.inTunnel) tunnels++;
        if (inp.junction) junctions++;
      });
    expect(n).toBeGreaterThan(300);
    expect(tunnels).toBeGreaterThan(0);
    expect(junctions).toBeGreaterThan(20);
  });

  for (const [name, aspect] of ASPECTS) {
    for (const short of [375, 834]) {
      it(`${name}, shorter side ${short} px: train, track ahead and junction always in the picture`, () => {
        const [w, h] = sizeFor(aspect, short);
        const screens = [hud(w, h, false), hud(w, h, true)] as const;
        const failures: string[] = [];
        let checked = 0;
        for (const [seed, cars] of RIDES)
          ride(seed, cars, (inp) => {
            if (inp.inTunnel) return;
            const screen = inp.junction ? screens[1] : screens[0];
            for (const mode of CAM_MODES) {
              const shot = rig.shot(mode, inp, screen);
              const bad = offenders(screen, shot);
              checked++;
              if (!shot.fits || bad.length)
                failures.push(`${mode} at s=${inp.sFront.toFixed(0)}: fits=${shot.fits} ${bad.join(' ')}`);
            }
          });
        expect(checked).toBeGreaterThan(1000);
        expect(failures.slice(0, 8)).toEqual([]);
      });
    }
  }

  it('keeps the train in the picture inside tunnels too', () => {
    for (const [, aspect] of ASPECTS) {
      const [w, h] = sizeFor(aspect, 393);
      const screen = hud(w, h, false);
      for (const [seed, cars] of RIDES)
        ride(seed, cars, (inp) => {
          if (!inp.inTunnel) return;
          for (const mode of ['chase', 'side', 'bird'] as const) {
            const shot = rig.shot(mode, inp, screen);
            // The camera cannot back into the tunnel wall, but the train itself must show.
            const cam = new PerspectiveCamera(shot.fov, aspect, 0.3, 2000);
            cam.position.copy(shot.eye);
            cam.lookAt(shot.look);
            cam.updateMatrixWorld();
            const mid = inp.route.pointAt(inp.sFront - inp.trainLength / 2).setY(inp.front.y + 1.5);
            const v = mid.project(cam);
            expect(Math.abs(v.x)).toBeLessThan(1);
            expect(Math.abs(v.y)).toBeLessThan(1);
          }
        });
    }
  });

  it('looks the same on an iPad as before: no zoom and no dolly on the straight start', () => {
    ride(11, 3, (inp) => {
      if (inp.sFront !== 40) return;
      for (const [w, h] of [
        [1194, 834],
        [1024, 768],
      ] as const) {
        const shot = rig.shot('chase', inp, hud(w, h, false));
        expect(shot.fov).toBeCloseTo(56, 5);
        expect(shot.dolly).toBe(0);
      }
    });
  });

  it('depends on the shape of the screen and its buttons, never on its resolution', () => {
    const rects: PxRect[] = [{ left: 12, top: 700, right: 80, bottom: 790 }];
    const safe = { left: 0, right: 0, top: 59, bottom: 34 };
    const x2 = (r: PxRect): PxRect => ({
      left: r.left * 2,
      top: r.top * 2,
      right: r.right * 2,
      bottom: r.bottom * 2,
    });
    const a = screenFrame(393, 852, safe, rects);
    const b = screenFrame(786, 1704, { left: 0, right: 0, top: 118, bottom: 68 }, rects.map(x2), 16);
    ride(11, 3, (inp) => {
      if (inp.sFront > 200) return;
      for (const mode of CAM_MODES as readonly CamMode[]) {
        const sa = rig.shot(mode, inp, a);
        const sb = rig.shot(mode, inp, b);
        expect(sb.fov).toBeCloseTo(sa.fov, 6);
        expect(sb.eye.distanceTo(sa.eye)).toBeLessThan(1e-6);
      }
    });
  });
});

/** One train of every kind: metro with 3 and 4 cars, steam trains with a tender, a tank engine, 3 coaches. */
const TRAINS: TrainBase[] = ['green', 'blue', 'steam-green', 'steam-blue', 'steam-black'].map((id) => {
  const set = TRAIN_SETS.find((t) => t.id === id)!;
  return set.kind === 'steam' ? new SteamTrain(set as SteamSet) : new TrainModel(set as MetroSet);
});

/** Every station on a seeded ride, with the train standing at it as the game stops it. */
function stations(seed: number, train: TrainBase, visit: (inp: RigInput, d: DoorFocus) => void): number {
  const route = new Route({
    seed,
    startWorld: 'meadow',
    worlds: ENABLED_WORLDS,
    isVisited: () => false,
    stations: true,
  });
  const L = train.length;
  let seen = -1;
  let n = 0;
  for (let s = 40; s < 2500; s += 5) {
    route.update(s);
    if (route.junctionsPassed % 2 === 1 && route.candidates?.turn) route.setChoice('turn');
    const stop = route.nextStop(s - L / 2);
    if (!stop || stop.kind !== 'station' || stop.pieceId === seen) continue;
    const sFront = stop.s + L / 2;
    if (sFront > s + 60) continue;
    seen = stop.pieceId;
    // The platform is on the side away from the second track (as buildStation puts it).
    const doors: DoorFocus = {
      side: PLATFORM_SIDE,
      s: train.doorS(sFront),
      mid: sFront - L / 2,
      ...train.doorFrame,
    };
    const inp: RigInput = {
      route,
      sFront,
      trainLength: L,
      inTunnel: false,
      front: route.pointAt(sFront - 3.1),
      junction: null,
      doors,
    };
    visit(inp, doors);
    n++;
  }
  return n;
}

/**
 * Run the rig like the game does and return how far the camera is from where
 * the view wants it. It also checks that the camera never flies through the train.
 */
function settle(r: CameraRig, inp: RigInput, seconds: number, move = 0): number {
  const cam = r.camera;
  let s = inp.sFront;
  for (let t = 0; t < seconds; t += DT_CAM) {
    s += move * DT_CAM;
    inp.sFront = s;
    inp.front = inp.route.pointAt(s - 3.1);
    r.update(DT_CAM, inp);
    expect(
      insideTrain(inp, cam.position),
      `camera inside the train at t=${t.toFixed(2)} ${r.showing} ${JSON.stringify(rel(inp, cam.position))}`,
    ).toBe(false);
  }
  return cam.position.distanceTo(r.last!.eye) + Math.abs(cam.fov - r.last!.fov) * 0.01;
}

function rel(inp: RigInput, p: Vector3) {
  const base = inp.route.pointAt(inp.sFront - inp.trainLength / 2);
  const h = inp.route.headingAt(inp.sFront - inp.trainLength / 2);
  const dx = p.x - base.x;
  const dz = p.z - base.z;
  return [dx * Math.cos(h) + dz * Math.sin(h), -dx * Math.sin(h) + dz * Math.cos(h), p.y - base.y].map(
    (v) => +v.toFixed(2),
  );
}

/** Is `p` inside the train's box (with the camera's near plane as a margin)? */
function insideTrain(inp: RigInput, p: Vector3): boolean {
  const { route, sFront, trainLength: L } = inp;
  const base = route.pointAt(sFront - L / 2);
  const h = route.headingAt(sFront - L / 2);
  const dx = p.x - base.x;
  const dz = p.z - base.z;
  const along = dx * Math.cos(h) + dz * Math.sin(h);
  const lat = -dx * Math.sin(h) + dz * Math.cos(h);
  return Math.abs(along) < L / 2 + 0.3 && Math.abs(lat) < 1.25 + 0.3 && p.y - base.y < 3.9 + 0.3;
}
const DT_CAM = 1 / 60;

describe('close-up of the doors at a station', () => {
  const rig = new CameraRig(new PerspectiveCamera());

  it('picks the doors nearest the middle of the train: one on an upright phone, two otherwise', () => {
    const d: DoorFocus = {
      side: 1,
      s: [98.35, 95.45, 91.7, 88.8, 85.05, 82.15],
      mid: 90.25,
      halfWidth: 0.62,
      bottom: 1.08,
      top: 3.03,
      carHalf: 1.25,
    };
    expect(focusDoors(d, 9 / 19.5)).toEqual([91.7]);
    expect(focusDoors(d, ONE_DOOR_ASPECT - 0.01)).toHaveLength(1);
    expect(focusDoors(d, 4 / 3).sort()).toEqual([88.8, 91.7]);
  });

  for (const [name, aspect] of ASPECTS) {
    for (const short of [375, 834]) {
      it(`${name}, shorter side ${short} px: doors in the picture, none under a button`, () => {
        const [w, h] = sizeFor(aspect, short);
        // With and without the junction buttons, and with a notch and home bar.
        const safe =
          aspect < 1
            ? { left: 0, right: 0, top: 59, bottom: 34 }
            : { left: 59, right: 59, top: 0, bottom: 21 };
        const screens = [hud(w, h, false, undefined, true), hud(w, h, true, safe, true)];
        const failures: string[] = [];
        let checked = 0;
        for (const train of TRAINS)
          stations(11, train, (inp, d) => {
            for (const screen of screens) {
              const shot = rig.shot('doors', inp, screen);
              const bad = offenders(screen, shot);
              checked++;
              // Every doorway in the shot: both edges, top and bottom, and the people's heads in front.
              expect(shot.points.length).toBe(focusDoors(d, screen.aspect).length * 5);
              if (!shot.fits || bad.length)
                failures.push(
                  `${train.set.id} s=${inp.sFront.toFixed(0)}: fits=${shot.fits} ${bad.join(' ')}`,
                );
              // Out on the platform side, inside the strip kept free of scenery, under the roof's edge.
              const base = inp.route.pointAt(d.mid);
              const lateral =
                (shot.eye.x - base.x) * -Math.sin(inp.route.headingAt(d.mid)) +
                (shot.eye.z - base.z) * Math.cos(inp.route.headingAt(d.mid));
              expect(lateral * d.side).toBeGreaterThan(9);
              expect(lateral * d.side).toBeLessThan(15.5);
              expect(shot.eye.y - base.y).toBeLessThan(4.6);
              // The second track lies on the far side of our train: a train coming the other
              // way passes behind ours and never between the camera and the doors.
              expect(Math.sign(SECOND_LAT)).toBe(-Math.sign(lateral));
            }
          });
        expect(checked).toBeGreaterThan(20);
        expect(failures.slice(0, 8)).toEqual([]);
      });
    }
  }

  it('the door button fits the screen, clear of the other buttons, on phones and tablets', () => {
    const sizes: [number, number][] = [
      [393, 852],
      [852, 393],
      [393, 659],
      [375, 667],
      [667, 375],
      [834, 1194],
      [1194, 834],
      [1024, 768],
      [768, 1024],
    ];
    for (const [w, h] of sizes)
      for (const safe of [
        { left: 0, right: 0, top: 0, bottom: 0 },
        w < h ? { left: 0, right: 0, top: 59, bottom: 34 } : { left: 59, right: 59, top: 0, bottom: 21 },
      ]) {
        const rects = hudRects(w, h, true, safe, true);
        const door = rects.at(-1)!;
        const label = `${w}x${h}`;
        expect(door.right - door.left, label).toBeGreaterThanOrEqual(92);
        expect(door.left, label).toBeGreaterThanOrEqual(safe.left);
        expect(door.right, label).toBeLessThanOrEqual(w - safe.right);
        expect(door.top, label).toBeGreaterThanOrEqual(safe.top);
        expect(door.bottom, label).toBeLessThanOrEqual(h - safe.bottom);
        for (const r of rects.slice(0, -1)) {
          const overlap =
            Math.min(r.right, door.right) - Math.max(r.left, door.left) > 0 &&
            Math.min(r.bottom, door.bottom) - Math.max(r.top, door.top) > 0;
          expect(overlap, `${label}: door button overlaps ${JSON.stringify(r)}`).toBe(false);
        }
      }
  });

  for (const mode of CAM_MODES) {
    it(`${mode}: turns to the doors after stopping and glides back to ${mode} when leaving`, () => {
      const [w, h] = sizeFor(1194 / 834, 834);
      const r = new CameraRig(new PerspectiveCamera(56, w / h, 0.3, 1200));
      r.screen = hud(w, h, false, undefined, true);
      let done = false;
      stations(4242, TRAINS[0]!, (inp) => {
        if (done) return;
        done = true;
        r.setMode(mode);
        const doors = inp.doors!;
        // Riding in: the picked view.
        inp.doors = null;
        expect(settle(r, inp, 3)).toBeLessThan(0.05);
        expect(r.showing).toBe(mode);
        const before = r.camera.position.clone();
        // Standing at the platform: a smooth turn to the doors, not a jump.
        inp.doors = doors;
        r.update(DT_CAM, inp);
        expect(r.camera.position.distanceTo(before)).toBeLessThan(1.5);
        expect(r.showing).toBe('doors');
        expect(settle(r, inp, 4)).toBeLessThan(0.05);
        expect(r.mode).toBe(mode);
        // Leaving: back to the view picked before the station, also smoothly.
        inp.doors = null;
        const atDoors = r.camera.position.clone();
        r.update(DT_CAM, inp);
        expect(r.camera.position.distanceTo(atDoors)).toBeLessThan(1.5);
        expect(r.showing).toBe(mode);
        expect(settle(r, inp, 5, 6)).toBeLessThan(0.3);
      });
      expect(done).toBe(true);
    });
  }

  it('a view picked during the station takes over when the train leaves', () => {
    const [w, h] = sizeFor(9 / 19.5, 393);
    const r = new CameraRig(new PerspectiveCamera(56, w / h, 0.3, 1200));
    r.screen = hud(w, h, false, undefined, true);
    let done = false;
    stations(11, TRAINS[2]!, (inp) => {
      if (done) return;
      done = true;
      const doors = inp.doors!;
      inp.doors = null;
      settle(r, inp, 3);
      inp.doors = doors;
      settle(r, inp, 2);
      const atDoors = r.camera.position.clone();
      // The child taps the cab view while the doors are open: the doors stay in the picture...
      r.setMode('cab');
      r.update(DT_CAM, inp);
      expect(r.showing).toBe('doors');
      expect(r.camera.position.distanceTo(atDoors)).toBeLessThan(0.1);
      // ...and once the train leaves the camera glides into the cab, then rides with it.
      inp.doors = null;
      r.update(DT_CAM, inp);
      expect(r.camera.position.distanceTo(atDoors)).toBeLessThan(1.5);
      expect(settle(r, inp, 5, 6)).toBeLessThan(0.01);
      expect(r.showing).toBe('cab');
    });
    expect(done).toBe(true);
  });
});

/** Every level crossing on a seeded ride, with what the camera needs to frame it and its route distance. */
function crossings(
  seed: number,
  world: WorldId,
  visit: (route: Route, focus: CrossingFocus, at: number) => void,
): number {
  const route = new Route({
    seed,
    startWorld: world,
    worlds: ENABLED_WORLDS,
    isVisited: () => false,
    stations: true,
  });
  let n = 0;
  for (let s = 40; s < 6000; s += 5) {
    const p = route.update(s);
    if (p?.crossingS === undefined) continue;
    const road = ROADS[p.spec.road!];
    const focus: CrossingFocus = {
      centre: p.path.pointAt(p.crossingS),
      heading: p.path.headingAt(p.crossingS),
      halfWidth: road.halfWidth,
      lane: road.lane,
    };
    visit(route, focus, p.s0 + p.crossingS);
    n++;
  }
  return n;
}

describe('the view of a level crossing', () => {
  const rig = new CameraRig(new PerspectiveCamera());

  for (const [name, aspect] of ASPECTS) {
    for (const short of [375, 834]) {
      it(`${name}, shorter side ${short} px: signals, cars and the line in the picture, none under a button`, () => {
        const [w, h] = sizeFor(aspect, short);
        const safe =
          aspect < 1
            ? { left: 0, right: 0, top: 59, bottom: 34 }
            : { left: 59, right: 59, top: 0, bottom: 21 };
        const screens = [hud(w, h, false), hud(w, h, false, safe)];
        const failures: string[] = [];
        let checked = 0;
        for (const world of ['city', 'meadow', 'harbor'] as const)
          crossings(11, world, (route, focus, at) => {
            const inp: RigInput = {
              route,
              sFront: at - 40,
              trainLength: 26,
              inTunnel: false,
              front: route.pointAt(at - 43),
              junction: null,
              crossing: focus,
            };
            for (const screen of screens) {
              const shot = rig.shot('crossing', inp, screen);
              checked++;
              // Both signals (foot and top), a waiting car on each side, both tracks the train comes along.
              expect(shot.points).toHaveLength(9);
              const bad = offenders(screen, shot);
              if (!shot.fits || bad.length)
                failures.push(`${world} at=${at.toFixed(0)}: fits=${shot.fits} ${bad.join(' ')}`);
              // Beside the road on our side, away from the second track, never far up.
              const c = focus.centre;
              const lateral =
                (shot.eye.x - c.x) * -Math.sin(focus.heading) + (shot.eye.z - c.z) * Math.cos(focus.heading);
              expect(Math.sign(lateral)).toBe(-Math.sign(SECOND_LAT));
              expect(shot.eye.y - c.y).toBeLessThan(30);
            }
          });
        expect(checked).toBeGreaterThan(10);
        expect(failures.slice(0, 8)).toEqual([]);
      });
    }
  }

  /**
   * Ride over the first crossing of a seeded ride at the cruising speed, as the
   * game turns the view: on while the front is from `SHOT_AHEAD_M` before the
   * crossing to `SHOT_AFTER_M` past the last car. `during` runs every frame.
   */
  function rideOver(
    r: CameraRig,
    train: TrainBase,
    during: (inp: RigInput, phase: 'before' | 'shot' | 'after', t: number) => void,
  ): void {
    let done = false;
    crossings(4242, 'city', (route, focus, at) => {
      if (done) return;
      done = true;
      const L = train.length;
      const inp: RigInput = {
        route,
        sFront: at - SHOT_AHEAD_M - 40,
        trainLength: L,
        inTunnel: false,
        front: route.pointAt(at - SHOT_AHEAD_M - 43.1),
        junction: null,
        crossing: null,
      };
      for (let t = 0; inp.sFront < at + L + SHOT_AFTER_M + 60; t += DT_CAM) {
        inp.sFront += CRUISE_SPEED * DT_CAM;
        inp.front = route.pointAt(inp.sFront - 3.1);
        const on = inp.sFront >= at - SHOT_AHEAD_M && inp.sFront <= at + L + SHOT_AFTER_M;
        inp.crossing = on ? focus : null;
        r.update(DT_CAM, inp);
        during(inp, on ? 'shot' : inp.sFront < at ? 'before' : 'after', t);
      }
    });
    expect(done).toBe(true);
  }

  for (const mode of CAM_MODES)
    for (const train of [TRAINS[0]!, TRAINS[4]!])
      it(`${mode}, ${train.set.id}: flies to the crossing, watches the train come, and returns to ${mode} over the train`, () => {
        const [w, h] = sizeFor(1194 / 834, 834);
        const r = new CameraRig(new PerspectiveCamera(56, w / h, 0.3, 1200));
        r.screen = hud(w, h, false);
        r.setMode(mode);
        const prev = new Vector3();
        let last: 'before' | 'shot' | 'after' = 'before';
        let stillFrames = 0;
        let shotFrames = 0;
        let fastest = 0;
        let backAt = -1;
        let settled = Infinity;
        rideOver(r, train, (inp, phase, t) => {
          const cam = r.camera.position;
          if (t > 0.5) {
            // Never a jump: the flight is quick, but eased and continuous.
            const speed = cam.distanceTo(prev) / DT_CAM;
            fastest = Math.max(fastest, speed);
            expect(speed, `${phase} t=${t.toFixed(2)}`).toBeLessThan(120);
            expect(insideTrain(inp, cam), `inside the train at t=${t.toFixed(2)} (${phase})`).toBe(false);
          }
          if (phase === 'shot') {
            shotFrames++;
            expect(r.showing).toBe('crossing');
            // Once there, the camera stands still beside the road while the train comes.
            if (cam.distanceTo(prev) < 1e-6) stillFrames++;
          } else expect(r.showing).toBe(mode);
          if (last === 'shot' && phase === 'after') backAt = t;
          if (phase === 'after' && backAt >= 0 && t > backAt + 3.5)
            settled = Math.min(
              settled,
              cam.distanceTo(r.last!.eye) + Math.abs(r.camera.fov - r.last!.fov) * 0.01,
            );
          last = phase;
          prev.copy(cam);
        });
        // Most of the shot is a still view; the flight there and back is quick.
        expect(stillFrames / shotFrames).toBeGreaterThan(0.6);
        expect(fastest).toBeGreaterThan(15);
        // Back on the view picked before the crossing.
        expect(r.mode).toBe(mode);
        expect(backAt).toBeGreaterThan(0);
        expect(settled).toBeLessThan(0.5);
      });

  it('a view picked while the crossing is shown takes over once the train has passed', () => {
    const [w, h] = sizeFor(9 / 19.5, 393);
    const r = new CameraRig(new PerspectiveCamera(56, w / h, 0.3, 1200));
    r.screen = hud(w, h, false);
    let picked = false;
    let afterShot = '';
    rideOver(r, TRAINS[2]!, (_inp, phase) => {
      if (phase === 'shot' && !picked && r.showing === 'crossing') {
        picked = true;
        r.setMode('side');
      }
      if (phase === 'shot') expect(r.showing).toBe('crossing');
      if (phase === 'after') afterShot = r.showing;
    });
    expect(picked).toBe(true);
    expect(afterShot).toBe('side');
  });
});
