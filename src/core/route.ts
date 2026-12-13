import { Vector3 } from 'three';
import { makePiece, type Piece } from './path';
import { Rng } from './rng';
import { BRANCH_BIAS, branchSign, planPiece } from './trackPlan';
import type { PieceKind, WorldId } from './types';
import { reachable, SIDE_WORLD_CHANCE, WORLDS } from './worlds';
import { SCENIC } from './scenic';

export type Branch = 'straight' | 'turn';

export interface Candidates {
  /** Continues in the current world; taken when nobody taps. */
  straight: Piece;
  /** Leads into another world; null when heading home to the depot. */
  turn: Piece | null;
}

/**
 * Why a piece left the route: the branch the train did not take, track the
 * train has left behind, or a candidate replaced before the train got there
 * (the way home to the depot).
 */
export type RemoveReason = 'dropped' | 'passed' | 'replaced';

export interface RouteListener {
  added?(piece: Piece, role: 'chain' | 'candidate'): void;
  /** The piece is no longer part of the route; its scenery may stay until it is out of sight. */
  removed?(piece: Piece, why: RemoveReason): void;
  committed?(taken: Piece, fromWorld: WorldId, branch: Branch): void;
}

export interface RouteOptions {
  seed: number;
  startWorld: WorldId;
  worlds: readonly WorldId[];
  /** Returns true when the world was already discovered (unvisited worlds are preferred). */
  isVisited: (w: WorldId) => boolean;
  /** Generate stations (one right after entering a world, then about every third piece). */
  stations?: boolean;
  /** How many committed pieces stay alive behind the train. */
  keep?: number;
  listener?: RouteListener;
  /**
   * May this candidate be laid here? (The game says no to a tunnel whose
   * mountain would stand on a road or a river already there.) One that may
   * not is planned again as plain track.
   */
  accept?: (piece: Piece, siblings?: readonly Piece[]) => boolean;
  /**
   * Worlds the travellers on board want to go to. A junction offers one of
   * them as its branch now and then (`WANTED_CHANCE`), and at the latest at
   * the junction after one that did not.
   */
  wanted?: () => readonly WorldId[];
  /**
   * Lay the big moment of each world (scenic.ts): once per ride through a
   * world, as the straight on of the first junction after its first station.
   */
  scenic?: () => boolean;
}

export interface StopPoint {
  pieceId: number;
  /** Route distance of the platform centre / depot stop. */
  s: number;
  kind: 'station' | 'depot';
}

const STATION_EVERY = 3;
/** A junction leads into a world a traveller wants to go to this often (see `RouteOptions.wanted`). */
export const WANTED_CHANCE = 0.6;
/** The junction's buttons appear this far before it (metres). */
export const JUNCTION_SHOW = 78;

/**
 * The endless track: a short chain of committed pieces followed by the two
 * candidates of the upcoming junction. Rendering subscribes via the listener.
 */
export class Route {
  readonly chain: Piece[] = [];
  candidates: Candidates | null = null;
  choice: Branch = 'straight';
  junctionsPassed = 0;

  private readonly rng: Rng;
  private readonly opts: Required<Omit<RouteOptions, 'listener' | 'accept' | 'wanted' | 'scenic'>> & {
    listener: RouteListener;
    accept?: (piece: Piece, siblings?: readonly Piece[]) => boolean;
    wanted?: () => readonly WorldId[];
    scenic?: () => boolean;
  };
  /**
   * The ride through the current world: its big moment is still to come
   * (`scenicDue`), once the train has passed a station in it (`runStation`).
   */
  private scenicDue = true;
  private runStation = false;
  /** Big moments the train has ridden through (tests, debugging). */
  scenicPassed = 0;
  /** The last junction planned did not lead where a traveller wanted to go. */
  private missedWanted = false;
  /** The last junction planned in a world with a side world (see `WorldDef.from`) did not lead into it. */
  private missedSide = false;
  private nextId = 1;
  private depotRequested = false;
  /** Pieces since the last station, as it will be after each candidate is taken. */
  private readonly sinceStation = new Map<number, number>();

  constructor(options: RouteOptions) {
    this.opts = { stations: false, keep: 3, listener: {}, ...options };
    this.rng = new Rng(options.seed);
    const first = makePiece(
      planPiece({
        id: this.nextId++,
        world: options.startWorld,
        kind: 'plain',
        start: { x: 0, z: 0, ang: 0 },
        bias: 0,
        rng: this.rng.fork(0),
      }),
      0,
    );
    this.sinceStation.set(first.spec.id, this.opts.stations ? STATION_EVERY : 0);
    this.runStation = !this.opts.stations;
    this.chain.push(first);
    this.opts.listener.added?.(first, 'chain');
    this.buildCandidates();
  }

  get last(): Piece {
    return this.chain[this.chain.length - 1]!;
  }

  get world(): WorldId {
    return this.last.spec.world;
  }

  /** Route distance of the upcoming junction, or null when the route ends (depot). */
  get junctionS(): number | null {
    return this.candidates ? this.last.s0 + this.last.path.length : null;
  }

  get endS(): number {
    const c = this.chosenCandidate();
    return c ? c.s0 + c.path.length : this.last.s0 + this.last.path.length;
  }

  /** True when the upcoming junction offers a choice (not on the way to the depot). */
  get hasChoice(): boolean {
    return !!this.candidates?.turn;
  }

  chosenCandidate(): Piece | null {
    if (!this.candidates) return null;
    return this.choice === 'turn' && this.candidates.turn ? this.candidates.turn : this.candidates.straight;
  }

  setChoice(branch: Branch): boolean {
    if (!this.candidates?.turn && branch === 'turn') return false;
    if (this.choice === branch) return false;
    this.choice = branch;
    return true;
  }

  /** Ask the route to lead to the depot; it takes effect at the next junction that is far enough. */
  requestDepot(): void {
    this.depotRequested = true;
  }

  /** Replace the candidates with the depot right away if the train is still far from the junction. */
  tryDepotNow(sFront: number, minDistance = 90): boolean {
    const j = this.junctionS;
    if (!this.depotRequested || j === null || !this.candidates?.turn) return false;
    if (j - sFront < minDistance) return false;
    this.dropCandidates();
    this.buildCandidates();
    return true;
  }

  /**
   * The upcoming junction leads into a world that is closed now (the parent
   * switched it off): plan it again while the train is still far from it.
   * Returns true when it was planned again.
   */
  replanClosed(sFront: number, minDistance = 90): boolean {
    const j = this.junctionS;
    const turn = this.candidates?.turn;
    if (j === null || !turn || this.opts.worlds.includes(turn.spec.world)) return false;
    if (j - sFront < minDistance) {
      // Too near to lay another branch: the train goes straight on.
      this.setChoice('straight');
      return false;
    }
    this.dropCandidates();
    this.buildCandidates();
    return true;
  }

  /** Advance bookkeeping for the train front at route distance `sFront`. */
  update(sFront: number): Piece | null {
    const j = this.junctionS;
    if (j === null || sFront < j) return null;
    return this.commit();
  }

  commit(): Piece {
    const c = this.candidates;
    if (!c) throw new Error('No junction to commit');
    const branch: Branch = this.choice === 'turn' && c.turn ? 'turn' : 'straight';
    const take = branch === 'turn' ? c.turn! : c.straight;
    const drop = branch === 'turn' ? c.straight : c.turn;
    const fromWorld = this.world;
    if (drop) this.removePiece(drop, 'dropped');
    this.chain.push(take);
    this.junctionsPassed++;
    // Into another world: a new ride through it, with its big moment still to come.
    if (take.spec.world !== fromWorld) {
      this.scenicDue = true;
      this.runStation = !this.opts.stations;
    }
    if (take.spec.kind === 'station') this.runStation = true;
    if (take.spec.kind === 'scenic') {
      this.scenicDue = false;
      this.scenicPassed++;
    }
    while (this.chain.length > this.opts.keep) this.removePiece(this.chain.shift()!, 'passed');
    this.candidates = null;
    this.choice = 'straight';
    this.opts.listener.committed?.(take, fromWorld, branch);
    if (take.spec.kind !== 'depot') this.buildCandidates();
    return take;
  }

  /** Find the piece under route distance `s` (chain first, then the chosen candidate). */
  locate(s: number): { piece: Piece; local: number } {
    for (let i = this.chain.length - 1; i >= 0; i--) {
      const p = this.chain[i]!;
      if (s >= p.s0) {
        const end = p.s0 + p.path.length;
        if (s <= end || i < this.chain.length - 1) return { piece: p, local: Math.min(s, end) - p.s0 };
        const cand = this.chosenCandidate();
        if (!cand) return { piece: p, local: p.path.length };
        return { piece: cand, local: Math.min(s - cand.s0, cand.path.length) };
      }
    }
    const first = this.chain[0]!;
    return { piece: first, local: 0 };
  }

  pointAt(s: number, out = new Vector3()): Vector3 {
    const { piece, local } = this.locate(s);
    return piece.path.pointAt(local, out);
  }

  headingAt(s: number): number {
    const { piece, local } = this.locate(s);
    return piece.path.headingAt(local);
  }

  /** Next station or depot stop at or ahead of `sFront - tolerance`. */
  nextStop(sFront: number, tolerance = 1): StopPoint | null {
    const pieces = [...this.chain];
    const cand = this.chosenCandidate();
    if (cand) pieces.push(cand);
    for (const p of pieces) {
      const local = p.stationS ?? p.depotS;
      if (local === undefined) continue;
      const s = p.s0 + local;
      // The depot is the end of the line: never let the train run past it.
      const depot = p.depotS !== undefined;
      if (depot || s >= sFront - tolerance)
        return { pieceId: p.spec.id, s, kind: depot ? 'depot' : 'station' };
    }
    return null;
  }

  /** All live pieces (chain and candidates). */
  allPieces(): Piece[] {
    const out = [...this.chain];
    if (this.candidates) {
      out.push(this.candidates.straight);
      if (this.candidates.turn) out.push(this.candidates.turn);
    }
    return out;
  }

  private removePiece(p: Piece, why: RemoveReason): void {
    this.sinceStation.delete(p.spec.id);
    this.opts.listener.removed?.(p, why);
  }

  private dropCandidates(): void {
    if (!this.candidates) return;
    this.removePiece(this.candidates.straight, 'replaced');
    if (this.candidates.turn) this.removePiece(this.candidates.turn, 'replaced');
    this.candidates = null;
    this.choice = 'straight';
  }

  /**
   * Pick the world behind the turning branch: now and then one a traveller
   * wants to go to (or the way there, for a side world off another one),
   * often the side world off this one (the Christmas world off the snowy
   * mountains), otherwise preferring undiscovered worlds.
   */
  pickOtherWorld(current: WorldId, tried: ReadonlySet<WorldId> = new Set()): WorldId {
    const all = this.opts.worlds.filter((w) => reachable(w, current));
    const others = all.some((w) => !tried.has(w)) ? all.filter((w) => !tried.has(w)) : all;
    const want = this.wantedFrom(current).filter((w) => others.includes(w));
    if (want.length && (this.missedWanted || this.rng.chance(WANTED_CHANCE))) return this.rng.pick(want);
    const side = others.filter((w) => WORLDS[w].from === current);
    if (side.length && (this.missedSide || this.rng.chance(SIDE_WORLD_CHANCE))) return this.rng.pick(side);
    const unseen = others.filter((w) => !this.opts.isVisited(w));
    return this.rng.pick(unseen.length ? unseen : others);
  }

  /**
   * Where the travellers on board want to go, as a junction in `current` can
   * lead: a side world they want lies behind its own world, so that one.
   */
  private wantedFrom(current: WorldId): WorldId[] {
    const hop = (w: WorldId): WorldId => (reachable(w, current) ? w : (WORLDS[w].from ?? w));
    return [...new Set((this.opts.wanted?.() ?? []).map(hop))].filter((w) => w !== current);
  }

  private kindFor(world: WorldId, since: number): PieceKind {
    if (this.opts.stations && since >= STATION_EVERY) return 'station';
    const entries = Object.entries(WORLDS[world].kinds) as [PieceKind, number][];
    return this.rng.weighted(entries.filter(([k]) => this.opts.stations || k !== 'station'));
  }

  private buildCandidates(): void {
    const last = this.last;
    const s0 = last.s0 + last.path.length;
    const since = this.sinceStation.get(last.spec.id) ?? 0;
    // A side world the parent has switched off: straight on leads back into its own world.
    const here = last.spec.world;
    const world = this.opts.worlds.includes(here) ? here : (WORLDS[here].from ?? here);

    if (this.depotRequested) {
      const depot = this.plan(world, 'depot', 0, s0, last.spec.side);
      this.sinceStation.set(depot.spec.id, 0);
      this.candidates = { straight: depot, turn: null };
      this.opts.listener.added?.(depot, 'candidate');
      return;
    }

    // Along the sea or the harbour the branch always leaves inland, in the city away from the avenue.
    const away = WORLDS[world].water || WORLDS[world].avenue;
    let sign = away ? (-last.spec.side as 1 | -1) : branchSign(last.spec.end.ang, this.rng);
    const drawn = this.kindFor(world, since);
    // The world's big moment, once a station of this ride through it is behind: its branch
    // turns off the side away from what the moment needs room for.
    const big = SCENIC[world];
    const scenic =
      !!big && drawn !== 'station' && this.scenicDue && this.runStation && !!this.opts.scenic?.();
    if (scenic && !away) sign = big.branch;
    const straightKind = scenic ? 'scenic' : drawn;
    let straight = this.plan(world, straightKind, 0, s0, last.spec.side);
    // One that does not fit among what stands there (a tunnel whose mountain, or a track that
    // would run through the scenery of a branch left behind): plain track, bending another way.
    for (let k = 1; k <= 3 && this.opts.accept && !this.opts.accept(straight); k++) {
      this.nextId--;
      straight = this.plan(
        world,
        k === 1 && straightKind === 'station' ? 'station' : 'plain',
        0,
        s0,
        last.spec.side,
        k,
      );
    }
    this.sinceStation.set(straight.spec.id, straight.spec.kind === 'station' ? 0 : since + 1);

    // Into a world whose land, water or mountain fits beside what already stands there.
    const tried = new Set<WorldId>();
    let turn: Piece | null = null;
    // Where the land is free on the branch's side; else, unless water or the avenue holds that
    // side, off to the other side instead.
    const sides: (1 | -1)[] = away ? [sign] : [sign, -sign as 1 | -1];
    let fallback: [WorldId, 1 | -1] | null = null;
    // ...and turning off less sharply, so it keeps further from the branch left at the last junction.
    for (const sg of sides)
      for (const bias of [BRANCH_BIAS, BRANCH_BIAS * 0.6]) {
        if (turn) break;
        tried.clear();
        for (let k = 0; k < 4 && !turn; k++) {
          const w = this.pickOtherWorld(world, tried);
          tried.add(w);
          fallback ??= [w, sg];
          const id = this.nextId;
          const t = this.plan(w, WORLDS[w].signature, sg * bias, s0, sg);
          if (!this.opts.accept || this.opts.accept(t, [straight])) turn = t;
          else this.nextId = id;
        }
      }
    // Nothing fits as it is: plain track into the first world tried (no mountain, no river), and
    // the straight on without its mountain either, so neither buries the other's track.
    if (!turn) {
      if (straight.tunnel || straight.scenic) {
        const id = this.nextId;
        this.nextId = straight.spec.id;
        straight = this.plan(world, 'plain', 0, s0, last.spec.side);
        this.nextId = id;
      }
      turn = this.plan(fallback![0], 'plain', fallback![1] * BRANCH_BIAS, s0, fallback![1]);
    }
    // Entering a new world: the next piece in it will be a station.
    this.sinceStation.set(turn.spec.id, this.opts.stations ? STATION_EVERY : 0);
    const wanted = this.wantedFrom(world).filter((w) => this.opts.worlds.includes(w));
    this.missedWanted = wanted.length > 0 && !wanted.includes(turn.spec.world);
    const sideWorlds = this.opts.worlds.filter((w) => WORLDS[w].from === world);
    this.missedSide = sideWorlds.length > 0 && !sideWorlds.includes(turn.spec.world);

    this.candidates = { straight, turn };
    this.choice = 'straight';
    this.opts.listener.added?.(straight, 'candidate');
    this.opts.listener.added?.(turn, 'candidate');
  }

  private plan(world: WorldId, kind: PieceKind, bias: number, s0: number, side: 1 | -1, retry = 0): Piece {
    const id = this.nextId++;
    const rng = this.rng.fork(id + retry * 7919);
    const piece = makePiece(
      planPiece({
        id,
        world,
        kind,
        start: { ...this.last.spec.end },
        bias,
        side,
        rng,
        after: this.last.spec.world,
      }),
      s0,
    );
    // Never a light signal right after another one: at most one every two pieces. And none on
    // the way into a steam world, where the train changes and its film shot runs (nothing stops it).
    if (this.last.signalS !== undefined) delete piece.signalS;
    if (WORLDS[world].steam && !WORLDS[this.last.spec.world].steam) delete piece.signalS;
    return piece;
  }
}
