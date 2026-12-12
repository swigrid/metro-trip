/*
 * A ride through the generated world without a screen: the route grows as in
 * the game, every piece builds its scenery on the shared ground plan, and the
 * pieces the train has left stay a while (as in the game, until they are out
 * of sight). After every junction the whole scene can be inspected.
 */
import { Scene } from 'three';
import type { Piece } from '../src/core/path';
import { Rng } from '../src/core/rng';
import { Route } from '../src/core/route';
import { SiteMap } from '../src/core/site';
import type { WorldId } from '../src/core/types';
import { ENABLED_WORLDS } from '../src/core/worlds';
import { Fx } from '../src/render/fx';
import { PieceView, pieceFits } from '../src/render/pieceView';
import { TapRegistry } from '../src/render/tappables';

export interface SceneState {
  /** Every piece built and still in the scene (the route's and those left behind). */
  views: PieceView[];
  /** Every track in the scene. */
  tracks: Piece[];
  site: SiteMap;
  /** The pieces of the route ahead, in order (to follow the avenue from one to the next). */
  chain: Piece[];
}

/** Pieces left behind stay this many junctions (the game keeps them until out of sight). */
const KEEP_LEFT = 5;

export function rideScenery(
  world: WorldId,
  seed: number,
  junctions: number,
  turnChance: number,
  inspect: (s: SceneState, junction: number) => void,
  /** Lay the big moments of the worlds (scenic.ts), as the game does. */
  scenic = false,
): void {
  const scene = new Scene();
  const taps = new TapRegistry();
  const fx = new Fx(scene);
  const site = new SiteMap();
  const views = new Map<number, PieceView>();
  const left: PieceView[] = [];
  const pending: Piece[] = [];
  const rng = new Rng(seed * 31 + 7);
  let route: Route | null = null;
  const live = () => [...(route?.allPieces() ?? []), ...left.map((v) => v.piece)];
  // As in the game: every new piece is planned (and lays its river or mountain) first, then built.
  const build = () => {
    const made = pending.splice(0).map((p) => {
      const v = new PieceView(p, { scene, taps, livePieces: live, side: p.spec.side, fx, site });
      views.set(p.spec.id, v);
      return v;
    });
    for (const v of made) v.finish();
  };
  route = new Route({
    seed,
    startWorld: world,
    worlds: ENABLED_WORLDS,
    isVisited: () => false,
    stations: true,
    scenic: () => scenic,
    accept: (p, sib) => pieceFits(p, site, sib),
    listener: {
      added: (p) => pending.push(p),
      removed: (p, why) => {
        const v = views.get(p.spec.id);
        if (!v) return;
        views.delete(p.spec.id);
        if (why === 'replaced') {
          v.dispose(scene);
          return;
        }
        left.push(v);
        while (left.length > KEEP_LEFT) left.shift()!.dispose(scene);
      },
    },
  });
  build();
  const state = (): SceneState => ({
    views: [...views.values(), ...left],
    tracks: live(),
    site,
    chain: [...route!.chain, ...(route!.chosenCandidate() ? [route!.chosenCandidate()!] : [])],
  });
  inspect(state(), 0);
  for (let j = 1; j <= junctions; j++) {
    if (rng.chance(turnChance)) route.setChoice('turn');
    route.commit();
    build();
    inspect(state(), j);
  }
  for (const v of [...views.values(), ...left]) v.dispose(scene);
}
