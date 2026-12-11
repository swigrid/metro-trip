import { inRange, type Piece } from './path';
import { clamp, smoothstep } from './math';
import { WORLDS } from './worlds';

/** Into a world without an overhead line (steam, see `WorldDef.steam`) the wire reaches this far (metres)... */
export const WIRE_END_M = 44;
/** ...and out of one into the next world it starts again this far in. */
export const WIRE_START_M = 16;

/**
 * The stretch of a piece under the overhead line (local arc lengths), or
 * null for none: all of it, except in and next to a steam world, where the
 * wire ends `WIRE_END_M` into the world (there the train changes into a
 * steam express) and starts `WIRE_START_M` into the next one.
 */
export function wireSpan(piece: Piece): [number, number] | null {
  const L = piece.path.length;
  const steam = !!WORLDS[piece.spec.world].steam;
  const after = piece.spec.after;
  const fromSteam = !!after && !!WORLDS[after].steam;
  if (steam) return after && !fromSteam ? [0, Math.min(L, WIRE_END_M)] : null;
  return fromSteam ? [Math.min(L, WIRE_START_M), L] : [0, L];
}

/** Is there a contact wire over local arc length `s` of the piece? */
export function hasWire(piece: Piece, s: number): boolean {
  const span = wireSpan(piece);
  return !!span && s >= span[0] - 0.01 && s <= span[1] + 0.01;
}

/** Contact wire height above the rail head in the open (metres). */
export const WIRE_HEIGHT = 5.1;
/** Lower wire inside tunnels. */
export const TUNNEL_WIRE_HEIGHT = 4.5;
/** Messenger wire height above the contact wire at a pole. */
export const SYSTEM_HEIGHT = 1.15;
/** Messenger height above the contact wire at mid-span. */
export const MID_SPAN_HEIGHT = 0.3;
/** Maximum sideways zig-zag of the contact wire (so the pantograph strip wears evenly). */
export const STAGGER = 0.24;
const TARGET_SPAN = 30;
const TUNNEL_RAMP = 18;

export interface SpanLayout {
  count: number;
  span: number;
}

export function spanLayout(length: number): SpanLayout {
  const count = Math.max(2, Math.round(length / TARGET_SPAN));
  return { count, span: length / count };
}

/** Arc lengths of the supports along a piece (the start belongs to the previous piece). */
export function supportPositions(length: number): number[] {
  const { count, span } = spanLayout(length);
  return Array.from({ length: count }, (_, k) => (k + 1) * span);
}

/** Contact wire height above the rail at local arc length `s`. */
export function wireHeightAt(piece: Piece, s: number): number {
  const t = piece.tunnel;
  if (!t) return WIRE_HEIGHT;
  // Lower smoothly into the tunnel, and back up after it.
  const into = smoothstep(t.s0 - TUNNEL_RAMP, t.s0, s);
  const out = 1 - smoothstep(t.s1, t.s1 + TUNNEL_RAMP, s);
  return WIRE_HEIGHT + (TUNNEL_WIRE_HEIGHT - WIRE_HEIGHT) * Math.min(into, out);
}

/** Sideways offset of the contact wire: zero at piece ends, ±STAGGER at alternate supports. */
export function staggerAt(length: number, s: number): number {
  const { count, span } = spanLayout(length);
  const f = clamp(s / span, 0, count);
  const k = Math.min(count - 1, Math.floor(f));
  const at = (i: number): number => (i <= 0 || i >= count ? 0 : i % 2 ? STAGGER : -STAGGER);
  return at(k) + (at(k + 1) - at(k)) * (f - k);
}

/** Messenger wire height above the contact wire (a parabola sagging between supports). */
export function messengerOffsetAt(length: number, s: number): number {
  const { span } = spanLayout(length);
  const u = (s / span) % 1;
  const d = 2 * u - 1;
  return MID_SPAN_HEIGHT + (SYSTEM_HEIGHT - MID_SPAN_HEIGHT) * d * d;
}

export const isInTunnel = (piece: Piece, s: number, margin = 0): boolean => inRange(piece.tunnel, s, margin);

/** Section insulators (where the wire is split into electrical sections) along a piece. */
export function sectionInsulators(length: number): number[] {
  const { span } = spanLayout(length);
  return [span * 1.5];
}
