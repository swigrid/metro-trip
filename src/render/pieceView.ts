import { Box3, Group, InstancedMesh, Mesh, type Object3D, type Scene, type Vector3 } from 'three';
import { TRACK_GAP } from '../core/doubleTrack';
import type { Piece } from '../core/path';
import { Rng } from '../core/rng';
import { WORLDS } from '../core/worlds';
import { decorate, riverDucks, type DecorCtx } from './decor';
import { GeoBuilder } from './kit';
import { MAT, shade } from './materials';
import { boundsOf } from './recycler';
import { Crowd } from './crowd';
import type { Fx } from './fx';
import {
  buildDepot,
  buildRiver,
  buildStation,
  buildTrussBridge,
  buildTunnel,
  buildViaduct,
  stationSign,
  TUNNEL_CEILING,
  type StationInfo,
} from './structures';
import { WORLD_STYLE } from './worldStyles';
import { WORLD_ICON } from '../ui/icons';
import type { TapRegistry, Tappable } from './tappables';
import { buildBallast, buildCatenary, buildRails, buildWires } from './trackView';
import { buildCrossing, TAP_FLASH_S, type CrossingView } from './crossingView';
import { ROADS } from '../core/crossing';

const rgbHex = (c: { r: number; g: number; b: number }) =>
  (Math.round(c.r * 255) << 16) | (Math.round(c.g * 255) << 8) | Math.round(c.b * 255);

/** Is (x, z) closer than `r` to the centre of either track of a piece? */
export function nearTracks(p: Piece, x: number, z: number, r: number): boolean {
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
    // Hidden until complete; the work is spread over several frames (see step()).
    this.group.visible = false;
    deps.scene.add(this.group);
    this.steps = this.build(deps);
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
    }
    return this.ready;
  }

  /** The longest single slice of construction so far (ms; performance checks). */
  static slowestStep = 0;

  /** Build everything at once (start of the game, tests). */
  finish(): void {
    while (!this.step());
  }

  private *build(deps: PieceViewDeps): Generator<void, void, void> {
    const piece = this.piece;
    const rng = new Rng(piece.spec.seed);
    const world = WORLDS[piece.spec.world];
    const groundHex = rgbHex(world.env.ground);
    const b = new GeoBuilder();
    const glow = new GeoBuilder();

    buildBallast(piece, b, shade(groundHex, 0.86));
    yield;
    const track = buildRails(piece, b);
    this.rails = track.rails;
    this.group.add(track.rails, track.sleepers);
    yield;
    this.group.add(buildWires(piece));
    yield;
    const blockers: [number, number, number][] = [];
    if (piece.crossingS !== undefined) {
      // The road goes as far as it can before another track; the scenery keeps off it.
      const hw = ROADS[piece.spec.road ?? 'road'].halfWidth;
      const built = yield* buildCrossing(
        piece,
        b,
        (x, z) => !deps.livePieces().some((p) => nearTracks(p, x, z, hw + 3.5)),
      );
      const view = built.view;
      this.crossing = view;
      blockers.push(...built.blockers);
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
    // Masts keep off every other track in sight (the other branch at a junction) and off the road.
    buildCatenary(piece, b, {
      tunnelCeiling: TUNNEL_CEILING,
      mastFree: (x, z) =>
        !deps.livePieces().some((p) => p !== piece && nearTracks(p, x, z, 2.6)) &&
        !this.crossing?.covers(x, z),
    });
    yield;

    const others = () => deps.livePieces();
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
      block: (x, z, r) => blockers.push([x, z, r]),
      clear: (x, z, r) => {
        for (const [bx, bz, br] of blockers) if (Math.hypot(bx - x, bz - z) < br + r) return false;
        const live = others();
        for (const p of live) if (nearTracks(p, x, z, r + 3.4)) return false;
        if (!live.includes(piece) && nearTracks(piece, x, z, r + 3.4)) return false;
        return true;
      },
    };

    const style = WORLD_STYLE[piece.spec.world];
    if (piece.bridge) {
      buildTrussBridge(piece, b, style.bridge);
      yield;
      const river = buildRiver(
        piece,
        b,
        rng,
        (x, z) => ctx.clear(x, z, 7),
        shade(groundHex, 0.75),
        world.env.water,
      );
      if (river) {
        this.group.add(river.water);
        const mid = (piece.bridge.s0 + piece.bridge.s1) / 2;
        const c = piece.path.pointAt(mid);
        for (let d = -100; d <= 100; d += 8) {
          const h = piece.path.headingAt(mid);
          blockers.push([c.x - Math.sin(h) * d, c.z + Math.cos(h) * d, 8]);
        }
        riverDucks(ctx, c.x, c.z, piece.path.headingAt(mid));
      }
      yield;
    }
    if (piece.tunnel) {
      buildTunnel(piece, b, glow, rng, style.tunnel);
      yield;
    }
    if (piece.viaduct) {
      buildViaduct(piece, b, style.viaduct);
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
      const info = buildStation(piece, b, glow, style.station, rng);
      yield;
      if (info) {
        this.station = info;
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
        this.crowd = new Crowd(this.group, deps.taps, this.owned, rng, info.waiting, info.exit, face);
      }
    }
    if (piece.depotS !== undefined) buildDepot(piece, b, glow);
    yield;

    yield* decorate(ctx);
    yield;

    const geo = b.build();
    if (geo) {
      const m = new Mesh(geo, MAT.scenery);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }
    yield;
    const gg = glow.build();
    if (gg) this.group.add(new Mesh(gg, MAT.glow));
    yield;
    boundsOf(this.group, this.bounds);
  }

  /** Doors open at this station: passengers get off and on. */
  board(doors: Vector3[], inside: Vector3[]): void {
    this.crowd?.board(doors, inside);
  }

  /** Nobody is still on the way in or out of the train (true for a station without people). */
  get boarded(): boolean {
    return this.crowd?.settled ?? true;
  }

  update(dt: number, time: number): void {
    if (this.ready) this.age += dt;
    this.crowd?.update(dt, time);
  }

  setHighlight(h: Highlight): void {
    if (!this.rails) return;
    this.rails.material = h === 'on' ? MAT.railOn : h === 'off' ? MAT.railOff : MAT.rail;
  }

  dispose(scene: Scene): void {
    scene.remove(this.group);
    for (const tp of this.owned) this.taps.remove(tp);
    this.group.traverse((o: Object3D) => {
      if (o instanceof InstancedMesh) o.dispose();
      const mesh = o as Mesh;
      if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose();
    });
    for (const m of this.materials) m.dispose();
    this.crossing?.dispose();
  }
}
