import { Group, InstancedMesh, Mesh, type Object3D, type Scene } from 'three';
import type { Piece } from '../core/path';
import { Rng } from '../core/rng';
import { WORLDS } from '../core/worlds';
import { decorate, riverDucks, type DecorCtx } from './decor';
import { GeoBuilder } from './kit';
import { MAT, shade } from './materials';
import { buildRiver, buildTrussBridge, buildTunnel, TUNNEL_CEILING } from './structures';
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
}

type Highlight = 'none' | 'on' | 'off';

/** Everything rendered for one track piece; disposed when the piece leaves the route. */
export class PieceView {
  readonly group = new Group();
  readonly piece: Piece;
  private readonly rails: Mesh;
  private readonly owned: Tappable[] = [];
  private readonly materials: { dispose(): void }[] = [];
  private readonly taps: TapRegistry;

  constructor(piece: Piece, deps: PieceViewDeps, role: 'chain' | 'candidate') {
    this.piece = piece;
    this.taps = deps.taps;
    const rng = new Rng(piece.spec.seed);
    const world = WORLDS[piece.spec.world];
    const groundHex = rgbHex(world.env.ground);
    const b = new GeoBuilder();
    const glow = new GeoBuilder();

    const track = buildTrackBed(piece, b, shade(groundHex, 0.86));
    buildCatenary(piece, b, { tunnelCeiling: TUNNEL_CEILING });
    this.rails = track.rails;
    this.group.add(track.rails, track.sleepers, track.wires);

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
      block: (x, z, r) => blockers.push([x, z, r]),
      clear: (x, z, r) => {
        for (const [bx, bz, br] of blockers) if (Math.hypot(bx - x, bz - z) < br + r) return false;
        for (const p of others()) if (p.path.distanceXZ(x, z, 3) < r + 3.4) return false;
        if (!others().includes(piece) && piece.path.distanceXZ(x, z, 3) < r + 3.4) return false;
        return true;
      },
    };

    if (piece.bridge) {
      const steel = piece.spec.world === 'meadow' ? 0xc0392b : 0x2f7d6d;
      buildTrussBridge(piece, b, { steel, pier: 0xa7a29a });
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
    if (piece.tunnel) {
      const snowy = piece.spec.world === 'mountains';
      buildTunnel(piece, b, glow, rng, {
        lining: 0x8d8f93,
        rock: snowy ? 0x8c8580 : 0x7f776c,
        rockDark: 0x736c66,
        cap: snowy ? 0xf4f7fa : null,
        portal: 0xa59c90,
      });
    }

    decorate(ctx);

    if (role === 'candidate' && piece.spec.bias !== 0)
      this.addGroundPatch(groundHex, Math.sign(piece.spec.bias));

    const geo = b.build();
    if (geo) {
      const m = new Mesh(geo, MAT.scenery);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }
    const gg = glow.build();
    if (gg) this.group.add(new Mesh(gg, MAT.glow));
    deps.scene.add(this.group);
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
            [far, 0.05],
            [3.2, 0.05],
          ]
        : [
            [-3.2, 0.05],
            [-far, 0.05],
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

  setHighlight(h: Highlight): void {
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
