export const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);

/** Exact at both ends (t = 0 gives a, t = 1 gives b). */
export const lerp = (a: number, b: number, t: number): number => a * (1 - t) + b * t;

export const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Frame-rate independent exponential approach towards a target. */
export const damp = (current: number, target: number, lambda: number, dt: number): number =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

/** Move `current` towards `target` by at most `maxDelta`. */
export const approach = (current: number, target: number, maxDelta: number): number =>
  Math.abs(target - current) <= maxDelta ? target : current + Math.sign(target - current) * maxDelta;

/** Wrap an angle to (-PI, PI]. */
export const wrapAngle = (a: number): number => {
  const t = (a + Math.PI) % (Math.PI * 2);
  return (t < 0 ? t + Math.PI * 2 : t) - Math.PI;
};

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Pose {
  x: number;
  z: number;
  /** Heading in the XZ plane: direction (cos ang, 0, sin ang). Positive turns right. */
  ang: number;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export const hexToRgb = (hex: number): Rgb => ({
  r: ((hex >> 16) & 255) / 255,
  g: ((hex >> 8) & 255) / 255,
  b: (hex & 255) / 255,
});

export const lerpRgb = (a: Rgb, b: Rgb, t: number): Rgb => ({
  r: lerp(a.r, b.r, t),
  g: lerp(a.g, b.g, t),
  b: lerp(a.b, b.b, t),
});
