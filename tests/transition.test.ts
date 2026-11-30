import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  BRANCH_SKIP,
  fieldPoints,
  FIELD_MAX_POINTS,
  worldAt,
  worldWeightsAt,
  type FieldSource,
} from '../src/core/groundField';
import { inRange, type Piece } from '../src/core/path';
import { Route, type RemoveReason } from '../src/core/route';
import { TRANSITION_LENGTH, WorldTransition } from '../src/core/transition';
import type { WorldId } from '../src/core/types';
import { ENABLED_WORLDS, WORLDS } from '../src/core/worlds';
import { CAM_MODES, CameraRig, smoothDamp } from '../src/render/cameraRig';
import { BEHIND_M, MAX_LEFTOVERS, mayRecycle, Recycler, type Leftover } from '../src/render/recycler';

/*
 * Going into another world is a journey, not a switch: the track and the land
 * belong to their worlds in space, the switch stays where it is until it is
 * out of sight, and the sky blends by where the train is.
 */

/** A route from the meadow whose first junction the train takes into another world. */
function intoNewWorld(seed = 1234) {
  const removed: { piece: Piece; why: RemoveReason }[] = [];
  const route = new Route({
    seed,
    startWorld: 'meadow',
    worlds: ENABLED_WORLDS,
    isVisited: (w) => w === 'meadow',
    listener: { removed: (piece, why) => removed.push({ piece, why }) },
  });
  const before = route.last;
  const { straight, turn } = route.candidates!;
  const junction = route.junctionS!;
  route.setChoice('turn');
  route.update(junction + 0.01);
  return { route, before, straight, turn: turn!, junction, removed, target: turn!.spec.world };
}

/** Field sources as the game builds them: every piece but the first starts on a switch. */
const sources = (pieces: Piece[]): FieldSource[] =>
  pieces.map((piece) => ({ piece, presence: 1, branch: piece.s0 > 0 }));

/** Point `lat` metres to the right of a piece's track at local distance `s`. */
function beside(piece: Piece, s: number, lat: number): { x: number; z: number } {
  const p = piece.path.pointAt(s);
  const r = piece.path.rightAt(s);
  return { x: p.x + r.x * lat, z: p.z + r.z * lat };
}

describe('every piece belongs to a world', () => {
  it('assigns a world to each piece: the straight branch stays, the turning one leads elsewhere', () => {
    const route = new Route({
      seed: 7,
      startWorld: 'meadow',
      worlds: ENABLED_WORLDS,
      isVisited: () => false,
    });
    for (let i = 0; i < 30; i++) {
      for (const p of route.allPieces()) expect(ENABLED_WORLDS).toContain(p.spec.world);
      const { straight, turn } = route.candidates!;
      expect(straight.spec.world).toBe(route.world);
      expect(turn!.spec.world).not.toBe(route.world);
      route.setChoice(i % 3 ? 'straight' : 'turn');
      route.update(route.junctionS! + 0.01);
    }
  });

  it('keeps the old world on the pieces behind the train after a junction into a new one', () => {
    const { route, before, target } = intoNewWorld();
    expect(target).not.toBe('meadow');
    expect(route.chain.at(-1)!.spec.world).toBe(target);
    // The track the train came along is still the meadow, and stays so as the train rides on.
    expect(before.spec.world).toBe('meadow');
    for (let i = 0; i < 2; i++) route.update(route.junctionS! + 0.01);
    expect(before.spec.world).toBe('meadow');
    const worlds = route.chain.map((p) => p.spec.world);
    // Meadow first, then only the new world: nothing behind was repainted.
    expect(worlds.slice(worlds.indexOf(target))).toEqual(worlds.slice(worlds.indexOf(target)).fill(target));
  });

  it('tells why a piece leaves the route: the unused branch, track left behind, or a replaced one', () => {
    const { removed, straight } = intoNewWorld();
    expect(removed).toEqual([{ piece: straight, why: 'dropped' }]);
    const whys: RemoveReason[] = [];
    const route = new Route({
      seed: 3,
      startWorld: 'meadow',
      worlds: ENABLED_WORLDS,
      isVisited: () => true,
      keep: 2,
      listener: { removed: (_piece, why) => whys.push(why) },
    });
    for (let i = 0; i < 3; i++) route.update(route.junctionS! + 0.01);
    expect(whys).toContain('passed');
    route.requestDepot();
    route.tryDepotNow(route.chain.at(-1)!.s0);
    expect(whys.slice(-2)).toEqual(['replaced', 'replaced']);
  });
});

describe('the land has a border in space (ground field)', () => {
  it('gives the land beside each piece the world of that piece', () => {
    const { route, before, turn, straight, target } = intoNewWorld();
    const points = fieldPoints(sources([...route.allPieces(), straight]), { x: 0, z: 0 });
    // Behind the train: the meadow, on both sides of the track.
    for (const lat of [-25, 25]) {
      const p = beside(before, before.path.length / 2, lat);
      expect(worldAt(p.x, p.z, points)).toBe('meadow');
    }
    // Along the branch the train took: the new world.
    for (const lat of [-25, 25]) {
      const p = beside(turn, turn.path.length * 0.6, lat);
      expect(worldAt(p.x, p.z, points)).toBe(target);
    }
    // The branch it did not take still leads on through the meadow.
    const far = beside(straight, straight.path.length * 0.8, 0);
    expect(worldAt(far.x, far.z, points)).toBe('meadow');
  });

  it('puts the border right past the switch, not under the train before it', () => {
    const { before, turn, straight, target } = intoNewWorld();
    const points = fieldPoints(sources([before, turn, straight]), { x: 0, z: 0 });
    const end = before.path.length;
    for (const back of [5, 30, 80]) {
      const p = beside(before, end - back, 0);
      expect(worldAt(p.x, p.z, points)).toBe('meadow');
    }
    for (const ahead of [BRANCH_SKIP + 25, 60, 120]) {
      const p = beside(turn, ahead, 0);
      expect(worldAt(p.x, p.z, points)).toBe(target);
    }
  });

  it('blends softly across the seam and nowhere else', () => {
    const { before, turn, straight, target } = intoNewWorld();
    const points = fieldPoints(sources([before, turn, straight]), { x: 0, z: 0 });
    // Walk from the middle of the old piece to the middle of the new one: the new
    // world's share only grows, and the change is spread over metres, not one step.
    const a = before.path.pointAt(before.path.length / 2);
    const b = turn.path.pointAt(turn.path.length / 2);
    let last = 0;
    let biggest = 0;
    const n = 200;
    for (let i = 0; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n;
      const z = a.z + ((b.z - a.z) * i) / n;
      const share = worldWeightsAt(x, z, points).get(target) ?? 0;
      expect(share).toBeGreaterThanOrEqual(last - 0.02);
      biggest = Math.max(biggest, share - last);
      last = share;
    }
    expect(last).toBeGreaterThan(0.95);
    expect(biggest).toBeLessThan(0.25);
  });

  it('lets a piece that has just appeared claim its land gradually', () => {
    const { before, turn, target } = intoNewWorld();
    const p = beside(turn, turn.path.length * 0.7, 30);
    const at = (presence: number) =>
      worldWeightsAt(
        p.x,
        p.z,
        fieldPoints(
          [
            { piece: before, presence: 1, branch: false },
            { piece: turn, presence, branch: true },
          ],
          { x: 0, z: 0 },
        ),
      ).get(target) ?? 0;
    expect(at(0)).toBeLessThan(0.05);
    expect(at(1)).toBeGreaterThan(0.95);
    expect(at(0.5)).toBeGreaterThan(at(0));
  });

  it('keeps the nearest points when there are more than the shader takes', () => {
    const route = new Route({ seed: 5, startWorld: 'meadow', worlds: ENABLED_WORLDS, isVisited: () => true });
    const pieces: Piece[] = [...route.allPieces()];
    for (let i = 0; i < 12; i++) {
      route.update(route.junctionS! + 0.01);
      for (const p of route.allPieces()) if (!pieces.includes(p)) pieces.push(p);
    }
    const centre = route.last.path.pointAt(0);
    const pts = fieldPoints(sources(pieces), centre);
    expect(pts.length).toBe(FIELD_MAX_POINTS);
    const all = fieldPoints(sources(pieces), centre, Infinity);
    const d = (p: { x: number; z: number }) => Math.hypot(p.x - centre.x, p.z - centre.z);
    const kept = Math.max(...pts.map(d));
    expect(all.filter((p) => d(p) < kept - 1e-6).length).toBeLessThanOrEqual(FIELD_MAX_POINTS);
  });
});

describe('the switch and the unused branch stay until they are out of sight', () => {
  const L = 40;
  const FOG_FAR = 270;

  /** The chase camera as the game places it: behind the last car, looking ahead of the train. */
  function chaseCamera(route: Route, sFront: number): PerspectiveCamera {
    const cam = new PerspectiveCamera(60, 4 / 3, 0.3, 1200);
    const eye = route.pointAt(sFront - L - 11);
    cam.position.set(eye.x, eye.y + 4.7, eye.z);
    const look = route.pointAt(sFront + 10);
    cam.lookAt(look.x, look.y + 2.4, look.z);
    cam.updateMatrixWorld();
    return cam;
  }

  const switchBox = (route: Route, s: number) => {
    const p = route.pointAt(s);
    return new Box3(new Vector3(p.x - 8, p.y, p.z - 8), new Vector3(p.x + 8, p.y + 3, p.z + 8));
  };

  it('keeps the switch while it is ahead, under the train or still in the picture', () => {
    const route = new Route({
      seed: 11,
      startWorld: 'meadow',
      worlds: ENABLED_WORLDS,
      isVisited: () => true,
    });
    const j = route.junctionS!;
    const box = switchBox(route, j);
    let firstGone = Infinity;
    let seenAfterPassing = false;
    for (let s = j - 120; s < j + 400; s += 2) {
      route.update(s);
      const cam = chaseCamera(route, s);
      const gone = mayRecycle({ bounds: box, s: j }, s - L, cam, FOG_FAR);
      if (s - L - j < BEHIND_M) expect(gone).toBe(false);
      // Never while the switch itself is in the picture.
      const ndc = route.pointAt(j).project(cam);
      const inView = ndc.z < 1 && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1;
      if (inView) expect(gone).toBe(false);
      if (inView && s > j) seenAfterPassing = true;
      if (gone) firstGone = Math.min(firstGone, s);
    }
    // The train passed it with the switch still on screen behind the nose...
    expect(seenAfterPassing).toBe(true);
    // It does go in the end: recycling still works.
    expect(firstGone).toBeLessThan(j + 300);
    // And once it is gone, the camera could not have seen it.
    route.update(firstGone);
    const cam = chaseCamera(route, firstGone);
    cam.updateMatrixWorld();
    const ndc = route.pointAt(j).project(cam);
    expect(ndc.z > 1 || Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1).toBe(true);
  });

  it('never recycles what the camera still sees, however far behind', () => {
    const cam = new PerspectiveCamera(60, 1.5, 0.3, 1200);
    cam.position.set(0, 5, 0);
    cam.lookAt(0, 0, 50);
    const inView = new Box3(new Vector3(-5, 0, 40), new Vector3(5, 3, 60));
    const behind = new Box3(new Vector3(-5, 0, -60), new Vector3(5, 3, -40));
    expect(mayRecycle({ bounds: inView, s: 0 }, 1000, cam, 270)).toBe(false);
    expect(mayRecycle({ bounds: behind, s: 0 }, 1000, cam, 270)).toBe(true);
    // Lost in the fog counts as out of sight.
    const foggy = new Box3(new Vector3(-5, 0, 400), new Vector3(5, 3, 420));
    expect(mayRecycle({ bounds: foggy, s: 0 }, 1000, cam, 270)).toBe(true);
    // Not yet far enough behind the train: stays, even out of view.
    expect(mayRecycle({ bounds: behind, s: 0 }, BEHIND_M - 1, cam, 270)).toBe(false);
  });

  it('disposes leftovers only once, and keeps no more than a handful', () => {
    const cam = new PerspectiveCamera(60, 1.5, 0.3, 1200);
    cam.position.set(0, 5, 0);
    cam.lookAt(0, 0, 50);
    const rec = new Recycler<Leftover & { id: number }>();
    const disposed: number[] = [];
    const add = (id: number, z: number) =>
      rec.retire({
        id,
        s: id,
        bounds: new Box3(new Vector3(-5, 0, z), new Vector3(5, 3, z + 10)),
        dispose: () => disposed.push(id),
      });
    for (let i = 0; i < MAX_LEFTOVERS + 3; i++) add(i, 40);
    add(100, -80);
    rec.update(1000, cam, 270);
    // The one behind the camera, and the oldest ones over the cap.
    expect(disposed).toContain(100);
    expect(disposed).toEqual(expect.arrayContaining([0, 1, 2]));
    expect(rec.items.length).toBe(MAX_LEFTOVERS);
    rec.update(1000, cam, 270);
    expect(new Set(disposed).size).toBe(disposed.length);
    rec.clear();
    expect(rec.items).toHaveLength(0);
  });
});

describe('sky, fog, light and weather blend by where the train is', () => {
  it('uses a transition zone of 150 to 300 metres', () => {
    expect(TRANSITION_LENGTH).toBeGreaterThanOrEqual(150);
    expect(TRANSITION_LENGTH).toBeLessThanOrEqual(300);
  });

  it('changes nothing before the junction and blends smoothly after it', () => {
    const t = new WorldTransition('meadow');
    const j = 500;
    t.enter('city', j, j);
    let last = t.progress(j - 50);
    expect(last).toBe(0);
    expect(t.envAt(j - 1)).toEqual(WORLDS.meadow.env);
    let steepest = 0;
    for (let s = j; s <= j + TRANSITION_LENGTH + 20; s += 1) {
      const f = t.progress(s);
      expect(f).toBeGreaterThanOrEqual(last);
      steepest = Math.max(steepest, f - last);
      last = f;
    }
    // Smoothstep: never more than 1.5 / length per metre, so no jump anywhere in the zone.
    expect(steepest).toBeLessThanOrEqual(1.5 / TRANSITION_LENGTH + 1e-9);
    expect(last).toBe(1);
    expect(t.envAt(j + TRANSITION_LENGTH)).toEqual(WORLDS.city.env);
    // Half way the night is half there: a dusk between the two worlds.
    expect(t.envAt(j + TRANSITION_LENGTH / 2).night).toBeCloseTo(0.5, 1);
  });

  it('a train standing still keeps the same sky (it depends on position, not on time)', () => {
    const t = new WorldTransition('meadow');
    t.enter('mountains', 0, 0);
    const a = t.envAt(60);
    const b = t.envAt(60);
    expect(a).toEqual(b);
    expect(a.snow).toBeGreaterThan(0);
    expect(a.snow).toBeLessThan(1);
  });

  it('every world can be blended into every other one without gaps', () => {
    const ids = ENABLED_WORLDS as readonly WorldId[];
    for (const from of ids)
      for (const to of ids) {
        if (from === to) continue;
        const t = new WorldTransition(from);
        t.enter(to, 0, 0);
        const q = t.envAt(TRANSITION_LENGTH / 4);
        expect(Number.isFinite(q.fogNear) && Number.isFinite(q.fogFar)).toBe(true);
        expect(q.fogFar).toBeGreaterThan(q.fogNear);
      }
  });
});

describe('the camera glides through a transition, it never jumps', () => {
  it('smoothDamp eases in, keeps to its top speed and never overshoots', () => {
    const cur = new Vector3();
    const vel = new Vector3();
    const target = new Vector3(40, 0, 0);
    const dt = 1 / 60;
    const steps: number[] = [];
    for (let i = 0; i < 300; i++) {
      const before = cur.x;
      smoothDamp(cur, vel, target, 0.34, 30, dt);
      steps.push((cur.x - before) / dt);
      expect(cur.x).toBeLessThanOrEqual(40 + 1e-9);
    }
    // It starts gently (an exponential follow would start at its top speed)...
    expect(steps[0]!).toBeLessThan(8);
    expect(Math.max(...steps)).toBeLessThanOrEqual(30 * 1.05);
    // ...and arrives.
    expect(cur.x).toBeCloseTo(40, 1);
  });

  it('every camera view rides through junctions into new worlds without a jump', () => {
    const L = 36;
    let route!: Route;
    const tunnelAt = (s: number) => {
      const { piece, local } = route.locate(s);
      return inRange(piece.tunnel, local, 1);
    };
    // As the game does: the tunnel view from 20 m before the portal until the camera behind the train is out.
    const tunnelShot = (s: number) => {
      for (let x = s + 20; x >= s - L - 12; x -= 4) if (tunnelAt(x)) return true;
      return false;
    };
    const dt = 1 / 60;
    for (const mode of CAM_MODES) {
      route = new Route({
        seed: 3,
        startWorld: 'meadow',
        worlds: ENABLED_WORLDS,
        isVisited: () => false,
        stations: true,
      });
      const cam = new PerspectiveCamera(56, 16 / 10, 0.3, 1200);
      const rig = new CameraRig(cam);
      rig.setMode(mode);
      const rel = new Vector3();
      const last = new Vector3();
      let fastest = 0;
      let worlds = 0;
      let tunnels = 0;
      for (let t = 0, s = 40; s < 1400; t += dt, s += 10 * dt) {
        const before = route.world;
        route.update(s);
        if (route.world !== before) worlds++;
        // Always take the other world.
        if (route.candidates?.turn) route.setChoice('turn');
        const j = route.junctionS;
        const c = route.candidates;
        const inTunnel = tunnelShot(s);
        if (inTunnel) tunnels++;
        const front = route.pointAt(s - 3.1);
        rig.update(dt, {
          route,
          sFront: s,
          trainLength: L,
          inTunnel,
          front,
          junction:
            j !== null && c?.turn && j - s > 0 && j - s < 78
              ? { s: j, branches: [c.straight, c.turn] }
              : null,
        });
        rel.copy(cam.position).sub(front);
        if (t > 2) fastest = Math.max(fastest, rel.distanceTo(last) / dt);
        last.copy(rel);
      }
      expect(worlds, mode).toBeGreaterThanOrEqual(4);
      expect(tunnels, mode).toBeGreaterThan(0);
      // Gliding: a jump would be a burst of a hundred metres per second or more.
      expect(fastest, mode).toBeLessThan(40);
    }
  });
});
