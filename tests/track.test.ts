import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { PROFILES, STEP, branchSign, planPiece } from '../src/core/trackPlan';
import { makePiece } from '../src/core/path';
import type { PieceKind } from '../src/core/types';

const KINDS = Object.keys(PROFILES) as Exclude<PieceKind, 'scenic'>[];

describe('Rng', () => {
  it('is deterministic per seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const seqA = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(seqA);
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it('weighted pick ignores zero weights', () => {
    const r = new Rng(1);
    for (let i = 0; i < 200; i++)
      expect(
        r.weighted([
          ['a', 0],
          ['b', 1],
        ] as const),
      ).toBe('b');
  });
});

describe('planPiece', () => {
  it.each(KINDS)('%s starts and ends at ground level with continuous pose', (kind) => {
    const rng = new Rng(7);
    const start = { x: 10, z: -4, ang: 0.3 };
    const spec = planPiece({ id: 1, world: 'meadow', kind, start, bias: 0, rng });
    expect(spec.points).toHaveLength(PROFILES[kind].steps + 1);
    expect(spec.points[0]).toMatchObject({ x: 10, y: 0, z: -4 });
    expect(spec.points.at(-1)!.y).toBe(0);
    expect(spec.points.at(-2)!.y).toBe(0);
    expect(spec.points[1]!.y).toBe(0);
    const last = spec.points.at(-1)!;
    expect(spec.end.x).toBeCloseTo(last.x);
    expect(spec.end.z).toBeCloseTo(last.z);
    // Every segment is exactly one step long in plan view.
    for (let i = 1; i < spec.points.length; i++) {
      const a = spec.points[i - 1]!;
      const b = spec.points[i]!;
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(STEP, 5);
    }
  });

  it('keeps the first segment on the incoming heading (junction blades share it)', () => {
    const spec = planPiece({
      id: 1,
      world: 'meadow',
      kind: 'plain',
      start: { x: 0, z: 0, ang: 0.5 },
      bias: 0.75,
      rng: new Rng(3),
    });
    const [p0, p1] = spec.points;
    expect(Math.atan2(p1!.z - p0!.z, p1!.x - p0!.x)).toBeCloseTo(0.5, 6);
  });

  it('station pieces have a straight platform section', () => {
    const spec = planPiece({
      id: 1,
      world: 'meadow',
      kind: 'station',
      start: { x: 0, z: 0, ang: 0 },
      bias: 0,
      rng: new Rng(9),
    });
    const dir = (i: number) =>
      Math.atan2(spec.points[i]!.z - spec.points[i - 1]!.z, spec.points[i]!.x - spec.points[i - 1]!.x);
    for (let i = 4; i <= 7; i++) expect(dir(i)).toBeCloseTo(dir(3), 6);
  });

  it('gradients stay moderate', () => {
    for (const kind of KINDS) {
      const h = PROFILES[kind].heights;
      for (let i = 1; i < h.length; i++) expect(Math.abs(h[i]! - h[i - 1]!) / STEP).toBeLessThanOrEqual(0.1);
    }
  });

  it('branch sign steers back towards the main heading', () => {
    const rng = new Rng(5);
    expect(branchSign(1.2, rng)).toBe(-1);
    expect(branchSign(-1.2, rng)).toBe(1);
  });
});

describe('PiecePath', () => {
  const spec = planPiece({
    id: 1,
    world: 'meadow',
    kind: 'bridge',
    start: { x: 0, z: 0, ang: 0 },
    bias: 0,
    rng: new Rng(11),
  });
  const piece = makePiece(spec, 100);

  it('has a plausible length and passes through the control points', () => {
    expect(piece.path.length).toBeGreaterThan(STEP * 9 * 0.98);
    expect(piece.path.length).toBeLessThan(STEP * 9 * 1.1);
    const p = piece.path.pointAt(piece.path.controlS[4]!);
    expect(p.x).toBeCloseTo(spec.points[4]!.x, 1);
    expect(p.z).toBeCloseTo(spec.points[4]!.z, 1);
    expect(p.y).toBeCloseTo(spec.points[4]!.y, 1);
  });

  it('resolves feature ranges to arc length', () => {
    expect(piece.bridge).toBeDefined();
    expect(piece.bridge!.s0).toBeGreaterThan(0);
    expect(piece.bridge!.s1).toBeGreaterThan(piece.bridge!.s0 + 30);
    expect(piece.path.heightAt((piece.bridge!.s0 + piece.bridge!.s1) / 2)).toBeGreaterThan(2.5);
  });

  it('tangents are unit length and heading matches the start pose', () => {
    expect(piece.path.tangentAt(10).length()).toBeCloseTo(1, 5);
    expect(piece.path.headingAt(0.1)).toBeCloseTo(0, 2);
  });

  it('measures distance to the path', () => {
    const p = piece.path.pointAt(50);
    const r = piece.path.rightAt(50);
    expect(piece.path.distanceXZ(p.x + r.x * 10, p.z + r.z * 10, 1)).toBeCloseTo(10, 0);
  });
});
