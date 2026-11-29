import { Vector3 } from 'three';
import type { PiecePath } from '../core/path';

/** 2D profile point: [lateral (right is positive), vertical]. */
export type ProfilePoint = readonly [number, number];

export interface SweepOptions {
  s0?: number;
  s1?: number;
  step?: number;
  /** Extra offset of the profile origin from the track centre at `s`: [lateral, vertical]. */
  offset?: (s: number) => readonly [number, number];
  /** Connect the last profile point back to the first. */
  closed?: boolean;
  /** Ignore the track height (profile measured from y = 0), e.g. for ground-level strips. */
  flat?: boolean;
  /** Per-sample profile (overrides `profile`) for shapes that change along the track. */
  profileAt?: (s: number) => readonly ProfilePoint[];
}

const p = new Vector3();
const r = new Vector3();

/**
 * Extrude a 2D cross-section along a piece of track. Returns non-indexed
 * triangle positions, ready for GeoBuilder.triangles or a BufferGeometry.
 */
export function sweep(path: PiecePath, profile: readonly ProfilePoint[], opts: SweepOptions = {}): number[] {
  const s0 = Math.max(0, opts.s0 ?? 0);
  const s1 = Math.min(path.length, opts.s1 ?? path.length);
  if (s1 - s0 < 0.05) return [];
  const step = opts.step ?? 1;
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  const rings: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    path.pointAt(s, p);
    path.rightAt(s, r);
    const [ox, oy] = opts.offset ? opts.offset(s) : [0, 0];
    const baseY = opts.flat ? 0 : p.y;
    const prof = opts.profileAt ? opts.profileAt(s) : profile;
    const ring: number[] = [];
    for (const [lx, ly] of prof) {
      const lat = lx + ox;
      ring.push(p.x + r.x * lat, baseY + ly + oy, p.z + r.z * lat);
    }
    rings.push(ring);
  }
  const out: number[] = [];
  const m = rings[0]!.length / 3;
  const segs = opts.closed ? m : m - 1;
  for (let i = 0; i < n; i++) {
    const a = rings[i]!;
    const b = rings[i + 1]!;
    for (let k = 0; k < segs; k++) {
      const k2 = (k + 1) % m;
      const a0 = k * 3;
      const a1 = k2 * 3;
      // Two triangles per quad; profiles listed counter-clockwise in (lateral, vertical)
      // coordinates (right to left across the top) get outward-facing front faces.
      out.push(
        a[a0]!,
        a[a0 + 1]!,
        a[a0 + 2]!,
        b[a0]!,
        b[a0 + 1]!,
        b[a0 + 2]!,
        a[a1]!,
        a[a1 + 1]!,
        a[a1 + 2]!,
      );
      out.push(
        a[a1]!,
        a[a1 + 1]!,
        a[a1 + 2]!,
        b[a0]!,
        b[a0 + 1]!,
        b[a0 + 2]!,
        b[a1]!,
        b[a1 + 1]!,
        b[a1 + 2]!,
      );
    }
  }
  return out;
}

/** Small diamond cross-section used for wires. */
export const wireProfile = (radius: number): ProfilePoint[] => [
  [0, radius],
  [-radius, 0],
  [0, -radius],
  [radius, 0],
];

/** Rectangle cross-section centred on the origin. */
export const rectProfile = (w: number, h: number, cx = 0, cy = 0): ProfilePoint[] => [
  [cx + w / 2, cy + h / 2],
  [cx - w / 2, cy + h / 2],
  [cx - w / 2, cy - h / 2],
  [cx + w / 2, cy - h / 2],
];
