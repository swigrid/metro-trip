/*
 * The workshop in the depot, for the child's own ideas: paint a train (its
 * body and its stripe) in colours of its choice and put stickers from the
 * album on it, and build a station of one's own from pictures (a roof, its
 * colour, benches, flowers, lamps, trees and animals). The painted train
 * rides in its colours; the child's station turns up on the line now and then.
 * Plain data and rules here; the screens are in ui/workshop.ts.
 */
import { isStickerId, type StickerId } from './album';

/** The colours to paint with, each with its English word (said when picked). */
export const PAINT = {
  red: 0xe53935,
  orange: 0xf57c00,
  yellow: 0xfdd835,
  green: 0x43a047,
  blue: 0x1e88e5,
  purple: 0x8e24aa,
  pink: 0xf06292,
  white: 0xf5f5f5,
  black: 0x263238,
  brown: 0x8d6e63,
} as const;

export type PaintColor = keyof typeof PAINT;
export const PAINT_COLORS = Object.keys(PAINT) as PaintColor[];
export const isPaintColor = (v: unknown): v is PaintColor =>
  typeof v === 'string' && (PAINT_COLORS as readonly string[]).includes(v);

/** The parts of a train to paint. */
export type PaintZone = 'body' | 'stripe';

/** At most this many stickers on a train (one in the middle of each of its first cars). */
export const TRAIN_STICKERS = 4;

export interface TrainPaint {
  body?: PaintColor;
  stripe?: PaintColor;
  stickers: StickerId[];
}

export type RoofShape = 'flat' | 'arch' | 'peak';
export const ROOF_SHAPES: readonly RoofShape[] = ['flat', 'arch', 'peak'];

/** What can stand on the child's platform, each with its English word. */
export const STATION_ITEMS = ['bench', 'flowers', 'lamp', 'tree', 'cat', 'dog'] as const;
export type StationItem = (typeof STATION_ITEMS)[number];
export const isStationItem = (v: unknown): v is StationItem =>
  typeof v === 'string' && (STATION_ITEMS as readonly string[]).includes(v);
/** Places for things on the platform. */
export const STATION_SLOTS = 6;

export interface MyStation {
  roof: RoofShape;
  color: PaintColor;
  items: StationItem[];
}

export const DEFAULT_STATION: MyStation = { roof: 'peak', color: 'red', items: [] };

/** Paint a part of a train (a new paint, the others stay as they were). */
export function paintTrain(p: TrainPaint | undefined, zone: PaintZone, color: PaintColor): TrainPaint {
  return { ...(p ?? { stickers: [] }), [zone]: color, stickers: [...(p?.stickers ?? [])] };
}

/** Put a sticker on the train; when it is full, the oldest one comes off to make room. */
export function stickOn(p: TrainPaint | undefined, id: StickerId): TrainPaint {
  const stickers = [...(p?.stickers ?? []), id];
  while (stickers.length > TRAIN_STICKERS) stickers.shift();
  return { ...(p ?? {}), stickers };
}

/** Peel the sticker in place `i` off. */
export function peelOff(p: TrainPaint | undefined, i: number): TrainPaint {
  const stickers = [...(p?.stickers ?? [])];
  stickers.splice(i, 1);
  return { ...(p ?? {}), stickers };
}

/** Put a thing on the platform (the first free place); when it is full, the oldest one goes. */
export function placeItem(st: MyStation, item: StationItem): MyStation {
  const items = [...st.items, item];
  while (items.length > STATION_SLOTS) items.shift();
  return { ...st, items };
}

export function removeItem(st: MyStation, i: number): MyStation {
  const items = [...st.items];
  items.splice(i, 1);
  return { ...st, items };
}

/** Does the child's station differ from an ordinary one (then it turns up on the line)? */
export const stationBuilt = (st: MyStation | null): st is MyStation => !!st && st.items.length > 0;

/** Every third station or so is the child's own (decided by the station's piece). */
export const isMyStationPiece = (seed: number): boolean => seed % 3 === 0;

/** Read a saved paint defensively. */
export function parsePaint(v: unknown): TrainPaint | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  const out: TrainPaint = {
    stickers: (Array.isArray(d.stickers) ? d.stickers.filter(isStickerId) : []).slice(-TRAIN_STICKERS),
  };
  if (isPaintColor(d.body)) out.body = d.body;
  if (isPaintColor(d.stripe)) out.stripe = d.stripe;
  return out;
}

/** Read a saved station defensively (null when there is none). */
export function parseStation(v: unknown): MyStation | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  return {
    roof: ROOF_SHAPES.includes(d.roof as RoofShape) ? (d.roof as RoofShape) : DEFAULT_STATION.roof,
    color: isPaintColor(d.color) ? d.color : DEFAULT_STATION.color,
    items: (Array.isArray(d.items) ? d.items.filter(isStationItem) : []).slice(-STATION_SLOTS),
  };
}
