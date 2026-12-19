/*
 * Forests on the realistic land (ukážka krajiny): spruces with a few golden
 * larches on the mountains' lower slopes, junipers scattered over the desert.
 *
 * Trees are placed in square chunks round the camera, the same way every time
 * (a hash of the place), where the forest's mask says so (the terrain's
 * shader darkens the ground under it by the same mask), where the land is not
 * too steep, below the tree line, and off the line, the roads and everything
 * the pieces put there. Near chunks get the tree of branch cards (a photo-like
 * cutout of needles, drawn by code), far ones a plain cone that reads as a
 * tree in the haze. All trees of a kind are one instanced mesh.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshDepthMaterial,
  MeshLambertMaterial,
  Quaternion,
  RGBADepthPacking,
  SRGBColorSpace,
  Vector3,
  type Scene,
} from 'three';
import { hash2 } from '../terrain';
import { Kind, type LandField, type Seg } from './field';

/** Chunks: metres across, how far they are kept, how far the near trees go. */
const CHUNK = 64;
const FAR_R = 760;
const NEAR_R = 170;
/** Most trees of each model. */
const MAX_NEAR = 9000;
const MAX_FAR = 26000;

// ---- the forest's mask, the same as forestMask() in terrain.ts's shader ----

function vnoise(x: number, z: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const fx = x - i;
  const fz = z - j;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j, seed);
  const b = hash2(i + 1, j, seed);
  const c = hash2(i, j + 1, seed);
  const d = hash2(i + 1, j + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 0..1: how much forest at (x, z) at height y. */
export function forestMask(x: number, z: number, y: number): number {
  const qx = x / 70;
  const qz = z / 70;
  const n = vnoise(qx, qz, 11) * 0.6 + vnoise(qx * 2.7 + 13.1, qz * 2.7 + 13.1, 12) * 0.4;
  return sstep(0.5, 0.6, n) * (1 - sstep(60, 100, y));
}

/** The shader twin of forestMask (integer hash as terrain.ts's hash2). */
export const FOREST_GLSL = /* glsl */ `
float ihash(ivec2 p, uint seed) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u + seed * 2246822519u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h ^= h >> 16u;
  return float(h) / 4294967296.0;
}
float vnoiseI(vec2 p, uint seed) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  ivec2 ii = ivec2(i);
  return mix(mix(ihash(ii, seed), ihash(ii + ivec2(1, 0), seed), u.x),
             mix(ihash(ii + ivec2(0, 1), seed), ihash(ii + ivec2(1, 1), seed), u.x), u.y);
}
float forestMask(vec3 p) {
  vec2 q = p.xz / 70.0;
  float n = vnoiseI(q, 11u) * 0.6 + vnoiseI(q * 2.7 + 13.1, 12u) * 0.4;
  return smoothstep(0.5, 0.6, n) * (1.0 - smoothstep(60.0, 100.0, p.y));
}`;

// ---- the trees' look ----

/** A fir branch with its needles, drawn on a transparent canvas (no photo needed). */
export function branchTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const W = 256;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  let seed = 9;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const greens = ['#16301b', '#1d3a21', '#25452a', '#2e5232', '#3a613b', '#4b7244'];
  const needles = (x0: number, y0: number, x1: number, y1: number, len: number, light: number) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.6);
    const dx = (x1 - x0) / n;
    const dy = (y1 - y0) / n;
    const a = Math.atan2(dy, dx);
    for (let k = 0; k < n; k++) {
      const x = x0 + dx * k;
      const y = y0 + dy * k;
      const tip = k / n;
      for (const side of [-1, 1]) {
        const ang = a + side * (0.9 + rnd() * 0.5) - side * tip * 0.2;
        const l = len * (1 - tip * 0.45) * (0.75 + rnd() * 0.5);
        g.strokeStyle = greens[Math.min(greens.length - 1, Math.floor(rnd() * 4 + light * 3 * tip))]!;
        g.lineWidth = 1.3;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(ang) * l, y + Math.sin(ang) * l);
        g.stroke();
      }
    }
  };
  // The main twig from the trunk (left) to the tip (right), side twigs angled forward.
  g.lineCap = 'round';
  const y0 = H / 2;
  const twigs: [number, number, number, number, number][] = [];
  for (let k = 0; k < 13; k++) {
    const t = 0.05 + k * 0.072;
    const x = 8 + t * (W - 24);
    const len = (1 - t) * 52 + 10;
    for (const side of [-1, 1]) {
      const ang = side * (0.75 + rnd() * 0.25);
      twigs.push([x, y0, x + Math.cos(ang) * len, y0 + Math.sin(ang) * len * 0.9, t]);
    }
  }
  g.strokeStyle = '#3b2b1d';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(4, y0);
  g.lineTo(W - 10, y0);
  g.stroke();
  for (const [x0, ya, x1, yb] of twigs) {
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x0, ya);
    g.lineTo(x1, yb);
    g.stroke();
  }
  for (const [x0, ya, x1, yb, t] of twigs) needles(x0, ya, x1, yb, 7 + (1 - t) * 3, 1);
  needles(4, y0, W - 10, y0, 9, 0.6);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * A spruce one unit tall: a trunk and whorls of branch cards, each tilted so
 * it shows from the side and from above. Normals point out from the trunk,
 * so the crown is lit like a volume, darker inside and below.
 */
export function spruceGeometry(): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const quad = (p: Vector3[], uvs: [number, number][], shade: number[], up = 0.55) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const v = p[i]!;
      pos.push(v.x, v.y, v.z);
      const n = new Vector3(v.x, 0, v.z)
        .normalize()
        .multiplyScalar(0.9)
        .add(new Vector3(0, up, 0))
        .normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(...uvs[i]!);
      col.push(shade[i]!, shade[i]!, shade[i]!);
    }
  };
  // Trunk: a thin six-sided cone (uses the dark middle of the card's stem: v = 0.5).
  const tr = 0.022;
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * Math.PI * 2;
    const a1 = ((k + 1) / 6) * Math.PI * 2;
    const p = [
      new Vector3(Math.cos(a0) * tr, 0, Math.sin(a0) * tr),
      new Vector3(Math.cos(a1) * tr, 0, Math.sin(a1) * tr),
      new Vector3(0, 0.95, 0),
      new Vector3(0, 0.95, 0),
    ];
    quad(
      p,
      [
        [0.0, 0.5],
        [0.02, 0.5],
        [0.02, 0.5],
        [0.0, 0.5],
      ],
      [0.35, 0.35, 0.5, 0.5],
      0,
    );
  }
  const WHORLS = 12;
  for (let w = 0; w < WHORLS; w++) {
    const h = 0.1 + 0.86 * Math.pow(w / WHORLS, 0.9);
    const r = 0.3 * Math.pow(1 - h, 0.8) + 0.04;
    const n = w > WHORLS - 3 ? 4 : 6;
    for (let i = 0; i < n; i++) {
      const a = w * 0.77 + (i / n) * Math.PI * 2 + rnd() * 0.4;
      const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
      const side = new Vector3(-dir.z, 0, dir.x);
      const droop = r * (0.3 + rnd() * 0.15);
      const width = r * 0.95;
      // Tilted 40 degrees about the branch: seen both from the side and from above.
      const tilt = new Vector3()
        .copy(side)
        .multiplyScalar(Math.cos(0.7))
        .add(new Vector3(0, Math.sin(0.7), 0));
      const base = new Vector3(0, h + 0.01, 0).addScaledVector(dir, 0.01);
      const tip = new Vector3(0, h - droop, 0).addScaledVector(dir, r);
      const p = [
        base.clone().addScaledVector(tilt, -width * 0.25),
        tip.clone().addScaledVector(tilt, -width * 0.5),
        tip.clone().addScaledVector(tilt, width * 0.5),
        base.clone().addScaledVector(tilt, width * 0.25),
      ];
      const inner = 0.45 + 0.4 * h;
      quad(
        p,
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        [inner, 1, 1, inner],
      );
    }
  }
  // The leader at the top: two crossed upright cards.
  for (const a of [0, Math.PI / 2]) {
    const d = new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.035);
    const p = [
      new Vector3(0, 0.86, 0).sub(d),
      new Vector3(0, 1.0, 0).sub(d),
      new Vector3(0, 1.0, 0).add(d),
      new Vector3(0, 0.86, 0).add(d),
    ];
    quad(
      p,
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      [0.8, 1, 1, 0.8],
      0.8,
    );
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.computeBoundingSphere();
  return g;
}

/** The far tree: a cone, darker at its foot. */
export function farGeometry(): BufferGeometry {
  const g = new ConeGeometry(0.3, 0.88, 6, 1, false).toNonIndexed();
  g.translate(0, 0.44 + 0.1, 0);
  const n = g.attributes.position!.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const y = g.attributes.position!.getY(i);
    const v = 0.45 + 0.55 * Math.min(1, y);
    col.set([v, v, v], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}

// ---- placing them ----

interface Tree {
  x: number;
  y: number;
  z: number;
  s: number;
  ry: number;
  /** 0: spruce, 1: larch, 2: juniper. */
  kind: number;
  tint: number;
}

interface Chunk {
  i: number;
  j: number;
  trees: Tree[];
  near: boolean;
}

const KIND_COLOUR = [new Color(0x8fa48a), new Color(0xe6b45c), new Color(0x8c9a78)];

export class Forest {
  private readonly near: InstancedMesh;
  private readonly far: InstancedMesh;
  private readonly chunks = new Map<string, Chunk>();
  private readonly dirty: { x0: number; z0: number; x1: number; z1: number }[] = [];
  private version = -1;
  private buffersStale = true;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly c = new Color();
  /** Trees placed so far (checks). */
  count = 0;

  constructor(
    scene: Scene,
    private readonly land: LandField,
    /** May a tree this big stand at (x, z)? (Nothing of the pieces there.) */
    private readonly free: (x: number, z: number, r: number) => boolean,
  ) {
    const tex = branchTexture();
    const mat = new MeshLambertMaterial({
      map: tex,
      vertexColors: true,
      alphaTest: 0.36,
      alphaToCoverage: true,
      side: DoubleSide,
    });
    this.near = new InstancedMesh(spruceGeometry(), mat, MAX_NEAR);
    const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: tex, alphaTest: 0.36 });
    this.near.customDepthMaterial = depth;
    this.near.castShadow = true;
    this.near.receiveShadow = true;
    this.near.frustumCulled = false;
    this.near.count = 0;
    this.near.name = 'real-forest-near';
    const farMat = new MeshLambertMaterial({ vertexColors: true, color: 0x9aae8f });
    this.far = new InstancedMesh(farGeometry(), farMat, MAX_FAR);
    this.far.frustumCulled = false;
    this.far.count = 0;
    this.far.name = 'real-forest-far';
    // Every instance gets a colour (its kind's, a little varied).
    this.near.setColorAt(0, this.c.set(0xffffff));
    this.far.setColorAt(0, this.c.set(0xffffff));
    scene.add(this.near, this.far);
  }

  /** Something new stands round here (a piece was built): its chunks are placed again. */
  invalidate(x0: number, z0: number, x1: number, z1: number): void {
    this.dirty.push({ x0, z0, x1, z1 });
  }

  /** Every frame: keep the chunks round the camera, a few new ones per frame (within `budgetMs`). */
  update(cam: Vector3, show: boolean, budgetMs = 2.5): void {
    this.near.visible = this.far.visible = show;
    if (!show) return;
    if (this.version !== this.land.version) {
      // The line changed: the land near the new segments may have moved; redo those chunks.
      this.version = this.land.version;
      for (const s of this.land.takeChanges()) this.dirty.push(s);
    }
    for (const r of this.dirty.splice(0)) {
      for (const [key, ch] of this.chunks) {
        const x0 = ch.i * CHUNK;
        const z0 = ch.j * CHUNK;
        if (x0 > r.x1 + 30 || x0 + CHUNK < r.x0 - 30 || z0 > r.z1 + 30 || z0 + CHUNK < r.z0 - 30) continue;
        this.chunks.delete(key);
        this.buffersStale = true;
      }
    }
    const ci = Math.floor(cam.x / CHUNK);
    const cj = Math.floor(cam.z / CHUNK);
    const R = Math.ceil(FAR_R / CHUNK);
    // Drop chunks gone far behind, settle near/far.
    for (const [key, ch] of this.chunks) {
      const d = Math.hypot((ch.i + 0.5) * CHUNK - cam.x, (ch.j + 0.5) * CHUNK - cam.z);
      if (d > FAR_R + CHUNK * 1.5) {
        this.chunks.delete(key);
        this.buffersStale = true;
        continue;
      }
      const near = ch.near ? d < NEAR_R + 24 : d < NEAR_R;
      if (near !== ch.near) {
        ch.near = near;
        this.buffersStale = true;
      }
    }
    // New chunks, nearest first, as time allows.
    const want: [number, number, number][] = [];
    for (let j = cj - R; j <= cj + R; j++)
      for (let i = ci - R; i <= ci + R; i++) {
        if (this.chunks.has(`${i},${j}`)) continue;
        const d = Math.hypot((i + 0.5) * CHUNK - cam.x, (j + 0.5) * CHUNK - cam.z);
        if (d <= FAR_R) want.push([d, i, j]);
      }
    want.sort((a, b) => a[0] - b[0]);
    const t0 = performance.now();
    for (const [d, i, j] of want) {
      if (performance.now() - t0 > budgetMs) break;
      this.chunks.set(`${i},${j}`, { i, j, trees: this.place(i, j), near: d < NEAR_R });
      this.buffersStale = true;
    }
    if (this.buffersStale) this.fill();
  }

  private place(i: number, j: number): Tree[] {
    const x0 = i * CHUNK;
    const z0 = j * CHUNK;
    const cx = x0 + CHUNK / 2;
    const cz = z0 + CHUNK / 2;
    const own = this.land.ownership(cx, cz);
    if (own.real < 0.5) return [];
    const desert = own.desert > 0.5;
    const near = this.land.segsNear(cx, cz, CHUNK + 420);
    const lines = near.filter((s) => s.kind <= Kind.Struct || s.kind === Kind.Road);
    const trees: Tree[] = [];
    const STEP = desert ? 15 : 6.5;
    for (let gz = 0; gz < CHUNK; gz += STEP)
      for (let gx = 0; gx < CHUNK; gx += STEP) {
        const hx = Math.floor(x0 + gx);
        const hz = Math.floor(z0 + gz);
        const r1 = hash2(hx, hz, 401);
        const r2 = hash2(hx, hz, 402);
        const r3 = hash2(hx, hz, 403);
        const x = x0 + gx + (r1 - 0.5) * STEP * 0.9;
        const z = z0 + gz + (r2 - 0.5) * STEP * 0.9;
        // Off the line and the roads; on the line's right (where the cameras stand) further off.
        let dl = 1e6;
        let near1 = Infinity;
        let side = 0;
        for (const s of lines) {
          const dx = s.bx - s.ax;
          const dz = s.bz - s.az;
          const l2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
          const d = Math.hypot(s.ax + dx * t - x, s.az + dz * t - z);
          if (s.kind === Kind.Road) dl = Math.min(dl, d - s.p0 - 4);
          else if (d < near1) {
            near1 = d;
            side = dx * (z - s.az) - dz * (x - s.ax) >= 0 ? 1 : -1;
          }
        }
        const clearance = side > 0 ? 24 : 12;
        if (dl < 0 || near1 < clearance) continue;
        const thin = side > 0 ? sstep(24, 75, near1) : 1;
        const sm = this.land.sample(x, z, near);
        if (sm.real < 0.9 || sm.rock > 0.25) continue;
        const y = sm.y;
        let chance: number;
        if (desert) chance = 0.22 * (1 - sstep(0.3, 0.6, sm.desert < 0.5 ? 1 : 0));
        else chance = (0.05 + 0.9 * forestMask(x, z, y)) * thin;
        if (r3 > chance) continue;
        // Not on steep ground (two more samples for the slope).
        const gxs = this.land.sample(x + 2, z, near).y - y;
        const gzs = this.land.sample(x, z + 2, near).y - y;
        const steep = Math.hypot(gxs, gzs) / 2;
        if (steep > (desert ? 0.5 : 0.85)) continue;
        if (!desert && y > 75 + hash2(hx, hz, 404) * 30) continue;
        const kind = desert ? 2 : hash2(hx, hz, 405) < 0.18 ? 1 : 0;
        const s = desert ? 3 + hash2(hx, hz, 406) * 3.5 : 11 + hash2(hx, hz, 406) * 13;
        if (!this.free(x, z, desert ? 2 : 2.5)) continue;
        trees.push({
          x,
          y: y - 0.25,
          z,
          s,
          ry: hash2(hx, hz, 407) * Math.PI * 2,
          kind,
          tint: hash2(hx, hz, 408),
        });
      }
    return trees;
  }

  /** Put every chunk's trees into the two instanced meshes. */
  private fill(): void {
    this.buffersStale = false;
    let n = 0;
    let f = 0;
    const one = new Vector3(1, 1, 1);
    const p = new Vector3();
    const up = new Vector3(0, 1, 0);
    for (const ch of this.chunks.values())
      for (const t of ch.trees) {
        const juniper = t.kind === 2;
        // A juniper is broad and low: the same cards, squashed.
        const sx = juniper ? t.s * 1.5 : t.s;
        const sy = juniper ? t.s * 0.75 : t.s;
        this.q.setFromAxisAngle(up, t.ry);
        this.m.compose(p.set(t.x, t.y, t.z), this.q, one.set(sx, sy, sx));
        const base = KIND_COLOUR[t.kind]!;
        this.c.copy(base).multiplyScalar(0.85 + t.tint * 0.3);
        if (ch.near && n < MAX_NEAR) {
          this.near.setMatrixAt(n, this.m);
          this.near.setColorAt(n, this.c);
          n++;
        } else if (f < MAX_FAR) {
          this.far.setMatrixAt(f, this.m);
          this.far.setColorAt(f, this.c);
          f++;
        }
      }
    this.near.count = n;
    this.far.count = f;
    this.count = n + f;
    for (const im of [this.near, this.far]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }
}

export type { Seg };
