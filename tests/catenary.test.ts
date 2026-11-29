import { describe, expect, it } from 'vitest';
import {
  STAGGER,
  SYSTEM_HEIGHT,
  TUNNEL_WIRE_HEIGHT,
  WIRE_HEIGHT,
  messengerOffsetAt,
  spanLayout,
  staggerAt,
  supportPositions,
  wireHeightAt,
} from '../src/core/catenary';
import { makePiece } from '../src/core/path';
import { planPiece } from '../src/core/trackPlan';
import { Rng } from '../src/core/rng';

const piece = (kind: 'plain' | 'tunnel') =>
  makePiece(
    planPiece({ id: 1, world: 'mountains', kind, start: { x: 0, z: 0, ang: 0 }, bias: 0, rng: new Rng(2) }),
    0,
  );

describe('overhead line', () => {
  it('spaces supports evenly and ends on the piece end', () => {
    const p = supportPositions(171);
    expect(p.at(-1)).toBeCloseTo(171);
    const { span } = spanLayout(171);
    expect(span).toBeGreaterThan(24);
    expect(span).toBeLessThan(40);
  });

  it('zig-zags the contact wire, centred at piece ends so pieces join', () => {
    const L = 171;
    expect(staggerAt(L, 0)).toBe(0);
    expect(staggerAt(L, L)).toBe(0);
    const { span } = spanLayout(L);
    expect(Math.abs(staggerAt(L, span))).toBeCloseTo(STAGGER);
    expect(Math.sign(staggerAt(L, span))).toBe(-Math.sign(staggerAt(L, 2 * span)));
    for (let s = 0; s <= L; s += 0.5) expect(Math.abs(staggerAt(L, s))).toBeLessThanOrEqual(STAGGER + 1e-9);
  });

  it('sags the messenger wire between supports', () => {
    const { span } = spanLayout(171);
    expect(messengerOffsetAt(171, span * 0.001)).toBeCloseTo(SYSTEM_HEIGHT, 1);
    expect(messengerOffsetAt(171, span * 0.5)).toBeLessThan(0.5);
  });

  it('lowers the wire smoothly through tunnels', () => {
    const open = piece('plain');
    expect(wireHeightAt(open, 50)).toBe(WIRE_HEIGHT);
    const t = piece('tunnel');
    const mid = (t.tunnel!.s0 + t.tunnel!.s1) / 2;
    expect(wireHeightAt(t, mid)).toBeCloseTo(TUNNEL_WIRE_HEIGHT);
    expect(wireHeightAt(t, 0)).toBe(WIRE_HEIGHT);
    let prev = wireHeightAt(t, 0);
    for (let s = 0.5; s < t.path.length; s += 0.5) {
      const h = wireHeightAt(t, s);
      expect(Math.abs(h - prev)).toBeLessThan(0.05);
      prev = h;
    }
  });
});
