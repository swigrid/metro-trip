import { CatmullRomCurve3, Vector3 } from 'three';
import { SECOND_LAT } from './doubleTrack';
import { SCENIC, type MomentId } from './scenic';
import type { Vec3 } from './math';
import type { IndexRange, PieceSpec } from './trackPlan';

/** Arc-length step of the resampled path (metres). */
const DS = 0.5;
const FINE_PER_SEGMENT = 48;

export interface Range {
  s0: number;
  s1: number;
}

export interface PathOptions {
  /**
   * The points already are a dense polyline (for example the second track,
   * offset from ours): use them as they are instead of a curve through them.
   */
  dense?: boolean;
  /** One value per point, interpolated along the path (see `baseS`). */
  tags?: readonly number[];
}

/**
 * Smooth centripetal Catmull-Rom path through the control points of a piece,
 * resampled at a fixed arc-length step so lookups by distance are O(1).
 */
export class PiecePath {
  readonly length: number;
  private readonly xs: Float32Array;
  private readonly ys: Float32Array;
  private readonly zs: Float32Array;
  /** For an offset path: the arc length on the path it was offset from, per sample. */
  private readonly base: Float32Array | null;
  private readonly n: number;
  /** Arc length at each control point. */
  readonly controlS: number[];

  constructor(points: readonly Vec3[], opts: PathOptions = {}) {
    let fine: Vector3[];
    if (opts.dense) fine = points.map((p) => new Vector3(p.x, p.y, p.z));
    else {
      const curve = new CatmullRomCurve3(
        points.map((p) => new Vector3(p.x, p.y, p.z)),
        false,
        'centripetal',
      );
      const fineCount = (points.length - 1) * FINE_PER_SEGMENT;
      fine = [];
      for (let i = 0; i <= fineCount; i++) fine.push(curve.getPoint(i / fineCount));
    }
    const fineN = fine.length - 1;
    const fineS: number[] = [0];
    for (let i = 1; i <= fineN; i++) fineS.push(fineS[i - 1]! + fine[i]!.distanceTo(fine[i - 1]!));
    this.length = fineS[fineN]!;
    this.controlS = opts.dense
      ? [0, this.length]
      : Array.from({ length: points.length }, (_, i) => fineS[i * FINE_PER_SEGMENT]!);

    this.n = Math.max(2, Math.ceil(this.length / DS) + 1);
    this.xs = new Float32Array(this.n);
    this.ys = new Float32Array(this.n);
    this.zs = new Float32Array(this.n);
    const tags = opts.tags;
    this.base = tags ? new Float32Array(this.n) : null;
    let j = 0;
    for (let k = 0; k < this.n; k++) {
      const s = Math.min(this.length, (k * this.length) / (this.n - 1));
      while (j < fineN - 1 && fineS[j + 1]! < s) j++;
      const span = fineS[j + 1]! - fineS[j]!;
      const t = span > 1e-9 ? (s - fineS[j]!) / span : 0;
      const a = fine[j]!;
      const b = fine[j + 1]!;
      this.xs[k] = a.x + (b.x - a.x) * t;
      this.ys[k] = a.y + (b.y - a.y) * t;
      this.zs[k] = a.z + (b.z - a.z) * t;
      if (tags && this.base) this.base[k] = tags[j]! + (tags[j + 1]! - tags[j]!) * t;
    }
  }

  /**
   * The parallel path `lateral` metres to the right (negative: left), with
   * its own arc length; heights follow this path. Used for the second track.
   */
  offset(lateral: number): PiecePath {
    const pts: Vec3[] = [];
    const tags: number[] = [];
    for (let k = 0; k < this.n; k++) {
      const s = Math.min(this.length, (k * this.length) / (this.n - 1));
      const h = this.headingAt(s);
      pts.push({
        x: this.xs[k]! - Math.sin(h) * lateral,
        y: this.ys[k]!,
        z: this.zs[k]! + Math.cos(h) * lateral,
      });
      tags.push(s);
    }
    return new PiecePath(pts, { dense: true, tags });
  }

  /** For a path made by `offset`: the arc length on the original path beside `s` (else `s`). */
  baseS(s: number): number {
    if (!this.base) return s;
    const [i, t] = this.locate(s);
    return this.base[i]! + (this.base[i + 1]! - this.base[i]!) * t;
  }

  private locate(s: number): [number, number] {
    const f = (Math.max(0, Math.min(this.length, s)) / this.length) * (this.n - 1);
    const i = Math.min(this.n - 2, Math.floor(f));
    return [i, f - i];
  }

  /** Point at arc length `s` (clamped to the piece). */
  pointAt(s: number, out = new Vector3()): Vector3 {
    const [i, t] = this.locate(s);
    return out.set(
      this.xs[i]! + (this.xs[i + 1]! - this.xs[i]!) * t,
      this.ys[i]! + (this.ys[i + 1]! - this.ys[i]!) * t,
      this.zs[i]! + (this.zs[i + 1]! - this.zs[i]!) * t,
    );
  }

  /** Unit tangent at arc length `s`, including the vertical slope. */
  tangentAt(s: number, out = new Vector3()): Vector3 {
    const [i] = this.locate(s);
    return out
      .set(this.xs[i + 1]! - this.xs[i]!, this.ys[i + 1]! - this.ys[i]!, this.zs[i + 1]! - this.zs[i]!)
      .normalize();
  }

  /**
   * Horizontal heading at `s`, matching Pose.ang (direction (cos, 0, sin)).
   * It turns continuously with `s` (the chord over one sample step around
   * `s`), so a camera far to the side of a curving train glides instead of
   * stepping every half metre.
   */
  headingAt(s: number): number {
    const step = this.length / (this.n - 1);
    const [i0, t0] = this.locate(s - step / 2);
    const [i1, t1] = this.locate(s + step / 2);
    const x0 = this.xs[i0]! + (this.xs[i0 + 1]! - this.xs[i0]!) * t0;
    const z0 = this.zs[i0]! + (this.zs[i0 + 1]! - this.zs[i0]!) * t0;
    const x1 = this.xs[i1]! + (this.xs[i1 + 1]! - this.xs[i1]!) * t1;
    const z1 = this.zs[i1]! + (this.zs[i1 + 1]! - this.zs[i1]!) * t1;
    if (Math.abs(x1 - x0) + Math.abs(z1 - z0) < 1e-9) {
      const [i] = this.locate(s);
      return Math.atan2(this.zs[i + 1]! - this.zs[i]!, this.xs[i + 1]! - this.xs[i]!);
    }
    return Math.atan2(z1 - z0, x1 - x0);
  }

  /** Unit vector pointing to the right of the direction of travel (XZ plane). */
  rightAt(s: number, out = new Vector3()): Vector3 {
    const h = this.headingAt(s);
    return out.set(-Math.sin(h), 0, Math.cos(h));
  }

  heightAt(s: number): number {
    const [i, t] = this.locate(s);
    return this.ys[i]! + (this.ys[i + 1]! - this.ys[i]!) * t;
  }

  /** Convert a control-index range (see PieceFeatures) to an arc-length range. */
  range(r: IndexRange): Range {
    return { s0: this.indexToS(r[0]), s1: this.indexToS(r[1]) };
  }

  indexToS(index: number): number {
    const i = Math.max(0, Math.min(this.controlS.length - 1, index));
    const i0 = Math.floor(i);
    const i1 = Math.min(this.controlS.length - 1, i0 + 1);
    return this.controlS[i0]! + (this.controlS[i1]! - this.controlS[i0]!) * (i - i0);
  }

  /**
   * The point of the path nearest to (x, z): its arc length, the distance,
   * how far the point lies to the right (negative: left) and whether it lies
   * beyond either end of the path.
   */
  nearest(x: number, z: number): { s: number; d: number; lateral: number; beyond: boolean } {
    let best = Infinity;
    let k0 = 0;
    for (let k = 0; k < this.n; k += 4) {
      const d = (this.xs[k]! - x) ** 2 + (this.zs[k]! - z) ** 2;
      if (d < best) {
        best = d;
        k0 = k;
      }
    }
    for (let k = Math.max(0, k0 - 4); k <= Math.min(this.n - 1, k0 + 4); k++) {
      const d = (this.xs[k]! - x) ** 2 + (this.zs[k]! - z) ** 2;
      if (d < best) {
        best = d;
        k0 = k;
      }
    }
    const s = Math.min(this.length, (k0 * this.length) / (this.n - 1));
    const h = this.headingAt(s);
    const dx = x - this.xs[k0]!;
    const dz = z - this.zs[k0]!;
    const along = dx * Math.cos(h) + dz * Math.sin(h);
    const step = this.length / (this.n - 1);
    const beyond = (k0 === 0 && along < -step) || (k0 === this.n - 1 && along > step);
    return { s, d: Math.sqrt(best), lateral: -dx * Math.sin(h) + dz * Math.cos(h), beyond };
  }

  private circle: [number, number, number] | null = null;

  /** A circle round the whole path seen from above: (x, z, radius). */
  get bounds(): readonly [number, number, number] {
    if (!this.circle) {
      let x0 = Infinity;
      let x1 = -Infinity;
      let z0 = Infinity;
      let z1 = -Infinity;
      for (let k = 0; k < this.n; k++) {
        x0 = Math.min(x0, this.xs[k]!);
        x1 = Math.max(x1, this.xs[k]!);
        z0 = Math.min(z0, this.zs[k]!);
        z1 = Math.max(z1, this.zs[k]!);
      }
      this.circle = [(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2];
    }
    return this.circle;
  }

  /** Distance from a world point to the closest sample of the path (XZ plane). */
  distanceXZ(x: number, z: number, stride = 4): number {
    let best = Infinity;
    for (let k = 0; k < this.n; k += stride) {
      const dx = this.xs[k]! - x;
      const dz = this.zs[k]! - z;
      const d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
}

/** A planned piece together with its path and resolved feature ranges. */
export interface Piece {
  spec: PieceSpec;
  path: PiecePath;
  /**
   * The second track beside ours (see doubleTrack.ts), where trains come the
   * other way. Its arc length is its own; `path2.baseS` maps it to ours.
   */
  path2: PiecePath;
  /** Route distance where this piece starts. */
  s0: number;
  bridge?: Range;
  viaduct?: Range;
  tunnel?: Range;
  /** Route-local arc length of the platform centre. */
  stationS?: number;
  depotS?: number;
  /** Local arc length where the road crosses the line (a level crossing). */
  crossingS?: number;
  /** Local arc length of a light signal beside our track (see `signalIndex`). */
  signalS?: number;
  /** The big moment of its world on a `scenic` piece (scenic.ts): what, where, and where its film starts. */
  scenic?: { id: MomentId; span: Range; filmS: number };
}

/**
 * Light signals stand beside our track in the middle of most plain and hilly
 * pieces (three in four, but never two pieces in a row, see Route), away from stations, crossings, tunnels and
 * bridges, so that in the driver mode a red one comes at most every 20 to 40
 * seconds of riding. The choice comes from the piece's own seed, so the rest
 * of the plan stays as it was.
 */
export function signalIndex(spec: PieceSpec): number | undefined {
  if (spec.kind !== 'plain' && spec.kind !== 'hills') return undefined;
  return spec.seed % 4 !== 0 ? 4.5 : undefined;
}

export function makePiece(spec: PieceSpec, s0: number): Piece {
  const path = new PiecePath(spec.points);
  const f = spec.features;
  // The second track is worked out only when it is first needed (a branch planned and then
  // thrown away again, because it did not fit, never needs it).
  let second: PiecePath | null = null;
  const piece: Piece = {
    spec,
    path,
    get path2() {
      return (second ??= path.offset(SECOND_LAT));
    },
    s0,
  };
  if (f.bridge) piece.bridge = path.range(f.bridge);
  if (f.viaduct) piece.viaduct = path.range(f.viaduct);
  if (f.tunnel) piece.tunnel = path.range(f.tunnel);
  if (f.station !== undefined) piece.stationS = path.indexToS(f.station);
  if (f.depot !== undefined) piece.depotS = path.indexToS(f.depot);
  if (f.crossing !== undefined) piece.crossingS = path.indexToS(f.crossing);
  const sig = signalIndex(spec);
  if (sig !== undefined) piece.signalS = path.indexToS(sig);
  const big = spec.kind === 'scenic' ? SCENIC[spec.world] : undefined;
  if (big) piece.scenic = { id: big.id, span: path.range(big.span), filmS: path.indexToS(big.filmAt) };
  return piece;
}

export const inRange = (r: Range | undefined, s: number, margin = 0): boolean =>
  !!r && s >= r.s0 - margin && s <= r.s1 + margin;
