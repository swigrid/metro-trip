import { describe, expect, it } from 'vitest';
import { Route, type RouteListener } from '../src/core/route';
import type { Piece } from '../src/core/path';
import type { WorldId } from '../src/core/types';

const WORLDS4: WorldId[] = ['meadow', 'mountains', 'sea', 'city'];

function makeRoute(
  opts: Partial<ConstructorParameters<typeof Route>[0]> = {},
  visited = new Set<WorldId>(['meadow']),
) {
  const live = new Set<number>();
  const log: string[] = [];
  const listener: RouteListener = {
    added: (p) => live.add(p.spec.id),
    removed: (p) => live.delete(p.spec.id),
    committed: (p, from, branch) => log.push(`${from}->${p.spec.world}:${branch}`),
  };
  const route = new Route({
    seed: 1234,
    startWorld: 'meadow',
    worlds: WORLDS4,
    isVisited: (w) => visited.has(w),
    listener,
    ...opts,
  });
  return { route, live, log, visited };
}

describe('Route and junctions', () => {
  it('starts with one piece and two candidates of different worlds', () => {
    const { route, live } = makeRoute();
    expect(route.chain).toHaveLength(1);
    expect(route.candidates?.straight.spec.world).toBe('meadow');
    expect(route.candidates?.turn?.spec.world).not.toBe('meadow');
    expect(live.size).toBe(3);
    expect(route.junctionS).toBeCloseTo(route.chain[0]!.path.length);
  });

  it('goes straight and stays in the same world when nobody taps', () => {
    const { route, log } = makeRoute();
    for (let i = 0; i < 5; i++) route.update(route.junctionS! + 0.01);
    expect(log).toEqual(Array(5).fill('meadow->meadow:straight'));
    expect(route.world).toBe('meadow');
    expect(route.junctionsPassed).toBe(5);
  });

  it('takes the turning branch into a new world when chosen', () => {
    const { route, log } = makeRoute();
    const target = route.candidates!.turn!.spec.world;
    expect(route.setChoice('turn')).toBe(true);
    expect(route.setChoice('turn')).toBe(false);
    route.update(route.junctionS! + 0.01);
    expect(log).toEqual([`meadow->${target}:turn`]);
    expect(route.world).toBe(target);
    expect(route.choice).toBe('straight');
  });

  it('prefers worlds that were not discovered yet', () => {
    const visited = new Set<WorldId>(['meadow', 'mountains', 'sea']);
    const { route } = makeRoute({}, visited);
    expect(route.candidates!.turn!.spec.world).toBe('city');
  });

  it('keeps a bounded number of live pieces and disposes the dropped branch', () => {
    const { route, live } = makeRoute();
    for (let i = 0; i < 40; i++) {
      if (i % 3 === 0) route.setChoice('turn');
      route.update(route.junctionS! + 0.01);
      expect(route.chain.length).toBeLessThanOrEqual(3);
      expect(live.size).toBe(route.chain.length + 2);
    }
  });

  it('continues continuously from piece to piece', () => {
    const { route } = makeRoute();
    for (let i = 0; i < 10; i++) {
      route.setChoice(i % 2 ? 'turn' : 'straight');
      const j = route.junctionS!;
      const before = route.pointAt(j - 0.01);
      route.update(j + 0.001);
      const after = route.pointAt(j + 0.01);
      expect(before.distanceTo(after)).toBeLessThan(0.1);
      expect(Math.abs(route.headingAt(j - 0.3) - route.headingAt(j + 0.3))).toBeLessThan(0.05);
    }
  });

  it('never folds back onto the retained track, whatever the child picks', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { route } = makeRoute({ seed });
      for (let i = 0; i < 120; i++) {
        route.setChoice(i % 2 ? 'turn' : seed % 2 ? 'turn' : 'straight');
        route.update(route.junctionS! + 0.01);
        const pieces: Piece[] = route.allPieces();
        // The newest candidates must keep clear of the oldest retained piece.
        const oldest = pieces[0]!;
        for (const p of pieces.slice(route.chain.length)) {
          const end = p.path.pointAt(p.path.length);
          expect(oldest.path.distanceXZ(end.x, end.z)).toBeGreaterThan(40);
        }
        expect(Math.abs(route.last.spec.end.ang)).toBeLessThan(Math.PI * 0.75);
      }
    }
  });

  it('locates positions on the chosen candidate beyond the junction', () => {
    const { route } = makeRoute();
    route.setChoice('turn');
    const { piece, local } = route.locate(route.junctionS! + 20);
    expect(piece).toBe(route.candidates!.turn);
    expect(local).toBeCloseTo(20);
  });

  it('heads to the depot when asked and then ends', () => {
    const { route, log } = makeRoute({ stations: true });
    route.requestDepot();
    expect(route.tryDepotNow(0)).toBe(true);
    expect(route.hasChoice).toBe(false);
    expect(route.candidates!.straight.spec.kind).toBe('depot');
    expect(route.setChoice('turn')).toBe(false);
    route.update(route.junctionS! + 0.01);
    expect(route.candidates).toBeNull();
    expect(route.junctionS).toBeNull();
    expect(log.at(-1)).toBe('meadow->meadow:straight');
    const stop = route.nextStop(route.last.s0);
    expect(stop?.kind).toBe('depot');
  });

  it('does not swap the junction under the train when it is close', () => {
    const { route } = makeRoute();
    route.requestDepot();
    expect(route.tryDepotNow(route.junctionS! - 30)).toBe(false);
    route.update(route.junctionS! + 0.01);
    expect(route.candidates!.straight.spec.kind).toBe('depot');
  });

  it('builds stations: right after entering a world and regularly after', () => {
    const { route } = makeRoute({ stations: true });
    expect(route.candidates!.straight.spec.kind).toBe('station');
    route.setChoice('turn');
    route.update(route.junctionS! + 0.01);
    expect(route.candidates!.straight.spec.kind).toBe('station');
    let sinceStation = 0;
    for (let i = 0; i < 30; i++) {
      route.update(route.junctionS! + 0.01);
      sinceStation = route.last.spec.kind === 'station' ? 0 : sinceStation + 1;
      expect(sinceStation).toBeLessThanOrEqual(3);
    }
  });

  it('reports the next stop ahead of the train', () => {
    const { route } = makeRoute({ stations: true });
    route.update(route.junctionS! + 0.01);
    const st = route.last;
    const stop = route.nextStop(st.s0);
    expect(stop).toMatchObject({ pieceId: st.spec.id, kind: 'station' });
    expect(stop!.s).toBeCloseTo(st.s0 + st.stationS!);
  });
});

describe('worlds by the water', () => {
  it('always branches inland, away from the sea', () => {
    for (const seed of [11, 12, 13, 14, 15, 16]) {
      const visited = new Set<WorldId>(['meadow', 'mountains', 'city']);
      const { route } = makeRoute({ seed }, visited);
      // Enter the sea world, then check a few junctions in it.
      route.setChoice('turn');
      route.update(route.junctionS! + 0.01);
      expect(route.world).toBe('sea');
      const seaSide = route.last.spec.side;
      for (let i = 0; i < 6; i++) {
        expect(Math.sign(route.candidates!.turn!.spec.bias)).toBe(-seaSide);
        expect(route.candidates!.straight.spec.side).toBe(seaSide);
        route.update(route.junctionS! + 0.01);
      }
    }
  });
});
