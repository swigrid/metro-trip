/*
 * What would look wrong in the scene, found by measuring: things standing on
 * a track, in a road or in the water, on top of each other or on another
 * world's land; roads that run across a track without a level crossing or end
 * in the middle of nowhere; rivers that just stop.
 */
import { HORIZON } from '../src/core/roads';
import { inStrip, type Disc } from '../src/core/site';
import { nearTracks } from '../src/render/pieceView';
import type { SceneState } from './sceneryRide';
import { WORLDS } from '../src/core/worlds';

export interface Finding {
  rule: string;
  world: string;
  piece: number;
  x: number;
  z: number;
  detail?: string;
}

/**
 * How far beyond the fog (positive) or inside it (negative) a point is, seen
 * from anywhere along any track: the camera stays close to the train, and on
 * each track it looks through that world's fog (a little extra for the camera
 * standing off the track).
 */
function hazeMargin(s: SceneState, x: number, z: number): number {
  let m = Infinity;
  for (const p of s.tracks)
    m = Math.min(m, p.path.distanceXZ(x, z, 1) - WORLDS[p.spec.world].env.fogFar - 10);
  return m;
}
/** Clearance of scenery from the centre of a track (the generator keeps 3.4 m). */
const TRACK_ROOM = 3.2;
const SOLID = new Set(['prop', 'big', 'tunnel']);

export function audit(s: SceneState): Finding[] {
  const out: Finding[] = [];
  const worldOf = new Map(s.views.map((v) => [v.piece.spec.id, v.piece.spec.world]));
  const viewOf = new Map(s.views.map((v) => [v.piece.spec.id, v]));
  const add = (rule: string, d: { x: number; z: number }, owner: number, detail?: string) =>
    out.push({
      rule,
      world: worldOf.get(owner) ?? '?',
      piece: owner,
      x: d.x,
      z: d.z,
      ...(detail ? { detail } : {}),
    });

  const discs: Disc[] = [];
  for (const v of s.views) discs.push(...s.site.discsOf(v.piece.spec.id));
  // A simple grid, so every pair nearby is looked at once.
  const CELL = 16;
  const grid = new Map<string, Disc[]>();
  for (const d of discs)
    for (let ix = Math.floor((d.x - d.r) / CELL); ix <= Math.floor((d.x + d.r) / CELL); ix++)
      for (let iz = Math.floor((d.z - d.r) / CELL); iz <= Math.floor((d.z + d.r) / CELL); iz++) {
        const k = `${ix},${iz}`;
        const l = grid.get(k);
        if (l) l.push(d);
        else grid.set(k, [d]);
      }
  const near = (d: Disc): Set<Disc> => {
    const res = new Set<Disc>();
    for (let ix = Math.floor((d.x - d.r) / CELL); ix <= Math.floor((d.x + d.r) / CELL); ix++)
      for (let iz = Math.floor((d.z - d.r) / CELL); iz <= Math.floor((d.z + d.r) / CELL); iz++)
        for (const e of grid.get(`${ix},${iz}`) ?? []) if (e !== d) res.add(e);
    return res;
  };

  for (const d of discs) {
    if (!SOLID.has(d.kind)) continue;
    const own = viewOf.get(d.owner)!.piece;
    // On or right beside a track (any track in the scene, also one laid later).
    for (const p of s.tracks)
      if (
        (d.kind !== 'tunnel' || p !== own) &&
        nearTracks(p, d.x, d.z, d.r + (d.kind === 'tunnel' ? 0 : TRACK_ROOM))
      ) {
        add('on a track', d, d.owner, `${d.kind} r=${d.r.toFixed(1)} track of ${p.spec.world}#${p.spec.id}`);
        break;
      }
    // In the sea or the harbour basin.
    for (const st of s.site.strips)
      if (inStrip(st, d.x, d.z, d.r - 1)) {
        add(
          'in the water',
          d,
          d.owner,
          `${d.kind} r=${d.r.toFixed(1)} sea of ${worldOf.get(st.owner)}#${st.owner}`,
        );
        break;
      }
    // On top of a road, a river, a mast or another thing.
    for (const e of near(d)) {
      if (e.kind === 'room') continue;
      if (Math.hypot(e.x - d.x, e.z - d.z) >= d.r + e.r - 0.1) continue;
      if (SOLID.has(e.kind) && e.owner === d.owner && e.x === d.x && e.z === d.z) continue;
      // One mountain is many discs.
      if (d.kind === 'tunnel' && e.kind === 'tunnel' && e.owner === d.owner) continue;
      const rule =
        e.kind === 'road'
          ? 'on a road'
          : e.kind === 'water'
            ? 'in a river'
            : e.kind === 'mast'
              ? 'on a mast'
              : 'overlap';
      if (rule === 'overlap' && (d.owner > e.owner || (d.owner === e.owner && d.x > e.x))) continue;
      add(rule, d, d.owner, `${d.kind} r=${d.r.toFixed(1)} vs ${e.kind} r=${e.r.toFixed(1)} of #${e.owner}`);
    }
    // On another world's land: nearer a track of another world than its own.
    const mine = own.path.distanceXZ(d.x, d.z, 1);
    for (const p of s.tracks)
      if (p.spec.world !== own.spec.world && p.path.distanceXZ(d.x, d.z, 1) < mine - 1) {
        add('on foreign land', d, d.owner, `${d.kind} of ${own.spec.world} on ${p.spec.world}#${p.spec.id}`);
        break;
      }
  }

  // Roads: never across a track but at their own crossing, never in water, and every end leads somewhere.
  for (const v of s.views)
    for (const road of v.roads) {
      const crossing = road.name === 'crossing' ? v.crossing?.focus.centre : undefined;
      let across = false;
      for (const q of road.points) {
        if (across) break;
        for (const p of s.tracks) {
          if (!nearTracks(p, q.x, q.z, road.halfWidth + 1)) continue;
          if (crossing && p === v.piece && Math.hypot(q.x - crossing.x, q.z - crossing.z) < 12) continue;
          add('road across a track', q, v.piece.spec.id, `${road.name} over ${p.spec.world}#${p.spec.id}`);
          across = true;
          break;
        }
        if (!across)
          for (const st of s.site.strips)
            if (inStrip(st, q.x, q.z, road.halfWidth * 0.5)) {
              add('road in the water', q, v.piece.spec.id, road.name);
              across = true;
              break;
            }
      }
      road.ends.forEach((end, k) => {
        const e = k === 0 ? road.points[0]! : road.points[road.points.length - 1]!;
        if (end === 'horizon') {
          const d = hazeMargin(s, e.x, e.z);
          if (d < 0)
            add('road ends in sight', e, v.piece.spec.id, `${road.name} ${(-d).toFixed(0)} m inside the fog`);
        } else if (end === 'joins') {
          const other = s.views.some((w) =>
            w.roads.some(
              (r) =>
                r !== road &&
                r.points.some((q) => Math.hypot(q.x - e.x, q.z - e.z) < r.halfWidth + road.halfWidth + 1.5),
            ),
          );
          if (!other) add('road joins nothing', e, v.piece.spec.id, road.name);
        } else if (end === 'continues') {
          // The next piece of the run (if it is in the scene yet) carries the avenue on from here.
          const L = v.piece.s0 + v.piece.path.length;
          const next = s.views.filter(
            (w) => w.piece.s0 === L && w.piece.spec.world === v.piece.spec.world && w.piece.spec.bias === 0,
          );
          if (k === 0) {
            const prev = s.views.some((w) => w.piece.s0 + w.piece.path.length === v.piece.s0);
            if (!prev) return;
            const ok = s.views.some((w) =>
              w.roads.some(
                (r) =>
                  r.name === 'avenue' &&
                  Math.hypot(r.points[r.points.length - 1]!.x - e.x, r.points[r.points.length - 1]!.z - e.z) <
                    2,
              ),
            );
            if (!ok) add('avenue comes from nowhere', e, v.piece.spec.id);
          } else if (next.length) {
            const ok = next.some((w) =>
              w.roads.some(
                (r) => r.name === 'avenue' && Math.hypot(r.points[0]!.x - e.x, r.points[0]!.z - e.z) < 2,
              ),
            );
            if (!ok) add('avenue stops', e, v.piece.spec.id);
          }
        } else if (end === 'destination') {
          const loop = s.site
            .discsOf(v.piece.spec.id)
            .some((d) => d.kind === 'road' && d.r >= 7 && Math.hypot(d.x - e.x, d.z - e.z) < 1);
          if (!loop) add('dead end without a loop', e, v.piece.spec.id, road.name);
        }
      });
    }

  // Rivers flow beyond the horizon or end in a pond.
  for (const v of s.views) {
    if (!v.river) continue;
    const { line, ends } = v.river;
    ends.forEach((end, k) => {
      const [x, z] = k === 0 ? line[0]! : line[line.length - 1]!;
      if (end === 'pond') return;
      const d = hazeMargin(s, x, z);
      if (d < 0) add('river just stops', { x, z }, v.piece.spec.id, `${(-d).toFixed(0)} m inside the fog`);
    });
  }
  return out;
}

export { HORIZON };
