import { Group, InstancedMesh, Mesh, type Object3D, type Scene, type Vector3 } from 'three';
import type { Piece } from '../core/path';
import { Rng } from '../core/rng';
import { WORLDS } from '../core/worlds';
import { decorate, riverDucks, type DecorCtx } from './decor';
import { GeoBuilder } from './kit';
import { MAT, shade } from './materials';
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
import { sweep } from './sweep';
import type { TapRegistry, Tappable } from './tappables';
import { buildCatenary, buildTrackBed } from './trackView';

const rgbHex = (c: { r: number; g: number; b: number }) =>
  (Math.round(c.r * 255) << 16) | (Math.round(c.g * 255) << 8) | Math.round(c.b * 255);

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

/** Everything rendered for one track piece; disposed when the piece leaves the route. */
export class PieceView {
  readonly group = new Group();
  readonly piece: Piece;
  private rails: Mesh | null = null;
  private readonly owned: Tappable[] = [];
  private readonly materials: { dispose(): void }[] = [];
  private readonly taps: TapRegistry;
  station: StationInfo | null = null;
  private crowd: Crowd | null = null;
  private readonly steps: Generator<void, void, void>;
  /** True once every part is built and shown. */
  ready = false;

  constructor(piece: Piece, deps: PieceViewDeps, role: 'chain' | 'candidate') {
    this.piece = piece;
    this.taps = deps.taps;
    // Hidden until complete; the work is spread over several frames (see step()).
    this.group.visible = false;
    deps.scene.add(this.group);
    this.steps = this.build(deps, role);
  }

  /** Do the next slice of construction; returns true when the piece is complete. */
  step(): boolean {
    if (this.ready) return true;
    if (this.steps.next().done) {
      this.ready = true;
      this.group.visible = true;
    }
    return this.ready;
  }

  /** Build everything at once (start of the game, tests). */
  finish(): void {
    while (!this.step());
  }

  private *build(deps: PieceViewDeps, role: 'chain' | 'candidate'): Generator<void, void, void> {
    const piece = this.piece;
    const rng = new Rng(piece.spec.seed);
    const world = WORLDS[piece.spec.world];
    const groundHex = rgbHex(world.env.ground);
    const b = new GeoBuilder();
    const glow = new GeoBuilder();

    const track = buildTrackBed(piece, b, shade(groundHex, 0.86));
    this.rails = track.rails;
    this.group.add(track.rails, track.sleepers, track.wires);
    yield;
    buildCatenary(piece, b, { tunnelCeiling: TUNNEL_CEILING });
    yield;

    const blockers: [number, number, number][] = [];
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
        for (const p of others()) if (p.path.distanceXZ(x, z, 3) < r + 3.4) return false;
        if (!others().includes(piece) && piece.path.distanceXZ(x, z, 3) < r + 3.4) return false;
        return true;
      },
    };

    const style = WORLD_STYLE[piece.spec.world];
    if (piece.bridge) {
      buildTrussBridge(piece, b, style.bridge);
      const river = buildRiver(piece, b, rng, (x, z) => ctx.clear(x, z, 7), shade(groundHex, 0.75));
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
    }
    if (piece.tunnel) buildTunnel(piece, b, glow, rng, style.tunnel);
    if (piece.viaduct) {
      buildViaduct(piece, b, style.viaduct);
      // Keep scenery out from under the arches.
      for (let s = piece.viaduct.s0; s <= piece.viaduct.s1; s += 6) {
        const p = piece.path.pointAt(s);
        blockers.push([p.x, p.z, 5]);
      }
    }
    if (piece.stationS !== undefined) {
      const info = buildStation(piece, b, glow, style.station, rng);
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

    decorate(ctx);
    yield;

    if (role === 'candidate' && piece.spec.bias !== 0)
      this.addGroundPatch(groundHex, Math.sign(piece.spec.bias));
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
  }

  /** Ground of the next world on the outer side of a turning branch, visible before the junction. */
  private addGroundPatch(groundHex: number, outer: number): void {
    const path = this.piece.path;
    const L = path.length;
    const prof = (s: number): [number, number][] => {
      const grow = Math.min(1, Math.max(0, (s - 18) / 40));
      const far = 4 + grow * (62 + Math.sin(s * 0.21) * 8);
      return outer > 0
        ? [
            [far, 0.025],
            [3.2, 0.025],
          ]
        : [
            [-3.2, 0.025],
            [-far, 0.025],
          ];
    };
    const pb = new GeoBuilder();
    pb.triangles(sweep(path, [], { s0: 14, s1: L, step: 4, flat: true, profileAt: prof }), groundHex);
    const g = pb.build();
    if (!g) return;
    const m = new Mesh(g, MAT.patch);
    m.receiveShadow = true;
    this.group.add(m);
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
  }
}
