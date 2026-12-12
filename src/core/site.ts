/*
 * The site plan: what stands where on the ground around the line, shared by
 * every piece in the scene. Scenery asks it before it is placed, so a tree
 * never grows on a road, a house never stands in the sea, a cow never grazes
 * in a river and a road never runs through a building. Each piece owns what
 * it put there and takes it with it when it goes.
 */
import type { PiecePath } from './path';

/** What a footprint is: some things may stand next to each other, none on top of another. */
export type SiteKind =
  /** A road (a chain of discs along it). */
  | 'road'
  /** A river, a pond or a lake. */
  | 'water'
  /** A catenary mast. */
  | 'mast'
  /** A building, a hill, a mountain or anything else big. */
  | 'big'
  /** The mountain a tunnel runs through (it stands over its own track, nothing else). */
  | 'tunnel'
  /** Trees, animals, people and small things. */
  | 'prop'
  /** Room kept free: the camera's spot at a crossing or a station, the space under a viaduct. */
  | 'room'
  /**
   * A valley, a gorge or a canyon below the ground (the big moments, see
   * core/scenic.ts): nothing stands in it but what is built for it, and no
   * track or road crosses it but on a bridge.
   */
  | 'valley'
  /** A hill, a ridge or a peak of the land's relief: it rises where nothing else stands. */
  | 'relief';

export interface Disc {
  x: number;
  z: number;
  r: number;
  kind: SiteKind;
  owner: number;
}

/** Water along one side of a piece (the sea or the harbour basin), from `from` metres out. */
export interface Strip {
  path: PiecePath;
  /** 1: right of the piece's direction, -1: left. */
  side: 1 | -1;
  /** Distance of the water's edge from the piece's track (metres). */
  from: number;
  owner: number;
  /**
   * Where a world with water begins at a junction, its shore comes in at an
   * angle: before this arc length the water's edge lies further out
   * (`SHORE_SLOPE` metres for every metre), clear of the land of the world
   * the train comes from.
   */
  bay?: number;
  /**
   * The shore as laid, sampled every `EDGE_STEP` metres along the piece: it
   * also keeps out round whatever stood there before the water came (another
   * piece's houses, trees or roads), so nothing ends up in the water.
   */
  edge?: Float32Array;
}

/** Arc length between the samples of a strip's laid shore. */
export const EDGE_STEP = 4;

/** How fast the shore comes in towards the line where the water begins (see `Strip.bay`). */
export const SHORE_SLOPE = 3;

/** Distance of a strip's water's edge from its track at arc length `s`. */
export const stripFrom = (st: Strip, s: number): number => {
  if (st.edge) {
    const f = Math.max(0, Math.min(st.edge.length - 1, s / EDGE_STEP));
    const i = Math.min(st.edge.length - 2, Math.floor(f));
    return st.edge[i]! + (st.edge[i + 1]! - st.edge[i]!) * (f - i);
  }
  return st.from + Math.max(0, (st.bay ?? 0) - s) * SHORE_SLOPE;
};

const CELL = 8;
const key = (ix: number, iz: number) => (ix + 0x8000) * 0x10000 + (iz + 0x8000);

export class SiteMap {
  private readonly cells = new Map<number, Disc[]>();
  private readonly byOwner = new Map<number, Disc[]>();
  private readonly worlds = new Map<number, { world: string; path: PiecePath }>();
  readonly strips: Strip[] = [];

  /** The world an owner (a piece) belongs to, and its track (its land lies round it). */
  setWorld(owner: number, world: string, path: PiecePath): void {
    this.worlds.set(owner, { world, path });
  }

  worldOf(owner: number): string | undefined {
    return this.worlds.get(owner)?.world;
  }

  trackOf(owner: number): PiecePath | undefined {
    return this.worlds.get(owner)?.path;
  }

  /** Every footprint that reaches within `r` of (x, z). */
  near(x: number, z: number, r: number): Disc[] {
    const out = new Set<Disc>();
    for (let ix = Math.floor((x - r) / CELL); ix <= Math.floor((x + r) / CELL); ix++)
      for (let iz = Math.floor((z - r) / CELL); iz <= Math.floor((z + r) / CELL); iz++)
        for (const d of this.cells.get(key(ix, iz)) ?? [])
          if (Math.hypot(d.x - x, d.z - z) < d.r + r) out.add(d);
    return [...out];
  }

  add(owner: number, kind: SiteKind, x: number, z: number, r: number): Disc {
    const d: Disc = { x, z, r, kind, owner };
    for (let ix = Math.floor((x - r) / CELL); ix <= Math.floor((x + r) / CELL); ix++)
      for (let iz = Math.floor((z - r) / CELL); iz <= Math.floor((z + r) / CELL); iz++) {
        const k = key(ix, iz);
        const list = this.cells.get(k);
        if (list) list.push(d);
        else this.cells.set(k, [d]);
      }
    const mine = this.byOwner.get(owner);
    if (mine) mine.push(d);
    else this.byOwner.set(owner, [d]);
    return d;
  }

  addStrip(strip: Strip): void {
    this.strips.push(strip);
  }

  /** The first footprint a disc at (x, z) of radius `r` would overlap, or null. */
  hit(
    x: number,
    z: number,
    r: number,
    skip?: (d: Disc) => boolean,
    /** The sea counts too (not when asking where more sea may go). */
    strips = true,
  ): Disc | Strip | null {
    for (let ix = Math.floor((x - r) / CELL); ix <= Math.floor((x + r) / CELL); ix++)
      for (let iz = Math.floor((z - r) / CELL); iz <= Math.floor((z + r) / CELL); iz++) {
        const list = this.cells.get(key(ix, iz));
        if (!list) continue;
        for (const d of list) if (Math.hypot(d.x - x, d.z - z) < d.r + r && !skip?.(d)) return d;
      }
    if (strips) for (const s of this.strips) if (inStrip(s, x, z, r)) return s;
    return null;
  }

  /** True when a disc at (x, z) of radius `r` overlaps nothing (but what `skip` lets it). */
  free(x: number, z: number, r: number, skip?: (d: Disc) => boolean, strips = true): boolean {
    return this.hit(x, z, r, skip, strips) === null;
  }

  /** Is (x, z) in water (a strip of sea, or a river or pond disc)? */
  wet(x: number, z: number, r = 0): boolean {
    return this.hit(x, z, r, (d) => d.kind !== 'water') !== null;
  }

  /** Forget everything a piece put there. */
  remove(owner: number): void {
    const mine = this.byOwner.get(owner);
    if (mine) {
      const gone = new Set(mine);
      for (const [k, list] of this.cells) {
        const left = list.filter((d) => !gone.has(d));
        if (left.length) this.cells.set(k, left);
        else this.cells.delete(k);
      }
      this.byOwner.delete(owner);
    }
    this.worlds.delete(owner);
    for (let i = this.strips.length - 1; i >= 0; i--)
      if (this.strips[i]!.owner === owner) this.strips.splice(i, 1);
  }

  clear(): void {
    this.cells.clear();
    this.byOwner.clear();
    this.worlds.clear();
    this.strips.length = 0;
  }

  /** Every footprint of one owner (tests and debugging). */
  discsOf(owner: number): readonly Disc[] {
    return this.byOwner.get(owner) ?? [];
  }

  get owners(): number[] {
    return [...this.byOwner.keys()];
  }
}

/** Does a disc at (x, z) of radius `r` reach into the strip's water? */
export function inStrip(s: Strip, x: number, z: number, r: number): boolean {
  const n = s.path.nearest(x, z);
  if (n.beyond) return false;
  return n.lateral * s.side > stripFrom(s, n.s) - r;
}
