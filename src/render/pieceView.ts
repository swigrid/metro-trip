import { Box3, Group, InstancedMesh, Mesh, type Object3D, type Scene, Vector3 } from 'three';
import { outward, SECOND_LAT, TRACK_GAP } from '../core/doubleTrack';
import { inRange, type Piece, type PiecePath } from '../core/path';
import { Rng } from '../core/rng';
import { WORLDS } from '../core/worlds';
import { decorate, riverDucks, type DecorCtx } from './decor';
import { growDecor } from './grow';
import { GeoBuilder } from './kit';
import { MAT, shade } from './materials';
import { boundsOf } from './recycler';
import { Crowd, type Alighting } from './crowd';
import { travellerLook, type TravellerLook } from '../core/passengers';
import type { GrowThing } from '../core/lure';
import type { WorldId } from '../core/types';
import type { Fx } from './fx';
import {
  buildDepot,
  buildRiver,
  buildStation,
  buildTrussBridge,
  buildTunnel,
  buildViaduct,
  tunnelShell,
  stationSign,
  TUNNEL_CEILING,
  type OwnStation,
  type StationInfo,
} from './structures';
import { isMyStationPiece } from '../core/workshop';
import { WORLD_STYLE } from './worldStyles';
import { WORLD_ICON } from '../ui/icons';
import type { TapRegistry, Tappable } from './tappables';
import { buildBallast, buildCatenary, buildRails, buildWires } from './trackView';
import { buildCrossing, TAP_FLASH_S, type CrossingView } from './crossingView';
import { SignalView } from './signalView';
import { ROADS } from '../core/crossing';
import { BRANCH_BIAS, STEP } from '../core/trackPlan';
import { HORIZON } from '../core/roads';
import type { Disc, SiteKind, SiteMap } from '../core/site';
import { WORLDS as WORLD_DEFS } from '../core/worlds';
import type { RoadRecord } from './avenue';
import { StreetCars } from './streetCars';
import { Fade } from './fade';
import { MastLights, trackLamps } from './xmasDecor';
import { wireSpan } from '../core/catenary';
import { buildMoment, layMoment, momentCore, type MomentView } from './scenic';
import { buildRelief, type HillRecord } from './relief';
import { isReal, REAL_ON } from './real/flags';
import { LAND } from './real';
import { gorgeSegments, lineSegments, peakSeg, roadSegments, valleySegments } from './real/segments';
import { valleyPlan } from './scenic/valley';
import { loopPeak } from './scenic/loop';
import { buildRealBallast, buildRealRails, RAIL_MAT } from './real/track';
import { buildRealTunnel, buildSteelTrestle, buildStoneViaduct } from './real/structures';
import { REAL_MAT } from './real/scenery';
import { buildVillage } from './real/village';

/** Scenery keeps at least this much nearer its own track than another world's (metres). */
const LAND_MARGIN = 4;

const rgbHex = (c: { r: number; g: number; b: number }) =>
  (Math.round(c.r * 255) << 16) | (Math.round(c.g * 255) << 8) | Math.round(c.b * 255);

/**
 * Distance from (x, z) to a junction branch that may still be laid from the
 * end of `p` into another world (it turns off by `BRANCH_BIAS`, to either side
 * or, along water or the avenue, away from it). Its land will belong to that
 * world, so nothing of this one should stand there.
 */
export function distanceToFutureBranch(p: Piece, x: number, z: number): number {
  const e = p.spec.end;
  const w = WORLD_DEFS[p.spec.world];
  const signs: number[] = w.water || w.avenue ? [-p.spec.side] : [-1, 1];
  let best = Infinity;
  // It runs on for one step, turns off, and wanders a little more the further it goes.
  const kx = e.x + Math.cos(e.ang) * STEP;
  const kz = e.z + Math.sin(e.ang) * STEP;
  best = Math.min(best, segDist(x, z, e.x + Math.cos(e.ang) * 12, e.z + Math.sin(e.ang) * 12, kx, kz));
  for (const sg of signs) {
    const a = e.ang + sg * BRANCH_BIAS;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const t = Math.max(0, Math.min(170, (x - kx) * dx + (z - kz) * dz));
    best = Math.min(best, Math.hypot(kx + dx * t - x, kz + dz * t - z) - t * 0.25);
  }
  return best;
}

/**
 * Distance from (x, z) to where the line beyond the end of `p` will run: the
 * track pulls back towards +x (see trackPlan's RESTORE), so it bends round
 * from the end's heading, and the further it goes the more it may wander.
 */
export function distanceToContinuation(p: Piece, x: number, z: number): number {
  let px = p.spec.end.x;
  let pz = p.spec.end.z;
  let a = p.spec.end.ang;
  let best = Infinity;
  for (let t = 0; t <= 340; t += 10) {
    best = Math.min(best, Math.hypot(px - x, pz - z) - t * 0.15);
    px += Math.cos(a) * 10;
    pz += Math.sin(a) * 10;
    a -= a * 0.035;
  }
  return best;
}

function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

/** Does the track `own` end where `piece` starts (the piece it branches off)? */
function parentOf(own: PiecePath, piece: Piece): boolean {
  const e = own.pointAt(own.length);
  return Math.hypot(e.x - piece.spec.start.x, e.z - piece.spec.start.z) < 0.5;
}

/** The first metres of a piece lie on its junction, beside the track it comes from. */
const JUNCTION_ZONE = 10;
/** Land this near a new track becomes its world's: nothing of another world may stand there. */
const LAND_CLAIM = 90;

/**
 * May this piece be laid among what already stands (see Route's `accept`)?
 * Its tracks must not run through anything on the ground plan, across a road
 * or a river; its tunnel's mountain must not bury anything; its sea or harbour
 * basin must not flood anything; and nothing of another world may stand on the
 * land beside it. A straight piece that does not fit is laid plain instead, a
 * branch leads into another world.
 */
export function pieceFits(piece: Piece, site: SiteMap, siblings: readonly Piece[] = []): boolean {
  const solid = (d: Disc) => d.kind === 'prop' || d.kind === 'big' || d.kind === 'tunnel';
  const shell = shellOf(piece);
  if (!shell.every(([x, z, r]) => site.free(x, z, r, (d) => d.kind === 'room'))) return false;
  // The other branch of the junction, planned just before: neither's mountain on the other's track.
  for (const o of siblings) {
    if (shell.some(([x, z, r]) => nearTracks(o, x, z, r + 2))) return false;
    const other = shellOf(o);
    if (other.some(([x, z, r]) => nearTracks(piece, x, z, r + 2))) return false;
    if (shell.some(([x, z, r]) => other.some(([ox, oz, or]) => Math.hypot(ox - x, oz - z) < r + or)))
      return false;
  }
  const p = new Vector3();
  const L = piece.path.length;
  const mid = SECOND_LAT / 2;
  const checked = new Set<Disc>();
  for (let s = JUNCTION_ZONE; s <= L; s += 4) {
    piece.path.pointAt(s, p);
    const h = piece.path.headingAt(s);
    const x = p.x - Math.sin(h) * mid;
    const z = p.z + Math.cos(h) * mid;
    // The line itself: both tracks and their masts.
    if (!site.free(x, z, TRACK_GAP / 2 + 4, (d) => d.kind === 'room' || d.kind === 'mast')) return false;
    // The land round it becomes this world's wherever this track is the nearest one.
    if (s % 24 > 4) continue;
    for (const d of site.near(x, z, LAND_CLAIM)) {
      if (checked.has(d)) continue;
      checked.add(d);
      if (!solid(d) || site.worldOf(d.owner) === piece.spec.world) continue;
      const own = site.trackOf(d.owner);
      // The piece this one starts from kept its scenery off the branches already (see distanceToFutureBranch).
      if (!own || parentOf(own, piece)) continue;
      if (piece.path.distanceXZ(d.x, d.z, 8) < own.distanceXZ(d.x, d.z, 8) + d.r + 2) return false;
    }
  }
  // The road over a level crossing, out to where the cars queue.
  if (piece.crossingS !== undefined) {
    piece.path.pointAt(piece.crossingS, p);
    const h = piece.path.headingAt(piece.crossingS);
    for (let d = -40; d <= 40; d += 3) {
      const lat = d < 0 ? d + Math.min(0, SECOND_LAT) : d;
      if (!site.free(p.x - Math.sin(h) * lat, p.z + Math.cos(h) * lat, 4.5, (e) => e.kind === 'room'))
        return false;
    }
  }
  if (WORLD_DEFS[piece.spec.world].water) {
    const side = piece.spec.side;
    const parentOwns = (e: Disc) => {
      const t = site.trackOf(e.owner);
      return !!t && parentOf(t, piece);
    };
    // Its sea may flood nothing but more sea (that of the pieces before it in the same run),
    // leaving alone what the piece it starts from has on its beach (the shore keeps round it).
    for (let s = 0; s <= L; s += 16)
      for (let d = 19; d <= 320; d += 16) {
        const lat = outward(side * (d + Math.max(0, (piece.spec.bias !== 0 ? 45 : 0) - s) * 3));
        piece.path.pointAt(s, p);
        const h = piece.path.headingAt(s);
        if (
          !site.free(
            p.x - Math.sin(h) * lat,
            p.z + Math.cos(h) * lat,
            4,
            (e) => (!solid(e) && e.kind !== 'road') || parentOwns(e),
            false,
          )
        )
          return false;
      }
  }
  return true;
}

/**
 * The ground a piece takes as soon as it is planned: the mountain over its
 * tunnel, and on the big moment of a world what that moment needs (its
 * valley's head, its loop).
 */
export function shellOf(piece: Piece): [number, number, number][] {
  return piece.scenic ? [...tunnelShell(piece), ...momentCore(piece)] : tunnelShell(piece);
}

/** Is (x, z) closer than `r` to the centre of either track of a piece? */
export function nearTracks(p: Piece, x: number, z: number, r: number): boolean {
  // Far from the whole piece: no need to look closer.
  const [cx, cz, cr] = p.path.bounds;
  if (Math.hypot(x - cx, z - cz) - cr > r + TRACK_GAP + 1) return false;
  const d = p.path.distanceXZ(x, z, 3);
  if (d < r) return true;
  // The second track is never further than the track gap from ours.
  if (d > r + TRACK_GAP + 0.5) return false;
  return p.path2.distanceXZ(x, z, 3) < r;
}

export interface PieceViewDeps {
  scene: Scene;
  taps: TapRegistry;
  /** All live pieces, used to keep scenery off other tracks. */
  livePieces: () => Piece[];
  /** Persistent side of the current world run. */
  side: 1 | -1;
  fx: Fx;
  /** The ground plan every piece in the scene shares. */
  site: SiteMap;
  /** The child's own station from the workshop, if built (it turns up at every third station or so). */
  ownStation?: () => (OwnStation & { color: number }) | null;
  /** Who waits on a platform: the traveller `look`, or a friend instead (lure.ts). */
  travellerLook?: (piece: Piece, look: TravellerLook) => TravellerLook;
  /** What has grown in a world (only the favourite one grows, lure.ts). */
  grow?: (world: WorldId) => GrowThing[];
  /** Raise hills beside the line (see relief.ts); flat land without (the e2e tests' old seeds). */
  relief?: boolean;
}

type Highlight = 'none' | 'on' | 'off';

/**
 * Everything rendered for one track piece. When the piece leaves the route it
 * stays in the scene until it is behind the train and out of sight (see
 * recycler.ts), and is disposed only then.
 */
export class PieceView {
  readonly group = new Group();
  readonly piece: Piece;
  private rails: Mesh | null = null;
  private readonly owned: Tappable[] = [];
  private readonly materials: { dispose(): void }[] = [];
  private readonly taps: TapRegistry;
  station: StationInfo | null = null;
  /** The level crossing on this piece, if it has one. */
  crossing: CrossingView | null = null;
  /** The light signal beside our track on this piece, if it has one. */
  signal: SignalView | null = null;
  /** This piece's station is the child's own (from the workshop). */
  ownStation = false;
  /** What grew on this piece (its world is the favourite, see grow.ts). */
  readonly grown: GrowThing[] = [];
  /** The cars on the city's avenue, on a piece that has one. */
  streetCars: StreetCars | null = null;
  /** Every road laid on this piece and how its ends end (tests). */
  readonly roads: RoadRecord[] = [];
  /** The river under the bridge and how its ends end, on a piece that has one (tests). */
  river: { ends: readonly string[]; line: readonly [number, number][] } | null = null;
  /** The big moment of its world, on a scenic piece (see scenic/). */
  moment: MomentView | null = null;
  /** The hills raised beside it (see relief.ts). */
  readonly hills: HillRecord[] = [];
  private readonly site: SiteMap;
  private crowd: Crowd | null = null;
  private readonly steps: Generator<void, void, void>;
  /** True once every part is built and shown. */
  ready = false;
  /** World-space bounds of the whole piece with its scenery (known once ready). */
  readonly bounds = new Box3();
  /** Seconds since the piece became visible (its land fades into its world meanwhile). */
  age = 0;

  constructor(piece: Piece, deps: PieceViewDeps) {
    this.piece = piece;
    this.taps = deps.taps;
    this.site = deps.site;
    deps.site.setWorld(piece.spec.id, piece.spec.world, piece.path);
    // Hidden until complete; the work is spread over several frames (see step()).
    this.group.visible = false;
    deps.scene.add(this.group);
    this.lay(deps);
    this.steps = this.build(deps);
  }

  /** Scenery for this piece, merged into one mesh at the end. */
  private readonly b = new GeoBuilder();

  /** Is (x, z) more than `r` metres from every track in the scene (this piece's too)? */
  private offTracks(deps: PieceViewDeps, x: number, z: number, r: number): boolean {
    const live = deps.livePieces();
    for (const p of live) if (nearTracks(p, x, z, r)) return false;
    return live.includes(this.piece) || !nearTracks(this.piece, x, z, r);
  }

  /**
   * The mountain over a tunnel goes onto the ground plan the moment the piece
   * is planned, before anything is built, so the other branch of the junction
   * keeps its river, roads and scenery off it.
   */
  private lay(deps: PieceViewDeps): void {
    const owner = this.piece.spec.id;
    // The realistic land takes its shape from the line (see real/field.ts): from every track, so
    // it never buries another world's (a junction's branch into the next world runs through it).
    if (REAL_ON)
      LAND.add(owner, [
        ...lineSegments(this.piece),
        ...(isReal(this.piece.spec.world)
          ? gorgeSegments(this.piece, this.piece.spec.world === 'desert' ? 26 : 34)
          : []),
      ]);
    for (const [x, z, r] of tunnelShell(this.piece)) deps.site.add(owner, 'tunnel', x, z, r);
    if (this.piece.scenic)
      layMoment(
        this.piece,
        deps.site,
        owner,
        (x, z, r) => deps.site.free(x, z, r) && this.offOtherTracks(deps, x, z, r + 2),
      );
    // The realistic land of the big moments: the canyon cut into it, the peak inside the loop.
    if (this.piece.scenic && isReal(this.piece.spec.world)) {
      const id = this.piece.scenic.id;
      if (id === 'canyon') {
        const v = valleyPlan(this.piece)?.valley.spec;
        if (v) LAND.add(owner, valleySegments(v.line, v.rim, v.floor, v.depth + 4, v.closed, owner));
      } else if (id === 'loop') {
        const pk = loopPeak(this.piece);
        LAND.add(owner, [peakSeg(pk.x, pk.z, pk.radius, pk.height, owner)]);
      }
    }
  }

  /**
   * The river under a bridge, first of all that is built (pieces are built one
   * after another, so the other branch of the junction keeps off it too).
   */
  private *layRiver(deps: PieceViewDeps): Generator<void, void, void> {
    const piece = this.piece;
    const owner = piece.spec.id;
    if (!piece.bridge) return;
    const world = WORLDS[piece.spec.world];
    // The mountains of the other pieces in the scene, laid or not yet (the other branch is laid next).
    const shells = deps
      .livePieces()
      .filter((p) => p !== piece)
      .flatMap((p) => tunnelShell(p));
    // Water may flow across the border into another world's land, but never onto a track or a road.
    const river = yield* buildRiver(
      piece,
      this.b,
      new Rng(piece.spec.seed ^ 0x71ae5),
      (x, z, r, underBridge) =>
        (underBridge ? this.offOtherTracks(deps, x, z, r + 2) : this.offTracks(deps, x, z, r + 2)) &&
        deps.site.free(x, z, r) &&
        shells.every(([sx, sz, sr]) => Math.hypot(sx - x, sz - z) >= sr + r),
      shade(rgbHex(world.env.ground), 0.75),
      world.env.water,
      (x, z) => this.offTracks(deps, x, z, HORIZON),
    );
    if (!river) return;
    this.group.add(river.water);
    for (const [x, z, r] of river.discs) deps.site.add(owner, 'water', x, z, r);
    this.river = { ends: river.ends, line: river.line };
  }

  /** Like `offTracks`, but this piece's own tracks do not count (under its bridge). */
  private offOtherTracks(deps: PieceViewDeps, x: number, z: number, r: number): boolean {
    return !deps.livePieces().some((p) => p !== this.piece && nearTracks(p, x, z, r));
  }

  /** Do the next slice of construction; returns true when the piece is complete. */
  step(): boolean {
    if (this.ready) return true;
    const t0 = performance.now();
    const done = this.steps.next().done;
    PieceView.slowestStep = Math.max(PieceView.slowestStep, performance.now() - t0);
    if (done) {
      this.ready = true;
      this.group.visible = true;
      // It comes out of the haze rather than popping up (see fade.ts).
      this.fade = new Fade(this.group);
    }
    return this.ready;
  }

  /** Fading in after it was built (null once whole). */
  private fade: Fade | null = null;

  /** The longest single slice of construction so far (ms; performance checks). */
  static slowestStep = 0;

  /** Build everything at once (start of the game, tests). */
  finish(): void {
    while (!this.step());
    this.fade?.finish();
    this.fade = null;
  }

  private *build(deps: PieceViewDeps): Generator<void, void, void> {
    const piece = this.piece;
    const rng = new Rng(piece.spec.seed);
    const world = WORLDS[piece.spec.world];
    const groundHex = rgbHex(world.env.ground);
    const b = this.b;
    const glow = new GeoBuilder();
    yield* this.layRiver(deps);
    const real = isReal(piece.spec.world);
    this.real = real;

    if (real) buildRealBallast(piece, b);
    else buildBallast(piece, b, shade(groundHex, 0.86));
    yield;
    const track = real ? buildRealRails(piece, b) : buildRails(piece, b);
    this.rails = track.rails;
    this.group.add(track.rails, track.sleepers);
    yield;
    const wires = buildWires(piece);
    if (wires) this.group.add(wires);
    yield;
    const site = deps.site;
    const owner = piece.spec.id;
    const take = (x: number, z: number, r: number, kind: SiteKind) => site.add(owner, kind, x, z, r);
    const offTracks = (x: number, z: number, r: number) => this.offTracks(deps, x, z, r);
    if (piece.crossingS !== undefined) {
      // The road goes on beyond the horizon, or to a house where something is in its way.
      const hw = ROADS[piece.spec.road ?? 'road'].halfWidth;
      const built = yield* buildCrossing(
        piece,
        b,
        (x, z, r = hw + 0.6) => offTracks(x, z, r + 2.9) && site.free(x, z, r),
        (x, z, r) => this.clearFor(piece, deps, x, z, r),
        (x, z) => offTracks(x, z, HORIZON),
        (x, z) => this.offOtherTracks(deps, x, z, hw + 3.5) && site.free(x, z, hw + 0.6),
      );
      const view = built.view;
      this.crossing = view;
      if (isReal(piece.spec.world))
        LAND.add(
          owner,
          built.roads.flatMap((r) => roadSegments(r.points, r.halfWidth, owner)),
        );
      for (const [x, z, r, kind] of built.blockers) take(x, z, r, kind);
      this.roads.push(...built.roads);
      this.group.add(view.group);
      this.owned.push(
        deps.taps.add(view.group, 'crossing', {
          radius: 4,
          motion: 'none',
          duration: TAP_FLASH_S,
          onTap: () => view.tapped(),
        }),
      );
      yield;
    }
    if (piece.signalS !== undefined) {
      const sig = new SignalView(piece);
      this.signal = sig;
      this.group.add(sig.group);
      take(sig.position.x, sig.position.z, 1.2, 'room');
      this.owned.push(
        deps.taps.add(sig.group, 'signal', { radius: 2.4, motion: 'none', onTap: () => sig.flash() }),
      );
    }
    // Masts keep off every other track in sight (the other branch at a junction) and off the road.
    const mastFree = (x: number, z: number) =>
      !deps.livePieces().some((p) => p !== piece && nearTracks(p, x, z, 2.6)) &&
      !this.crossing?.covers(x, z) &&
      site.free(x, z, 0.6, (d) => d.owner === owner && (d.kind === 'room' || d.kind === 'valley'));
    // In the Christmas world the masts wear garlands and lights, until the wire ends; lamps stand on.
    const festive = piece.spec.world === 'christmas';
    const mastLights = festive ? new MastLights(piece, b) : null;
    buildCatenary(piece, b, {
      tunnelCeiling: TUNNEL_CEILING,
      mastFree,
      onMast: (x, z) => take(x, z, 1.2, 'mast'),
      ...(mastLights ? { onSupport: mastLights.support.bind(mastLights) } : {}),
    });
    mastLights?.build(this.group);
    if (festive) {
      const wire = wireSpan(piece);
      trackLamps(piece, b, glow, mastFree, (x, z) => take(x, z, 1, 'mast'), wire ? wire[1] + 8 : 0);
    }
    yield;

    const ctx: DecorCtx = {
      piece,
      rng,
      b,
      glow,
      group: this.group,
      taps: deps.taps,
      owned: this.owned,
      materials: this.materials,
      side: deps.side,
      fx: deps.fx,
      site,
      owner,
      avenue: null,
      offTracks,
      block: (x, z, r, kind = 'prop') => take(x, z, r, kind),
      clear: (x, z, r) => this.clearFor(piece, deps, x, z, r),
      grow: piece.spec.kind === 'depot' ? [] : (deps.grow?.(piece.spec.world) ?? []),
      grown: this.grown,
      station: null,
      arrive: this.onArrive,
    };
    const blockers: [number, number, number][] = [];

    const style = WORLD_STYLE[piece.spec.world];
    if (piece.bridge) {
      buildTrussBridge(piece, b, style.bridge);
      yield;
      // The river was laid when the piece was planned (see lay); ducks swim on it by the bridge.
      if (this.river) {
        const mid = (piece.bridge.s0 + piece.bridge.s1) / 2;
        const c = piece.path.pointAt(mid);
        riverDucks(ctx, c.x, c.z, piece.path.headingAt(mid));
      }
      yield;
    }
    const scenic = piece.spec.kind === 'scenic';
    if (piece.tunnel && !scenic && real) buildRealTunnel(piece, b, glow);
    else if (piece.tunnel && !scenic) {
      buildTunnel(piece, b, glow, rng, style.tunnel, (x, z, r) => {
        if (!this.clearFor(piece, deps, x, z, r, true)) return false;
        take(x, z, r, 'tunnel');
        return true;
      });
      yield;
    }
    if (piece.viaduct) {
      if (!scenic && real && piece.spec.world === 'desert') buildSteelTrestle(piece, b);
      else if (!scenic && real) buildStoneViaduct(piece, b);
      else if (!scenic) buildViaduct(piece, b, style.viaduct);
      // Keep scenery out from under the arches (they carry both tracks).
      for (let s = piece.viaduct.s0; s <= piece.viaduct.s1; s += 6) {
        const p = piece.path.pointAt(s);
        blockers.push([p.x, p.z, 5]);
        const q = piece.path2.pointAt(piece.path2.length * (s / piece.path.length));
        blockers.push([q.x, q.z, 5]);
      }
      yield;
    }
    if (piece.stationS !== undefined) {
      const own = isMyStationPiece(piece.spec.seed) ? (deps.ownStation?.() ?? null) : null;
      const look = own ? { ...style.station, roof: own.color, wall: own.color } : style.station;
      const info = buildStation(piece, b, glow, look, rng, own);
      this.ownStation = !!own;
      yield;
      if (info) {
        this.station = info;
        ctx.station = info;
        const sign = stationSign(piece, info, WORLD_ICON[piece.spec.world]);
        if (sign) {
          this.group.add(sign);
          this.materials.push({ dispose: sign.userData.dispose as () => void });
        }
        for (let s = info.centre - 26; s <= info.centre + 26; s += 4) {
          const p = piece.path.pointAt(s);
          const h = piece.path.headingAt(s);
          blockers.push([p.x - Math.sin(h) * info.side * 4, p.z + Math.cos(h) * info.side * 4, 5]);
          // Room behind the platform for the camera that shows the doors at a stop.
          if (Math.abs(s - info.centre) <= 18)
            blockers.push([p.x - Math.sin(h) * info.side * 11, p.z + Math.cos(h) * info.side * 11, 5.5]);
        }
        const h = piece.path.headingAt(info.centre);
        const face = Math.atan2(info.side * Math.cos(h), info.side * Math.sin(h));
        const base = travellerLook(new Rng((piece.spec.seed ^ 0x7a1e5) >>> 0));
        const look = deps.travellerLook?.(piece, base) ?? base;
        this.crowd = new Crowd(
          this.group,
          deps.taps,
          this.owned,
          rng,
          info.waiting,
          info.exit,
          face,
          look,
          info.travellerAt,
        );
      }
    }
    if (piece.depotS !== undefined) buildDepot(piece, b, glow);
    yield;
    if (scenic) {
      this.moment = yield* buildMoment({
        piece,
        b,
        glow,
        group: this.group,
        rng: new Rng(piece.spec.seed ^ 0x5ce1c),
        taps: deps.taps,
        owned: this.owned,
        materials: this.materials,
        site,
        owner,
        block: (x, z, r, kind = 'prop') => take(x, z, r, kind),
        offOtherTracks: (x, z, r) => this.offOtherTracks(deps, x, z, r),
      });
      // Nothing beside the line where it runs high on its embankment.
      for (let s = 0; s <= piece.path.length; s += 6) {
        const hgt = piece.path.heightAt(s);
        if (hgt < 1.2 || inRange(piece.viaduct, s, 2) || inRange(piece.tunnel, s, 2)) continue;
        const w = 2.4 + hgt * 1.6;
        for (const lat of [0, SECOND_LAT]) {
          const p = piece.path.pointAt(s);
          const h = piece.path.headingAt(s);
          const side = lat === 0 ? 1 : -1;
          const off = lat + side * (w * 0.6);
          blockers.push([p.x - Math.sin(h) * off, p.z + Math.cos(h) * off, w * 0.55]);
        }
      }
      yield;
    }

    for (const [x, z, r] of blockers) take(x, z, r, 'room');
    // The realistic look: a village round the station (chalets and a church, adobe houses).
    if (real && this.station)
      buildVillage(
        {
          piece,
          b,
          rng: new Rng(piece.spec.seed ^ 0x7111a6e),
          clear: (x, z, r) => this.clearFor(piece, deps, x, z, r),
          block: (x, z, r) => take(x, z, r, 'big'),
        },
        this.station.centre,
      );
    // The land rises into hills beside the line (before the scenery, which keeps off them).
    if (piece.spec.kind !== 'depot' && deps.relief !== false && !isReal(piece.spec.world))
      yield* buildRelief(
        {
          piece,
          b,
          rng: new Rng(piece.spec.seed ^ 0x2e11ef),
          site,
          owner,
          tracks: deps.livePieces,
          branchGap: (x, z) => distanceToFutureBranch(piece, x, z),
        },
        this.hills,
      );
    yield* growDecor(ctx, true);
    yield* decorate(ctx);
    yield;
    yield* growDecor(ctx, false);
    if (ctx.avenue) {
      this.roads.push(...ctx.avenue.roads);
      if (ctx.avenue.trips.length)
        this.streetCars = new StreetCars(ctx.avenue.trips, piece.spec.seed ^ 0x2a7e11, deps.taps, this.group);
    }

    const geo = b.build();
    if (geo) {
      const m = new Mesh(geo, real ? REAL_MAT.scenery : MAT.scenery);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }
    yield;
    const gg = glow.build();
    if (gg) this.group.add(new Mesh(gg, MAT.glow));
    for (const hole of this.moment?.holes ?? []) this.group.add(hole);
    if (this.moment?.wetRails && this.rails) this.rails.material = MAT.railWet;
    if (real && this.rails) this.rails.material = RAIL_MAT;
    yield;
    boundsOf(this.group, this.bounds);
  }

  /**
   * May a thing `r` metres round stand at (x, z)? Clear of every track in the
   * scene, of everything on the ground plan, and on its own world's land:
   * nearer its own track than any track of another world, now or one that
   * may branch off at the end of the piece.
   */
  private clearFor(
    piece: Piece,
    deps: PieceViewDeps,
    x: number,
    z: number,
    r: number,
    /** A peak of this piece's own tunnel mountain: it may stand over its own track and mountain. */
    peak = false,
  ): boolean {
    const live = deps.livePieces();
    for (const p of live) if ((!peak || p !== piece) && nearTracks(p, x, z, r + 3.4)) return false;
    if (!peak && !live.includes(piece) && nearTracks(piece, x, z, r + 3.4)) return false;
    if (!deps.site.free(x, z, r, peak ? (d) => d.owner === piece.spec.id && d.kind === 'tunnel' : undefined))
      return false;
    const own = piece.path.distanceXZ(x, z) + r + LAND_MARGIN;
    for (const p of live) {
      if (p.spec.world === piece.spec.world) continue;
      if (p.path.distanceXZ(x, z) < own) return false;
      // The other branch of this junction: the line beyond it will bend back this way.
      if (p.s0 === piece.s0 && p !== piece && distanceToContinuation(p, x, z) < Math.max(own, r + 8))
        return false;
    }
    return distanceToFutureBranch(piece, x, z) >= own;
  }

  /** What happens when our train stops at this piece's station (see DecorCtx.arrive). */
  private readonly onArrive: (() => void)[] = [];

  /** Our train has stopped at this piece's station (the big Christmas tree lights up). */
  arrive(): void {
    for (const fn of this.onArrive) fn();
  }

  /** Something here reacts to the train stopping (the Christmas world's big tree). */
  get festive(): boolean {
    return this.onArrive.length > 0;
  }

  /** Doors open at this station: travellers who arrived and other passengers get off, others get on. */
  board(doors: Vector3[], inside: Vector3[], alighting: readonly Alighting[] = [], mainDoor = 0): void {
    this.crowd?.board(doors, inside, alighting, mainDoor);
  }

  /** The traveller waiting on this platform (null at other pieces). */
  get travellerLook(): TravellerLook | null {
    return this.crowd?.travellerLook ?? null;
  }

  /** The traveller while still on the platform (for the bubble over them). */
  get travellerOutside(): Object3D | null {
    return this.crowd?.travellerOutside ?? null;
  }

  /** The train has stopped: the traveller steps over beside the door at `spot`. */
  travellerTo(spot: Vector3): void {
    this.crowd?.travellerTo(spot);
  }

  get travellerIn(): boolean {
    return this.crowd?.travellerIn ?? false;
  }

  /** Nobody is still on the way in or out of the train (true for a station without people). */
  get boarded(): boolean {
    return this.crowd?.settled ?? true;
  }

  /** The avenue's cars drive (a car comes and goes only where `hidden` says nobody sees it). */
  updateStreet(dt: number, hidden: (x: number, z: number) => boolean): void {
    if (this.ready) this.streetCars?.update(dt, hidden);
  }

  /** `sFront`: route distance of our train's front (the big moments time things by it). */
  update(dt: number, time: number, sFront?: number): void {
    if (this.ready) this.age += dt;
    if (this.fade?.update(dt)) this.fade = null;
    this.crowd?.update(dt, time);
    this.signal?.update(dt, time);
    if (this.ready) this.moment?.update(dt, time, sFront === undefined ? null : sFront - this.piece.s0);
  }

  /** Built in the realistic look (see real/). */
  private real = false;

  setHighlight(h: Highlight): void {
    if (!this.rails) return;
    const own = this.real ? RAIL_MAT : this.moment?.wetRails ? MAT.railWet : MAT.rail;
    this.rails.material = h === 'on' ? MAT.railOn : h === 'off' ? MAT.railOff : own;
  }

  dispose(scene: Scene): void {
    this.fade?.finish();
    scene.remove(this.group);
    for (const tp of this.owned) this.taps.remove(tp);
    this.group.traverse((o: Object3D) => {
      if (o instanceof InstancedMesh) o.dispose();
      const mesh = o as Mesh;
      if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose();
    });
    for (const m of this.materials) m.dispose();
    this.crossing?.dispose();
    this.signal?.dispose();
    this.streetCars?.dispose();
    this.moment?.dispose();
    this.site.remove(this.piece.spec.id);
    LAND.remove(this.piece.spec.id);
  }
}
