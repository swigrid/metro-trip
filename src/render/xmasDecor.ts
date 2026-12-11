/*
 * The scenery of the Christmas world (core/christmas.ts): snowy firs, some
 * with lights, piles of presents and candy canes, dancing snowmen that
 * sneeze their carrot noses off, a polar bear in a scarf, reindeer,
 * gingerbread houses and Santa's workshop; a big Christmas tree beside every
 * station that lights up when the train comes, and hot cocoa steaming on the
 * platform. Lamps stand along the line where the overhead wire has ended;
 * where it still runs (into the world, up to where the train turns into the
 * Christmas express) its masts wear garlands and lights that light up as the
 * train passes under them.
 */
import {
  BufferAttribute,
  type BufferGeometry,
  Group,
  InstancedMesh,
  Object3D,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SECOND_LAT, SECOND_SIDE } from '../core/doubleTrack';
import type { Piece } from '../core/path';
import { Rng } from '../core/rng';
import { addTap, findSpot, put, scatter, spotAt, type DecorCtx, type Steps } from './decor';
import { GeoBuilder } from './kit';
import { MAT, MAT_TIME } from './materials';
import * as P from './props';
import { PLATFORM_Y } from './structures';
import * as X from './xmasProps';

const tmpO = new Object3D();

// ---------- lights that come on as the train passes ----------

/** Route distance of our train's front: lights on the overhead line ahead stay dim until it passes. */
export const XMAS_TRAIN_S = { value: -1e9 };

/**
 * Christmas lights on the masts of the overhead line. Each bulb knows the
 * route distance of its mast (`aS`); it glows dimly until our train has
 * passed under it, flares up, then twinkles.
 */
export const XMAS_LIGHTS = new MeshBasicMaterial({ vertexColors: true });
XMAS_LIGHTS.onBeforeCompile = (shader) => {
  shader.uniforms.uTrainS = XMAS_TRAIN_S;
  shader.uniforms.uTime = MAT_TIME;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nattribute float aS;\nuniform float uTrainS;\nuniform float uTime;\nvarying float vLit;',
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float since = uTrainS - aS;
      float lit = step(0.0, since);
      float flare = lit * exp(-since * 0.12) * 1.4;
      float twinkle = 0.82 + 0.18 * sin(uTime * 3.0 + aS * 1.7 + position.x * 2.0);
      vLit = mix(0.18, twinkle + flare, lit);`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vLit;')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vLit;');
};

/** Merge the bulbs of each mast, each with the route distance it lights up at. */
function lightsMesh(parts: { s: number; geo: BufferGeometry }[]): Mesh | null {
  const geos: BufferGeometry[] = [];
  for (const { s, geo } of parts) {
    const n = geo.attributes.position!.count;
    geo.setAttribute('aS', new BufferAttribute(new Float32Array(n).fill(s), 1));
    geos.push(geo);
  }
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) return null;
  merged.computeBoundingSphere();
  return new Mesh(merged, XMAS_LIGHTS);
}

/** Puffs of steam and smoke (the cocoa mugs, Santa's workshop's chimney), shared by every piece. */
export const PUFF_MAT = new MeshBasicMaterial({
  color: 0xf2f6fa,
  transparent: true,
  opacity: 0.7,
  depthWrite: false,
});

/** Samples of the Christmas world's own materials, to compile before the ride (see Game.warmUp). */
export function xmasSamples(): (Mesh | InstancedMesh)[] {
  const b = new GeoBuilder();
  b.sphere(0.1, 0xffffff, { y: -50 }, 4, 3);
  const puffs = new InstancedMesh(new SphereGeometry(0.1, 4, 3), PUFF_MAT, 1);
  puffs.position.y = -50;
  return [lightsMesh([{ s: 0, geo: b.build()! }])!, puffs];
}

/**
 * Garlands and lights on the masts of a piece in the Christmas world, from
 * the supports the overhead line reports (see CatenaryOptions.onSupport).
 */
export class MastLights {
  private readonly parts: { s: number; geo: BufferGeometry }[] = [];

  constructor(
    private readonly piece: Piece,
    private readonly b: GeoBuilder,
  ) {}

  support(s: number, foot: Vector3, top: Vector3, boomFrom: Vector3, boomTo: Vector3): void {
    const b = this.b;
    const bulbs = new GeoBuilder();
    // A garland wound round the mast, with bulbs in it, and a red bow on top.
    const h = top.y - foot.y;
    for (let k = 0; k < 14; k++) {
      const a = k * 1.1;
      const y = foot.y + 0.6 + (k / 14) * (h - 0.9);
      const x = foot.x + Math.cos(a) * 0.24;
      const z = foot.z + Math.sin(a) * 0.24;
      b.ico(0.16, k % 2 ? X.DARK_GREEN : 0x2a7a4a, { x, y, z });
      if (k % 2 === 0) bulbs.sphere(0.075, X.BULBS[(k / 2) % X.BULBS.length]!, { x, y: y + 0.05, z }, 5, 4);
    }
    for (const sgn of [-1, 1])
      b.sphere(0.13, X.RED, { x: top.x, y: top.y - 0.25, z: top.z + sgn * 0.14, sz: 1.5 }, 6, 4);
    // A swag of garland under the boom, bulbs hanging from it.
    const n = 9;
    const p = new Vector3();
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      p.lerpVectors(boomFrom, boomTo, t);
      p.y -= 0.12 + Math.sin(t * Math.PI) * 0.35;
      b.ico(0.12, k % 2 ? X.DARK_GREEN : 0x2a7a4a, { x: p.x, y: p.y, z: p.z });
      bulbs.sphere(0.08, X.BULBS[(k + 1) % X.BULBS.length]!, { x: p.x, y: p.y - 0.17, z: p.z }, 5, 4);
    }
    const geo = bulbs.build();
    if (geo) this.parts.push({ s: this.piece.s0 + s, geo });
  }

  build(group: Group): void {
    const m = lightsMesh(this.parts);
    if (m) group.add(m);
  }
}

/**
 * Lamps along the line where there is no overhead wire (the Christmas
 * world past where the train turned into the express): a lantern on a dark
 * green post with a little wreath, where a mast would stand.
 */
export function trackLamps(
  piece: Piece,
  b: GeoBuilder,
  glow: GeoBuilder,
  free: (x: number, z: number) => boolean,
  take: (x: number, z: number) => void,
  from: number,
): void {
  const L = piece.path.length;
  const p = new Vector3();
  for (let s = from + 6; s < L - 4; s += 24) {
    for (const lat of [SECOND_LAT + SECOND_SIDE * 3, -SECOND_SIDE * 3]) {
      piece.path.pointAt(s, p);
      const hd = piece.path.headingAt(s);
      const x = p.x - Math.sin(hd) * lat;
      const z = p.z + Math.cos(hd) * lat;
      if (!free(x, z)) continue;
      take(x, z);
      b.cyl(0.08, 0.12, 3.6, 0x1d3a2a, { x, y: p.y + 1.8, z }, 6);
      b.cyl(0.22, 0.22, 0.12, 0x1d3a2a, { x, y: p.y + 0.06, z }, 8);
      b.box(0.5, 0.08, 0.5, 0x1d3a2a, { x, y: p.y + 3.62, z, ry: -hd });
      b.cone(0.36, 0.3, 0x1d3a2a, { x, y: p.y + 4.4, z }, 4);
      glow.box(0.36, 0.55, 0.36, 0xffd98a, { x, y: p.y + 3.95, z, ry: -hd });
      b.torus(0.22, 0.07, X.DARK_GREEN, { x, y: p.y + 2.6, z, ry: -hd }, Math.PI * 2, 5, 10);
      b.sphere(0.07, X.RED, { x, y: p.y + 2.4, z }, 5, 4);
      break;
    }
  }
}

// ---------- the scenery ----------

/** Things in a pile of presents: a few boxes of different sizes. */
function presentPile(b: GeoBuilder, rng: Rng): void {
  const n = rng.int(2, 4);
  for (let i = 0; i < n; i++) {
    const [paper, ribbon] = rng.pick(X.WRAPS);
    const w = rng.range(0.7, 1.4);
    const h = w * rng.range(0.6, 1.1);
    const a = (i / n) * Math.PI * 2 + rng.next();
    const r = i === 0 ? 0 : rng.range(0.6, 1.1);
    P.placed(b, { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: rng.next() * 3 }, (bb) =>
      X.present(bb, w, h, paper, ribbon),
    );
  }
}

/**
 * A snowman dancing where it stands; now and then it sneezes and its carrot
 * nose flies off, lands in the snow and is back a moment later. A tap makes
 * it sneeze at once (the game plays the "a... a... CHOO!").
 */
function sneezingSnowman(ctx: DecorCtx, rng: Rng): void {
  const s = findSpot(ctx, 7, 16, 2);
  if (!s) return;
  const body = P.makeObject((b) => X.snowmanBody(b, rng.pick([X.RED, X.GREEN, 0x2e86de])));
  const nose = P.makeObject((b) => X.carrot(b), false);
  const NOSE = new Vector3(0.45, 3.12, 0);
  nose.position.copy(NOSE);
  body.add(nose);
  const dancer = new Group();
  dancer.add(body);
  dancer.userData.sneeze = true;
  let next = rng.range(4, 9);
  let flight = -1;
  const sneeze = () => {
    if (flight < 0) flight = 0;
  };
  const phase = rng.next() * 6;
  addTap(
    ctx,
    dancer,
    s,
    'snowman',
    {
      radius: 1.8,
      motion: 'none',
      duration: 1.4,
      onTap: sneeze,
      animate: (_tp, dt, t) => {
        // A little dance: hop from side to side, swaying.
        body.position.y = Math.abs(Math.sin(t * 2.6 + phase)) * 0.35;
        body.rotation.z = Math.sin(t * 2.6 + phase) * 0.12;
        body.rotation.y = Math.sin(t * 1.3 + phase) * 0.5;
        next -= dt;
        if (next <= 0) {
          next = rng.range(7, 13);
          sneeze();
        }
        if (flight < 0) return;
        flight += dt;
        // First the build-up (it leans back), then the CHOO and the nose flies.
        const k = flight - 0.75;
        body.rotation.z += flight < 0.75 ? -flight * 0.25 : Math.max(0, 0.3 - k) * 0.6;
        if (k < 0) return;
        if (k < 1.2) {
          nose.position.set(NOSE.x + k * 4.2, NOSE.y + k * 3.2 - k * k * 6.5, NOSE.z);
          nose.rotation.z = -k * 9;
          nose.scale.setScalar(1);
        } else if (k < 2.2) {
          // A new nose grows back.
          nose.position.copy(NOSE);
          nose.rotation.z = 0;
          nose.scale.setScalar(Math.min(1, (k - 1.2) * 1.5));
        } else {
          nose.scale.setScalar(1);
          flight = -1;
        }
      },
    },
    s.face,
  );
}

/** A polar bear in a scarf, swaying from paw to paw and looking round. */
function polarBearFriend(ctx: DecorCtx, rng: Rng): void {
  const s = findSpot(ctx, 9, 22, 2.6);
  if (!s) return;
  const bear = P.makeObject((b) => X.polarBear(b));
  bear.scale.setScalar(1.15);
  const phase = rng.next() * 6;
  addTap(
    ctx,
    bear,
    s,
    'polarBear',
    {
      radius: 2.4,
      animate: (tp, _dt, t) => {
        if (tp.t > 0) return;
        tp.obj.rotation.z = Math.sin(t * 1.6 + phase) * 0.06;
        tp.obj.rotation.y = s.face + Math.sin(t * 0.4 + phase) * 0.6;
      },
    },
    s.face,
  );
}

/** Santa's workshop: smoke from its chimney; a tap sends sparkles and confetti up out of it. */
function santasWorkshop(ctx: DecorCtx, rng: Rng): void {
  const s = findSpot(ctx, 18, 34, 4.2);
  if (!s) return;
  const house = P.makeObject((b, glow) => X.workshop(b, glow));
  // Smoke from the chimney: one instanced mesh of puffs, moved while it is drawn.
  const puffGeo = new SphereGeometry(0.45, 6, 4);
  ctx.materials.push(puffGeo);
  const puffs = new InstancedMesh(puffGeo, PUFF_MAT, 6);
  puffs.frustumCulled = false;
  house.add(puffs);
  const phase = rng.next() * 4;
  addTap(
    ctx,
    house,
    s,
    'workshop',
    {
      radius: 3.6,
      duration: 1.2,
      onTap: (tp) => {
        const top = tp.obj.localToWorld(new Vector3(-1.4, 6.2, -0.9));
        ctx.fx.sparkle(top);
        ctx.fx.fireworks(top, 1);
      },
      animate: (tp, _dt, t) => {
        const boost = tp.t > 0 ? 2 : 1;
        for (let i = 0; i < 6; i++) {
          const k = (t * 0.35 + i / 6 + phase) % 1;
          tmpO.position.set(-1.4 + k * 1.2, 6.1 + k * 4 * boost, -0.9 + Math.sin(k * 5 + i) * 0.3);
          tmpO.scale.setScalar(0.5 + k * 1.4);
          tmpO.updateMatrix();
          puffs.setMatrixAt(i, tmpO.matrix);
        }
        puffs.instanceMatrix.needsUpdate = true;
      },
    },
    s.face,
  );
}

/** The big Christmas tree by a station: its lights come on when the train stops there. */
function stationTree(ctx: DecorCtx, rng: Rng): void {
  const info = ctx.station;
  const piece = ctx.piece;
  if (!info) return;
  // Beyond the second track, across from the platform: in the picture behind the train at the doors.
  for (const ds of [0, -8, 8, -16, 16])
    for (const lat of [12, 15, 18]) {
      const sp = spotAt(piece, info.centre + ds, -info.side * lat);
      if (!ctx.clear(sp.x, sp.z, 5.8)) continue;
      const tree = new Group();
      const b = new GeoBuilder();
      const glow = new GeoBuilder();
      const lights = new GeoBuilder();
      X.xmasTree(b, glow, rng, 2.6, lights);
      const mat = new MeshBasicMaterial({ vertexColors: true });
      mat.color.setScalar(0.16);
      ctx.materials.push(mat);
      const body = new Mesh(b.build()!, MAT.scenery);
      body.castShadow = true;
      tree.add(body, new Mesh(glow.build()!, MAT.glow), new Mesh(lights.build()!, mat));
      let lit = 0;
      let on = false;
      const tp = addTap(
        ctx,
        tree,
        sp,
        'xmasTree',
        {
          radius: 4,
          motion: 'none',
          duration: 1.5,
          onTap: () => {
            on = true;
            lit = Math.max(lit, 0.5);
          },
          animate: (tp2, dt, t) => {
            if (on) lit = Math.min(1, lit + dt * 0.8);
            const k = tp2.t > 0 ? 1.4 : 1;
            const tw = 0.85 + 0.15 * Math.sin(t * 4);
            mat.color.setScalar(0.16 + (Math.min(1, lit * 1.6) * tw * k - 0.16) * Math.min(1, lit * 2));
          },
        },
        rng.next() * 6,
      );
      if (!tp) continue;
      ctx.arrive?.push(() => {
        if (!on) ctx.fx.sparkle(tp.obj.position.clone().add(new Vector3(0, 14, 0)));
        on = true;
      });
      return;
    }
}

/** Hot cocoa on a little stand near the end of the platform, steam curling up from the mugs. */
function cocoaStand(ctx: DecorCtx, rng: Rng): void {
  const info = ctx.station;
  const piece = ctx.piece;
  if (!info) return;
  // Clear of the benches, the entrance and the child's own things (see buildStation).
  const s = info.centre + 16.5;
  const sp = spotAt(piece, s, info.side * 5.1);
  const stand = P.makeObject((b) => {
    X.cocoaTable(b);
    [X.RED, X.WHITE, X.GREEN].forEach((c, i) =>
      P.placed(b, { x: -0.45 + i * 0.45, z: 0, y: 0.93 }, (bb) => X.cocoaMug(bb, c)),
    );
  });
  stand.position.set(sp.x, PLATFORM_Y + piece.path.pointAt(s).y, sp.z);
  stand.rotation.y = -piece.path.headingAt(s);
  const puffGeo = new SphereGeometry(0.06, 5, 4);
  ctx.materials.push(puffGeo);
  const phase = rng.next() * 3;
  // Steam rising from the three mugs: one instanced mesh, moved while it is drawn.
  const puffs = new InstancedMesh(puffGeo, PUFF_MAT, 9);
  puffs.frustumCulled = false;
  puffs.onBeforeRender = () => {
    for (let i = 0; i < 9; i++) {
      const mug = i % 3;
      const k = (MAT_TIME.value * 0.45 + i / 9 + phase) % 1;
      tmpO.position.set(
        -0.45 + mug * 0.45 + Math.sin(k * 6 + i) * 0.05,
        1.25 + k * 0.9,
        Math.cos(k * 5 + i) * 0.05,
      );
      tmpO.scale.setScalar(1 + k * 3);
      tmpO.updateMatrix();
      puffs.setMatrixAt(i, tmpO.matrix);
    }
    puffs.instanceMatrix.needsUpdate = true;
  };
  stand.add(puffs);
  // Not to tap: it only steams (the platform is the doors' place).
  ctx.group.add(stand);
}

export function* christmas(ctx: DecorCtx): Steps {
  const { rng } = ctx;
  const own = new Rng((ctx.piece.spec.seed ^ 0xc4a57) >>> 0);
  if (ctx.station) {
    stationTree(ctx, own);
    cocoaStand(ctx, own);
  }
  yield;
  // Snowy firs, and here and there one decorated with baubles, lights and a star.
  yield* scatter(ctx, 22, 6.5, 45, 2, (s) =>
    put(ctx, { x: s.x, z: s.z, s: rng.range(0.8, 1.5) }, (bb) =>
      P.firTree(bb, rng, rng.pick([0x2f7a3e, 0x2a6b3a, 0x357f45]), true),
    ),
  );
  yield;
  yield* scatter(ctx, 4, 8, 30, 2.4, (s) => {
    const at = { x: s.x, z: s.z, s: rng.range(0.7, 1.0) };
    return put(ctx, at, (bb) => P.placed(ctx.glow, at, (gg) => X.xmasTree(bb, gg, rng, 1)));
  });
  yield;
  yield* scatter(ctx, 4, 6, 24, 1.6, (s) =>
    put(ctx, { x: s.x, z: s.z, ry: rng.next() * 6 }, (bb) => presentPile(bb, rng)),
  );
  yield;
  yield* scatter(ctx, 3, 6, 20, 0.8, (s) =>
    put(ctx, { x: s.x, z: s.z, ry: rng.next() * 6, s: rng.range(1, 1.5) }, (bb) =>
      X.candyCane(bb, { x: 0, z: 0 }),
    ),
  );
  yield;
  sneezingSnowman(ctx, own);
  if (own.chance(0.5)) sneezingSnowman(ctx, own);
  yield;
  if (own.chance(0.45)) polarBearFriend(ctx, own);
  yield;
  yield* scatter(ctx, 2, 10, 28, 2, (s) =>
    addTap(
      ctx,
      P.makeObject((bb) => X.reindeer(bb)),
      s,
      'reindeer',
      { radius: 1.8 },
      rng.next() * 6,
    ),
  );
  yield;
  if (own.chance(0.55)) {
    for (let k = 0; k < 2; k++) {
      const s = findSpot(ctx, 14, 30, 3);
      if (s)
        addTap(
          ctx,
          P.makeObject((bb, gg) => X.gingerbreadHouse(bb, gg, own)),
          s,
          'gingerbread',
          { radius: 3 },
          s.face,
        );
    }
  }
  yield;
  if (own.chance(0.4)) santasWorkshop(ctx, own);
  yield;
  // Elves waving by the line now and then.
  if (own.chance(0.45)) {
    const s = findSpot(ctx, 6, 14, 1);
    if (s) {
      const coat = own.pick([X.GREEN, X.RED, 0x2e86de]);
      const elf = P.makeObject((bb) => X.elf(bb, coat));
      elf.scale.setScalar(1.3);
      addTap(ctx, elf, s, 'elf', { radius: 1.2 }, s.face);
    }
  }
}
