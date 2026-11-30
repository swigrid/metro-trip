import { describe, expect, it } from 'vitest';
import { PLATFORM_SIDE, SECOND_LAT, SECOND_SIDE, TRACK_GAP, outward } from '../src/core/doubleTrack';
import { makePiece, type Piece } from '../src/core/path';
import { Rng } from '../src/core/rng';
import { planPiece } from '../src/core/trackPlan';

describe('second track', () => {
  it('runs parallel to ours at the real distance, joined from piece to piece', () => {
    const rng = new Rng(4);
    let start = { x: 0, z: 0, ang: 0 };
    const pieces: Piece[] = [];
    let s0 = 0;
    for (const kind of ['plain', 'hills', 'station', 'viaduct', 'tunnel'] as const) {
      const spec = planPiece({
        id: pieces.length + 1,
        world: 'meadow',
        kind,
        start,
        bias: 0,
        rng: rng.fork(1),
      });
      const p = makePiece(spec, s0);
      pieces.push(p);
      s0 += p.path.length;
      start = spec.end;
    }
    for (const p of pieces) {
      for (let s = 0; s <= p.path2.length; s += 3) {
        const q = p.path2.pointAt(s);
        // Always the track gap away from ours, at the same height.
        expect(p.path.distanceXZ(q.x, q.z, 1)).toBeCloseTo(TRACK_GAP, 0);
        const base = p.path2.baseS(s);
        expect(q.y).toBeCloseTo(p.path.heightAt(base), 1);
        // On the left of our direction of travel.
        const c = p.path.pointAt(base);
        const r = p.path.rightAt(base);
        expect(Math.sign((q.x - c.x) * r.x + (q.z - c.z) * r.z)).toBe(Math.sign(SECOND_LAT));
      }
    }
    for (let i = 1; i < pieces.length; i++) {
      const a = pieces[i - 1]!.path2;
      const b = pieces[i]!.path2;
      expect(a.pointAt(a.length).distanceTo(b.pointAt(0))).toBeLessThan(0.05);
    }
  });
});

describe('the line keeps clear of both tracks', () => {
  it("pushes distances on the second track's side out past it, and leaves our side alone", () => {
    expect(outward(7.5 * -SECOND_SIDE)).toBe(7.5 * -SECOND_SIDE);
    expect(outward(7.5 * SECOND_SIDE)).toBe(7.5 * SECOND_SIDE + SECOND_LAT);
    expect(outward(0)).toBe(0);
    // Platforms stand on our side, away from the second track.
    expect(PLATFORM_SIDE).toBe(-SECOND_SIDE);
  });
});
