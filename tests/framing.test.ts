import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { inRange } from '../src/core/path';
import { Route } from '../src/core/route';
import { ENABLED_WORLDS } from '../src/core/worlds';
import { CAM_MODES, CameraRig, type CamMode, type RigInput } from '../src/render/cameraRig';
import { fitShot, screenFrame, type PxRect, type ScreenFrame } from '../src/render/framing';
import { trainLength } from '../src/render/train';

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
function hud(
  width: number,
  height: number,
  junction: boolean,
  safe = { left: 0, right: 0, top: 0, bottom: 0 },
) {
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
  return screenFrame(width, height, safe, rects);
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
