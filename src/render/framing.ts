import { Vector3 } from 'three';

/**
 * Screen-independent camera framing.
 *
 * Every camera view names the world points that must be in the picture (the
 * train, the track ahead, the upcoming junction...). `fitShot` then picks the
 * field of view, and if that is not enough the distance, so all of them fit on
 * a screen of any shape: an iPhone upright or sideways, an iPad, a 32:9 monitor.
 * Only the aspect ratio and the layout of the buttons matter, never the
 * resolution, so a sharper screen shows exactly the same picture.
 */

/** A rectangle on the screen in normalised device coordinates (-1..1, y up). */
export interface ScreenRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Shown only for a moment (junction buttons): kept clear when possible, ignored when not. */
  soft?: boolean;
}

export interface ScreenFrame {
  /** Width / height of the view. */
  aspect: number;
  /** Edges to keep clear (notch, home indicator, a little air), in NDC units (0..2). */
  margin: { left: number; right: number; top: number; bottom: number };
  /** Buttons drawn over the view; required points must not hide behind them. */
  blocked: readonly ScreenRect[];
}

export interface ShotSpec {
  /** Camera position the view is designed around and the point it looks at. */
  eye: Vector3;
  look: Vector3;
  /** World points that must be on screen. */
  points: readonly Vector3[];
  /** Preferred vertical field of view (degrees), used whenever everything fits. */
  fov: number;
  /** Widest vertical and horizontal field of view allowed (degrees). */
  maxFov: number;
  maxHFov: number;
  /** How far the camera may back away along its view axis (metres). */
  maxDolly: number;
}

export interface Shot {
  eye: Vector3;
  /** Vertical field of view in degrees. */
  fov: number;
  /** How far the camera moved back from `spec.eye`. */
  dolly: number;
  /** False when even the widest view could not show every point. */
  fits: boolean;
  /** True when the points could only be fitted by letting soft buttons cover some of them. */
  softIgnored: boolean;
}

export const NO_HUD: ScreenFrame = {
  aspect: 16 / 10,
  margin: { left: 0, right: 0, top: 0, bottom: 0 },
  blocked: [],
};

const DEG = Math.PI / 180;
/** Points closer than this in front of the camera cannot be shown. */
const NEAR = 0.6;
const STEPS = 20;

const fwd = new Vector3();
const right = new Vector3();
const up = new Vector3();
const d = new Vector3();
const WORLD_UP = new Vector3(0, 1, 0);
let cx = new Float64Array(64);
let cy = new Float64Array(64);
let cz = new Float64Array(64);

/** Horizontal field of view (degrees) for a vertical one at this aspect ratio. */
export const horizontalFov = (fov: number, aspect: number): number =>
  (2 * Math.atan(Math.tan((fov * DEG) / 2) * aspect)) / DEG;

/** Would every point project inside the clear part of the screen? */
function fitsAt(
  n: number,
  tanV: number,
  tanH: number,
  dolly: number,
  screen: ScreenFrame,
  rects: readonly ScreenRect[],
): boolean {
  const m = screen.margin;
  const left = -1 + m.left;
  const rightEdge = 1 - m.right;
  const bottom = -1 + m.bottom;
  const top = 1 - m.top;
  for (let i = 0; i < n; i++) {
    const z = cz[i]! + dolly;
    if (z < NEAR) return false;
    const x = cx[i]! / (z * tanH);
    const y = cy[i]! / (z * tanV);
    if (x < left || x > rightEdge || y < bottom || y > top) return false;
    for (const r of rects) if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) return false;
  }
  return true;
}

/**
 * Fit the required points: first by widening the view from the preferred field
 * of view up to the limits, then by backing the camera away along its view axis.
 * Both only move points towards the middle of the screen, so a bisection finds
 * the tightest shot that still fits.
 */
export function fitShot(spec: ShotSpec, screen: ScreenFrame): Shot {
  const n = spec.points.length;
  if (cx.length < n) {
    cx = new Float64Array(n * 2);
    cy = new Float64Array(n * 2);
    cz = new Float64Array(n * 2);
  }
  fwd.copy(spec.look).sub(spec.eye).normalize();
  right.crossVectors(fwd, WORLD_UP).normalize();
  up.crossVectors(right, fwd);
  for (let i = 0; i < n; i++) {
    d.copy(spec.points[i]!).sub(spec.eye);
    cx[i] = d.dot(right);
    cy[i] = d.dot(up);
    cz[i] = d.dot(fwd);
  }
  const eye = spec.eye.clone();
  const back = fwd.clone().negate();
  const first = fitWith(spec, screen, screen.blocked);
  if (first.fits || !screen.blocked.some((r) => r.soft)) return finish(first, eye, back, false);
  const hard = screen.blocked.filter((r) => !r.soft);
  return finish(fitWith(spec, screen, hard), eye, back, true);
}

interface Fit {
  tanV: number;
  dolly: number;
  fits: boolean;
}

function finish(f: Fit, eye: Vector3, back: Vector3, softIgnored: boolean): Shot {
  return {
    eye: eye.addScaledVector(back, f.dolly),
    fov: (2 * Math.atan(f.tanV)) / DEG,
    dolly: f.dolly,
    fits: f.fits,
    softIgnored: softIgnored && f.fits,
  };
}

function fitWith(spec: ShotSpec, screen: ScreenFrame, rects: readonly ScreenRect[]): Fit {
  const n = spec.points.length;
  const aspect = Math.max(0.05, screen.aspect);
  const tanMax = Math.min(Math.tan((spec.maxFov * DEG) / 2), Math.tan((spec.maxHFov * DEG) / 2) / aspect);
  const tanPref = Math.min(Math.tan((spec.fov * DEG) / 2), tanMax);
  const ok = (tanV: number, dolly: number) => fitsAt(n, tanV, tanV * aspect, dolly, screen, rects);

  if (ok(tanPref, 0)) return { tanV: tanPref, dolly: 0, fits: true };
  if (ok(tanMax, 0)) {
    // Narrowest view that still fits: `hi` always fits.
    let lo = tanPref;
    let hi = tanMax;
    for (let i = 0; i < STEPS; i++) {
      const mid = (lo + hi) / 2;
      if (ok(mid, 0)) hi = mid;
      else lo = mid;
    }
    return { tanV: hi, dolly: 0, fits: true };
  }
  if (spec.maxDolly > 0 && ok(tanMax, spec.maxDolly)) {
    let lo = 0;
    let hi = spec.maxDolly;
    for (let i = 0; i < STEPS; i++) {
      const mid = (lo + hi) / 2;
      if (ok(tanMax, mid)) hi = mid;
      else lo = mid;
    }
    return { tanV: tanMax, dolly: hi, fits: true };
  }
  return { tanV: tanMax, dolly: Math.max(0, spec.maxDolly), fits: false };
}

/** A rectangle in CSS pixels (as from getBoundingClientRect). */
export interface PxRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  soft?: boolean;
}

export interface PxInsets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Describe a screen of `width` x `height` CSS pixels with its safe-area insets
 * and the buttons on it. Buttons near an edge are extended to that edge, so a
 * required point never hides in the gap between a button and the edge either.
 */
export function screenFrame(
  width: number,
  height: number,
  safe: PxInsets,
  buttons: readonly PxRect[],
  pad = 8,
): ScreenFrame {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const nx = (px: number) => (px / w) * 2 - 1;
  const ny = (py: number) => 1 - (py / h) * 2;
  const blocked: ScreenRect[] = [];
  for (const b of buttons) {
    if (b.right - b.left < 1 || b.bottom - b.top < 1) continue;
    blocked.push({
      x0: b.left < w * 0.25 ? -1 : nx(b.left - pad),
      x1: b.right > w * 0.75 ? 1 : nx(b.right + pad),
      y0: b.bottom > h * 0.75 ? -1 : ny(b.bottom + pad),
      y1: b.top < h * 0.25 ? 1 : ny(b.top - pad),
      ...(b.soft ? { soft: true } : {}),
    });
  }
  return {
    aspect: w / h,
    margin: {
      left: (2 * (safe.left + pad)) / w,
      right: (2 * (safe.right + pad)) / w,
      top: (2 * (safe.top + pad)) / h,
      bottom: (2 * (safe.bottom + pad)) / h,
    },
    blocked,
  };
}
