/*
 * The meadows' big moment: the line, level, crosses a deep green valley on a
 * tall stone viaduct with two tiers of arches. At the head of the valley, just
 * off to the right, a waterfall comes down a rocky cliff into a pool; its river
 * flows under the viaduct and away to the left, beyond the horizon (or, where
 * something stands in its way, into a lake in the valley).
 */
import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { Piece } from '../../core/path';
import { HORIZON } from '../../core/roads';
import type { SiteMap } from '../../core/site';
import { WORLDS } from '../../core/worlds';
import type { FilmScript } from '../film';
import { MAT, paintWater } from '../materials';
import * as P from '../props';
import { hash2, mixHex, Valley } from '../terrain';
import { archViaduct, at, fallSheet, MID, WATERFALL_MAT, type MomentCtx, type MomentView } from './common';

const DEPTH = 22;
/** The head of the valley lies this far to the right of our track, and the rim round it is this wide. */
const HEAD_AT = 16;
const HEAD_RIM = 30;
const HEAD_FLOOR = 13;
const ARM_RIM = 30;
const ARM_FLOOR = 9;
const STEP = 8;
/** The film's low camera stands on the valley floor this far down the valley (to the left), at first and at last. */
const FILM_LOW = [-88, -80] as const;

interface ValleyPlan {
  valley: Valley;
  /** Middle of the crossing, the line's heading there and the right of it. */
  centre: Vector3;
  heading: number;
  right: [number, number];
  /** Where the waterfall comes over the cliff and where it lands. */
  lip: Vector3;
  foot: Vector3;
}

const PLANS = new WeakMap<Piece, ValleyPlan>();

/** The crossing: the middle of the viaduct, the heading there and the rim's half width at the line. */
function crossing(piece: Piece) {
  const r = piece.viaduct!;
  const sMid = (r.s0 + r.s1) / 2;
  const centre = piece.path.pointAt(sMid);
  const heading = piece.path.headingAt(sMid);
  const right: [number, number] = [-Math.sin(heading), Math.cos(heading)];
  // The abutments stand a few metres back from the rim on solid ground.
  const rim = (r.s1 - r.s0) / 2 - 3;
  return { sMid, centre, heading, right, rim };
}

/** The ground the valley's head and its crossing take (a junction's other branch keeps off it). */
export function valleyCore(piece: Piece): [number, number, number][] {
  const { centre, right, rim } = crossing(piece);
  const out: [number, number, number][] = [];
  for (let k = HEAD_AT; k >= -24; k -= 10) out.push([centre.x + right[0] * k, centre.z + right[1] * k, rim]);
  out.push([centre.x + right[0] * HEAD_AT, centre.z + right[1] * HEAD_AT, HEAD_RIM + 2]);
  return out;
}

/**
 * Plan the valley when the piece is laid: the head and the crossing as they
 * are, the arm to the left out beyond the horizon, bending away from the way
 * ahead like a road, until something is in its way (`free`).
 */
export function layValley(
  piece: Piece,
  site: SiteMap,
  owner: number,
  free: (x: number, z: number, r: number) => boolean,
): void {
  const { centre, heading, right, rim } = crossing(piece);
  const line: [number, number][] = [];
  const rims: number[] = [];
  const floors: number[] = [];
  const push = (x: number, z: number, r: number, f: number) => {
    line.push([x, z]);
    rims.push(r);
    floors.push(f);
  };
  push(centre.x + right[0] * HEAD_AT, centre.z + right[1] * HEAD_AT, HEAD_RIM, HEAD_FLOOR);
  push(centre.x + right[0] * 8, centre.z + right[1] * 8, rim, ARM_FLOOR + 2);
  // Both tracks and the masts beyond the second one: the full width there.
  for (let k = 0; k >= -16; k -= STEP)
    push(centre.x + right[0] * k, centre.z + right[1] * k, rim, ARM_FLOOR + 1);
  // The arm to the left: straight out, then bending round to straight across.
  let a = Math.atan2(-right[1], -right[0]);
  const across = Math.sin(a) >= 0 ? Math.PI / 2 : -Math.PI / 2;
  let x = centre.x - right[0] * 16;
  let z = centre.z - right[1] * 16;
  let open = true;
  for (let along = 16; along < HORIZON; along += STEP) {
    if (along > 110 && Math.cos(a) > 0.02)
      a += Math.sign(across - a) * Math.min(Math.abs(across - a), STEP / 140);
    x += Math.cos(a) * STEP;
    z += Math.sin(a) * STEP;
    const r = along < 60 ? rim + (ARM_RIM - rim) * ((along - 16) / 44) : ARM_RIM;
    if (!free(x, z, r)) {
      open = false;
      break;
    }
    push(x, z, r, ARM_FLOOR);
  }
  const valley = new Valley({
    line,
    rim: rims,
    floor: floors,
    depth: DEPTH,
    closed: [true, !open],
    steep: 1.7,
    seed: piece.spec.seed & 0xffff,
  });
  for (const [dx, dz, dr] of valley.discs()) site.add(owner, 'valley', dx, dz, dr);
  const h = HEAD_AT;
  const lip = new Vector3(
    centre.x + right[0] * (h + HEAD_RIM - 0.5),
    2.6,
    centre.z + right[1] * (h + HEAD_RIM - 0.5),
  );
  const foot = new Vector3(
    centre.x + right[0] * (h + HEAD_FLOOR - 1),
    -DEPTH + 0.2,
    centre.z + right[1] * (h + HEAD_FLOOR - 1),
  );
  PLANS.set(piece, { valley, centre, heading, right, lip, foot });
}

/** The ground level under the meadows' viaduct (for things on this piece that stand there). */
export function valleyGround(piece: Piece): ((x: number, z: number) => number) | null {
  const plan = PLANS.get(piece);
  return plan ? (x, z) => plan.valley.heightAt(x, z) : null;
}

const GRASS = 0x5f9e45;
const GRASS_DARK = 0x4a8a3a;
const ROCK = 0x8c8676;
const ROCK_DARK = 0x6f6a5d;

const paint = (y: number, steep: number, x: number, z: number): number => {
  const n = hash2(Math.floor(x / 3), Math.floor(z / 3), 7);
  if (steep > 0.62) return mixHex(ROCK, ROCK_DARK, n);
  if (steep > 0.45) return mixHex(GRASS_DARK, ROCK, 0.5 + n * 0.3);
  // Greener and darker on the floor, by the water.
  return mixHex(GRASS, GRASS_DARK, y < -DEPTH + 2 ? 0.6 + n * 0.3 : n * 0.5);
};

export function* buildValley(ctx: MomentCtx): Generator<void, MomentView | null, void> {
  const { piece, b, rng } = ctx;
  const plan = PLANS.get(piece);
  if (!plan || !piece.viaduct) return null;
  const { valley, right, lip, foot } = plan;
  const holes = [valley.build(b, paint, 10)];
  yield;
  // The river from the pool at the foot of the waterfall along the floor (into a lake if the valley ends).
  const water = new GeoWater();
  const line = valley.spec.line;
  water.ribbon([[foot.x - right[0] * 3, foot.z - right[1] * 3], ...line.slice(1)], 4.6, -DEPTH + 0.1);
  water.disc(foot.x, foot.z, HEAD_FLOOR - 2.5, -DEPTH + 0.11);
  if (valley.spec.closed[1]) {
    const e = line[line.length - 1]!;
    water.disc(e[0], e[1], ARM_FLOOR + 3, -DEPTH + 0.11);
  }
  const river = water.mesh(WORLDS[piece.spec.world].env.water);
  ctx.group.add(river);
  yield;
  archViaduct(piece, b, piece.viaduct, { stone: 0xc2b59c, arch: 0xa99b82, cap: 0x9a8c74 }, (x, z) =>
    valley.heightAt(x, z),
  );
  yield;
  // Rocks round the lip of the waterfall, and the cliff's boulders at its foot.
  const across = new Vector3(right[1], 0, -right[0]);
  for (let i = 0; i < 9; i++) {
    const u = (i - 4) * 1.6 + rng.range(-0.4, 0.4);
    const side = Math.abs(u) > 3.6;
    const rr = side ? rng.range(1.6, 2.6) : rng.range(0.9, 1.3);
    b.dodeca(rr, i % 2 ? ROCK : ROCK_DARK, {
      x: lip.x + across.x * u + right[0] * rng.range(0, 2),
      y: side ? lip.y - 0.6 : lip.y - 1.6,
      z: lip.z + across.z * u + right[1] * rng.range(0, 2),
      sy: side ? 1.4 : 0.8,
    });
  }
  for (let i = 0; i < 7; i++) {
    const u = rng.range(-12, 12);
    const back = rng.range(-2, 6);
    b.dodeca(rng.range(1, 2.4), ROCK_DARK, {
      x: foot.x + across.x * u - right[0] * back,
      y: -DEPTH + 0.5,
      z: foot.z + across.z * u - right[1] * back,
      sy: 0.7,
    });
  }
  // Trees down in the valley and up its gentle slopes, never on the water or under the viaduct.
  const greens = [0x3f9a4a, 0x2f8a3e, 0x55b25c];
  for (let i = 0; i < 46; i++) {
    const k = rng.range(0, line.length - 1);
    const i0 = Math.floor(k);
    const [ax, az] = line[i0]!;
    const [bx, bz] = line[Math.min(line.length - 1, i0 + 1)]!;
    const t = k - i0;
    const u = rng.sign() * rng.range(5, 30);
    const dx = bx - ax;
    const dz = bz - az;
    const l = Math.hypot(dx, dz) || 1;
    const x = ax + dx * t - (dz / l) * u;
    const z = az + dz * t + (dx / l) * u;
    const q = valley.locate(x, z);
    if (Math.abs(q.u) < 6.5 || Math.abs(q.u) > q.rim - 2) continue;
    if (!ctx.offOtherTracks(x, z, 6) || nearOwnTracks(piece, x, z, 8)) continue;
    // Not in front of the film's camera down on the floor.
    const cam = at(piece, (piece.viaduct.s0 + piece.viaduct.s1) / 2, (FILM_LOW[0] + FILM_LOW[1]) / 2, 0);
    if (Math.hypot(cam.x - x, cam.z - z) < 22) continue;
    const y = valley.heightAt(x, z);
    // Not on the steep rock.
    if (Math.abs(q.u) > q.floor + (q.rim - q.floor) * 0.55) continue;
    P.placed(b, { x, z, y: y - 0.2, s: rng.range(0.9, 1.5) }, (bb) => P.broadTree(bb, rng, rng.pick(greens)));
  }
  yield;
  // Cows grazing on the valley floor beside the river, down to the left.
  for (let i = 0; i < 3; i++) {
    const k = Math.floor(rng.range(3, Math.min(line.length - 1, 10)));
    const [px, pz] = line[k]!;
    const [qx, qz] = line[k + 1] ?? line[k - 1]!;
    const l = Math.hypot(qx - px, qz - pz) || 1;
    const u = rng.sign() * rng.range(6.5, 8.5);
    const x = px - ((qz - pz) / l) * u;
    const z = pz + ((qx - px) / l) * u;
    if (Math.abs(valley.locate(x, z).u) < 6 || !ctx.offOtherTracks(x, z, 4)) continue;
    const cow = P.makeObject((bb) => P.cow(bb));
    cow.position.set(x, valley.heightAt(x, z), z);
    cow.rotation.y = rng.next() * 6;
    ctx.group.add(cow);
    ctx.owned.push(ctx.taps.add(cow, 'cow', { radius: 1.6 }));
  }
  // The waterfall: a sheet of falling water with white streaks, and spray in its pool.
  const sheet = fallSheet(lip, foot, across, new Vector3(-right[0], 0, -right[1]), 9);
  const fallGeo = new BufferGeometry();
  fallGeo.setAttribute('position', new Float32BufferAttribute(sheet.pos, 3));
  fallGeo.setAttribute('color', new Float32BufferAttribute(sheet.col, 3));
  fallGeo.computeBoundingSphere();
  const fall = new Mesh(fallGeo, WATERFALL_MAT);
  ctx.group.add(fall);
  const sprayMat = new MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const sprayGeo = new SphereGeometry(1, 7, 5);
  ctx.materials.push(sprayMat, sprayGeo);
  const spray: Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const m = new Mesh(sprayGeo, sprayMat);
    m.position.set(
      foot.x + across.x * (i - 3) * 1.6 - right[0] * 2,
      foot.y + 0.6,
      foot.z + across.z * (i - 3) * 1.6 - right[1] * 2,
    );
    spray.push(m);
    ctx.group.add(m);
  }
  let splash = 0;
  const tp = ctx.taps.add(fall, 'falls', {
    radius: 12,
    motion: 'none',
    duration: 1.5,
    onTap: () => (splash = 1.5),
  });
  ctx.owned.push(tp);
  // The viaduct is tappable too: its word.
  const span = piece.viaduct;
  const mid = at(piece, (span.s0 + span.s1) / 2, MID, -8);
  const marker = new Mesh(new SphereGeometry(9, 6, 4), new MeshBasicMaterial({ visible: false }));
  ctx.materials.push(marker.geometry, marker.material as MeshBasicMaterial);
  marker.position.copy(mid);
  ctx.group.add(marker);
  ctx.owned.push(ctx.taps.add(marker, 'viaduct', { radius: 14, motion: 'none', duration: 1 }));
  const sMid = (span.s0 + span.s1) / 2;
  const film: FilmScript = {
    kind: 'scenic',
    end: 7.6,
    shots: [
      {
        // Low on the valley floor, down by the river: the camera turns with the train as it
        // rolls along the viaduct high above.
        t: 0,
        eyeIn: 'piece',
        lookIn: 'mid',
        eye: [
          [sMid - 2, FILM_LOW[0], -DEPTH + 2.4],
          [sMid + 2, FILM_LOW[1], -DEPTH + 3.2],
        ],
        look: [
          [0, 0, -7],
          [0, 0, -6],
        ],
        fov: 56,
        cue: 'word',
      },
      {
        // High over the valley: the whole viaduct with the train on it, and the waterfall
        // coming down at the head of the valley beyond.
        t: 3.8,
        eyeIn: 'piece',
        lookIn: 'piece',
        eye: [
          [sMid + 30, -78, 16],
          [sMid + 22, -70, 22],
        ],
        look: [
          [sMid - 2, 10, -10],
          [sMid + 4, 14, -9],
        ],
        fov: 50,
        cue: 'roar',
      },
    ],
  };
  return {
    film,
    holes,
    roar: lip.clone().lerp(foot, 0.5),
    update(dt, time) {
      splash = Math.max(0, splash - dt);
      spray.forEach((m, i) => {
        const k = 1 + 0.25 * Math.sin(time * 3.1 + i * 1.7) + splash * 0.5;
        m.scale.set(1.6 * k, 1.1 * k, 1.6 * k);
        m.position.y = foot.y + 0.6 + Math.abs(Math.sin(time * 2 + i)) * (0.4 + splash);
      });
    },
    dispose() {
      fallGeo.dispose();
      river.geometry.dispose();
    },
  };
}

/** Is (x, z) within `r` of either track of `piece`? */
function nearOwnTracks(piece: Piece, x: number, z: number, r: number): boolean {
  return piece.path.distanceXZ(x, z, 2) < r || piece.path2.distanceXZ(x, z, 2) < r;
}

/** Water surfaces built from ribbons and discs, painted in the world's water colour. */
export class GeoWater {
  private readonly pos: number[] = [];

  ribbon(line: readonly (readonly [number, number])[], half: number, y: number): void {
    for (let i = 0; i < line.length - 1; i++) {
      const [x0, z0] = line[i]!;
      const [x1, z1] = line[i + 1]!;
      const dx = x1 - x0;
      const dz = z1 - z0;
      const l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l;
      const nz = dx / l;
      const w0 = half * (0.85 + 0.15 * Math.sin(i * 1.3));
      const w1 = half * (0.85 + 0.15 * Math.sin((i + 1) * 1.3));
      this.pos.push(
        x0 + nx * w0,
        y,
        z0 + nz * w0,
        x1 + nx * w1,
        y,
        z1 + nz * w1,
        x0 - nx * w0,
        y,
        z0 - nz * w0,
        x0 - nx * w0,
        y,
        z0 - nz * w0,
        x1 + nx * w1,
        y,
        z1 + nz * w1,
        x1 - nx * w1,
        y,
        z1 - nz * w1,
      );
    }
  }

  disc(x: number, z: number, r: number, y: number, n = 16): void {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      this.pos.push(
        x,
        y,
        z,
        x + Math.cos(a1) * r,
        y,
        z + Math.sin(a1) * r,
        x + Math.cos(a0) * r,
        y,
        z + Math.sin(a0) * r,
      );
    }
  }

  mesh(color: { r: number; g: number; b: number }): Mesh {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    paintWater(g, color);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return new Mesh(g, MAT.water);
  }
}
