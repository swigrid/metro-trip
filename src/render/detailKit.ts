/*
 * Shared pieces of the detailed train models (the design preview): triangles
 * with their own normals and colours, mirroring that keeps faces outwards,
 * rounded rectangles, smooth curves, glass panes, parts that move together
 * drawn as one mesh, and the shadow stand-in of a car.
 */
import type { Path, Sphere } from 'three';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Shape,
  Vector2,
  Vector3,
  type Material,
} from 'three';

const tA = new Vector3();
const tB = new Vector3();
const tC = new Vector3();

export const col = (hex: number): Color => new Color(hex);

/** Triangles with a normal and colour per vertex, wound to face along their normals. */
export class Tris {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];

  tri(
    a: Vector3,
    b: Vector3,
    c: Vector3,
    na: Vector3,
    nb: Vector3,
    nc: Vector3,
    ca: Color,
    cb = ca,
    cc = ca,
  ): void {
    tA.subVectors(b, a);
    tB.subVectors(c, a);
    const face = tA.cross(tB);
    const flip = face.dot(tC.copy(na).add(nb).add(nc)) < 0;
    const vs = flip ? [a, c, b] : [a, b, c];
    const ns = flip ? [na, nc, nb] : [na, nb, nc];
    const cs = flip ? [ca, cc, cb] : [ca, cb, cc];
    for (let i = 0; i < 3; i++) {
      this.pos.push(vs[i]!.x, vs[i]!.y, vs[i]!.z);
      this.nor.push(ns[i]!.x, ns[i]!.y, ns[i]!.z);
      this.col.push(cs[i]!.r, cs[i]!.g, cs[i]!.b);
    }
  }

  quad(p: Vector3[], n: Vector3[], c: Color | Color[]): void {
    const cc = Array.isArray(c) ? c : [c, c, c, c];
    this.tri(p[0]!, p[1]!, p[2]!, n[0]!, n[1]!, n[2]!, cc[0]!, cc[1]!, cc[2]!);
    this.tri(p[0]!, p[2]!, p[3]!, n[0]!, n[2]!, n[3]!, cc[0]!, cc[2]!, cc[3]!);
  }

  get size(): number {
    return this.pos.length / 9;
  }

  geometry(): BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/** Mirror a geometry (x -> -x along a car, or z -> -z across it), keeping it wound outwards. */
export function mirrored(geo: BufferGeometry, axis: 'x' | 'z'): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.applyMatrix4(new Matrix4().makeScale(axis === 'x' ? -1 : 1, 1, axis === 'z' ? -1 : 1));
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name]!;
    for (let i = 0; i < a.count; i += 3)
      for (let k = 0; k < a.itemSize; k++) {
        const v = a.getComponent(i + 1, k);
        a.setComponent(i + 1, k, a.getComponent(i + 2, k));
        a.setComponent(i + 2, k, v);
      }
  }
  return g;
}

/** A rounded rectangle path (x0..x1, y0..y1, corner radius r). */
export function roundRect(
  p: Path,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  steps = 3,
): void {
  const corners: [number, number, number][] = [
    [x0 + r, y0 + r, Math.PI],
    [x1 - r, y0 + r, 1.5 * Math.PI],
    [x1 - r, y1 - r, 0],
    [x0 + r, y1 - r, 0.5 * Math.PI],
  ];
  let first = true;
  for (const [cx, cy, a0] of corners)
    for (let k = 0; k <= steps; k++) {
      const a = a0 + (Math.PI / 2) * (k / steps);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (first) p.moveTo(x, y);
      else p.lineTo(x, y);
      first = false;
    }
  p.closePath();
}

/** A smooth curve through (t, v) points (cubic Hermite with finite-difference tangents). */
export function smooth(pts: readonly [number, number][]): (t: number) => number {
  const n = pts.length;
  const slope = (k: number): number => {
    const a = pts[Math.max(0, k - 1)]!;
    const b = pts[Math.min(n - 1, k + 1)]!;
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  return (t) => {
    if (t <= pts[0]![0]) return pts[0]![1];
    if (t >= pts[n - 1]![0]) return pts[n - 1]![1];
    let i = 0;
    while (t > pts[i + 1]![0]) i++;
    const [t0, v0] = pts[i]!;
    const [t1, v1] = pts[i + 1]!;
    const h = t1 - t0;
    const s = (t - t0) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * v0 +
      (s3 - 2 * s2 + s) * h * slope(i) +
      (-2 * s3 + 3 * s2) * v1 +
      (s3 - s2) * h * slope(i + 1)
    );
  };
}

/** A pane of glass in the x-y plane at `z` facing `side` (a gradient: the sky's reflection at the top). */
export function pane(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z: number,
  side: number,
  low = 0x1e3346,
  high = 0x7fa7c4,
): BufferGeometry | null {
  const t = new Tris();
  const n = new Vector3(0, 0, side);
  const lo = col(low);
  const hi = col(high);
  t.quad(
    [new Vector3(x0, y0, z), new Vector3(x1, y0, z), new Vector3(x1, y1, z), new Vector3(x0, y1, z)],
    [n, n, n, n],
    [lo, lo, hi, hi],
  );
  return t.geometry();
}

/** A pane of glass across a car (facing along it) at `x`. */
export function paneAcross(
  x: number,
  z0: number,
  z1: number,
  y0: number,
  y1: number,
  facing: number,
  c = 0x8fb0c6,
): BufferGeometry | null {
  const t = new Tris();
  const n = new Vector3(facing, 0, 0);
  t.quad(
    [new Vector3(x, y0, z0), new Vector3(x, y0, z1), new Vector3(x, y1, z1), new Vector3(x, y1, z0)],
    [n, n, n, n],
    col(c),
  );
  return t.geometry();
}

/**
 * Parts that move against each other (a pantograph's arms and head, a steam
 * engine's rods) drawn as one mesh: each frame their transforms are applied
 * to the vertices on the CPU (a few hundred), which costs far less than a
 * draw call for every part. Moves only when asked (`set`, then `commit`).
 */
export class MovingParts {
  readonly geometry = new BufferGeometry();
  private readonly parts: { pos: Float32Array; nor: Float32Array; at: number }[] = [];
  private readonly posAttr: Float32BufferAttribute;
  private readonly norAttr: Float32BufferAttribute;
  private readonly nm = new Matrix3();
  private readonly v = new Vector3();

  constructor(geos: readonly BufferGeometry[], bounds: Sphere) {
    let n = 0;
    for (const g of geos) n += g.attributes.position!.count;
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const colr = new Float32Array(n * 3);
    let at = 0;
    for (const g of geos) {
      const p = g.attributes.position!.array as Float32Array;
      const q = g.attributes.normal!.array as Float32Array;
      const c = g.attributes.color!.array as Float32Array;
      this.parts.push({ pos: p.slice(), nor: q.slice(), at });
      pos.set(p, at * 3);
      nor.set(q, at * 3);
      colr.set(c, at * 3);
      at += g.attributes.position!.count;
      g.dispose();
    }
    this.posAttr = new Float32BufferAttribute(pos, 3);
    this.norAttr = new Float32BufferAttribute(nor, 3);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('normal', this.norAttr);
    this.geometry.setAttribute('color', new Float32BufferAttribute(colr, 3));
    // The parts move inside a known space: fixed bounds for the culling.
    this.geometry.boundingSphere = bounds;
  }

  /** Put part `i` where `m` says (only rotation and stretching along its own y are expected). */
  set(i: number, m: Matrix4): void {
    const part = this.parts[i]!;
    const out = this.posAttr.array as Float32Array;
    const outN = this.norAttr.array as Float32Array;
    this.nm.setFromMatrix4(m);
    // Normals: the rotation alone (a rod stretched along its length keeps its side normals).
    const e = this.nm.elements;
    for (let c = 0; c < 3; c++) {
      const len = Math.hypot(e[c * 3]!, e[c * 3 + 1]!, e[c * 3 + 2]!) || 1;
      e[c * 3]! /= len;
      e[c * 3 + 1]! /= len;
      e[c * 3 + 2]! /= len;
    }
    const v = this.v;
    for (let k = 0; k < part.pos.length; k += 3) {
      v.set(part.pos[k]!, part.pos[k + 1]!, part.pos[k + 2]!).applyMatrix4(m);
      out[part.at * 3 + k] = v.x;
      out[part.at * 3 + k + 1] = v.y;
      out[part.at * 3 + k + 2] = v.z;
      v.set(part.nor[k]!, part.nor[k + 1]!, part.nor[k + 2]!).applyMatrix3(this.nm);
      outN[part.at * 3 + k] = v.x;
      outN[part.at * 3 + k + 1] = v.y;
      outN[part.at * 3 + k + 2] = v.z;
    }
  }

  commit(): void {
    this.posAttr.needsUpdate = true;
    this.norAttr.needsUpdate = true;
  }
}

/** Shadow stand-ins live on this layer: the sun's shadow camera sees them, the game's camera does not. */
export const SHADOW_LAYER = 1;
const SHADOW_MAT = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/**
 * A car's shadow: a plain prism of its cross-section (half-section points
 * `z, y` from the bottom middle to the top middle), x0..x1 along the car. It
 * casts the shadow instead of the detailed body, which then needs no shadow
 * pass of its own (thousands of triangles fewer).
 */
export function shadowProxy(half: readonly [number, number][], x0: number, x1: number): Mesh {
  const s = new Shape();
  const pts = [
    ...half.map(([z, y]) => [z, y] as const),
    ...[...half].reverse().map(([z, y]) => [-z, y] as const),
  ];
  s.moveTo(pts[0]![0], pts[0]![1]);
  for (const [z, y] of pts.slice(1)) s.lineTo(z, y);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false, curveSegments: 1 });
  // Shape (z across, y up) extruded along +z, turned to run along x.
  g.applyMatrix4(new Matrix4().makeRotationY(-Math.PI / 2));
  g.translate(x1, 0, 0);
  const m = new Mesh(g, SHADOW_MAT as Material);
  m.castShadow = true;
  m.layers.set(SHADOW_LAYER);
  m.raycast = () => undefined;
  return m;
}

/**
 * A surface turned about the z axis (a wheel's tyre and flange, its disc):
 * `profile` is (radius, z) points along its cross-section.
 */
export function turned(profile: readonly [number, number][], seg: number): BufferGeometry {
  const g = new LatheGeometry(
    profile.map(([r, z]) => new Vector2(r, z)),
    seg,
  );
  // Turned about y: lay it on its side, the axis along z (y -> z).
  g.applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2));
  return g;
}

/**
 * Instanced parts with a near and a far look (a bogie with its springs, or a
 * plain one): each frame every instance goes to the one its car's distance
 * asks for. A look nobody needs this frame is not drawn.
 */
export class LodInstances {
  readonly near: InstancedMesh;
  readonly far: InstancedMesh;
  private nNear = 0;
  private nFar = 0;

  constructor(nearGeo: BufferGeometry, farGeo: BufferGeometry | null, mat: Material, capacity: number) {
    this.near = new InstancedMesh(nearGeo, mat, Math.max(1, capacity));
    this.far = new InstancedMesh(farGeo ?? nearGeo, mat, Math.max(1, capacity));
    for (const m of [this.near, this.far]) {
      m.frustumCulled = false;
      // Placed in world space each frame: its bounds would be stale (taps go by the cars).
      m.raycast = () => undefined;
      m.count = 0;
    }
    // Without a far look, far instances are simply not drawn.
    if (!farGeo) this.far.visible = false;
  }

  begin(): void {
    this.nNear = 0;
    this.nFar = 0;
  }

  put(m: Matrix4, near: boolean): void {
    if (near) this.near.setMatrixAt(this.nNear++, m);
    else this.far.setMatrixAt(this.nFar++, m);
  }

  end(): void {
    this.near.count = this.nNear;
    this.far.count = this.nFar;
    this.near.visible = this.nNear > 0;
    this.far.visible = this.nFar > 0 && this.far.geometry !== this.near.geometry;
    this.near.instanceMatrix.needsUpdate = true;
    this.far.instanceMatrix.needsUpdate = true;
  }

  /** Instances drawn now (tests and the preview page). */
  get drawn(): { near: number; far: number } {
    return { near: this.nNear, far: this.nFar };
  }
}

/**
 * The same triangles with shared corners (vertices that agree in position,
 * normal and colour become one): the graphics chip then shades each corner
 * once instead of once per triangle, two to three times fewer for the
 * detailed models. Consumes `geo`.
 */
export function indexed(geo: BufferGeometry): BufferGeometry {
  // (Like three's mergeVertices with a tolerance of 1e-4, but with numeric keys instead of
  // strings: about ten times faster, which matters for how quickly a train is built.)
  const src = geo.index ? geo.toNonIndexed() : geo;
  const names = ['position', 'normal', 'color'].filter((n) => src.attributes[n]);
  const attrs = names.map((n) => src.attributes[n] as BufferAttribute);
  const n = attrs[0]!.count;
  const width = attrs.reduce((w, a) => w + a.itemSize, 0);
  const q = new Int32Array(n * width);
  let size = 1;
  while (size < n * 2) size <<= 1;
  const mask = size - 1;
  const table = new Int32Array(size).fill(-1);
  const first: number[] = [];
  const index = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * width;
    let k = 0;
    let h = 0x811c9dc5;
    for (const a of attrs)
      for (let c = 0; c < a.itemSize; c++) {
        const v = Math.round(a.getComponent(i, c) * 1e4);
        q[o + k++] = v;
        h = Math.imul(h ^ v, 0x01000193);
      }
    let slot = (h >>> 0) & mask;
    for (;;) {
      const j = table[slot]!;
      if (j < 0) {
        table[slot] = i;
        index[i] = first.length;
        first.push(i);
        break;
      }
      const oj = j * width;
      let same = true;
      for (let c = 0; c < width && same; c++) same = q[o + c] === q[oj + c];
      if (same) {
        index[i] = index[j]!;
        break;
      }
      slot = (slot + 1) & mask;
    }
  }
  const g = new BufferGeometry();
  names.forEach((name, ai) => {
    const a = attrs[ai]!;
    const out = new Float32Array(first.length * a.itemSize);
    first.forEach((v, u) => {
      for (let c = 0; c < a.itemSize; c++) out[u * a.itemSize + c] = a.getComponent(v, c);
    });
    g.setAttribute(name, new Float32BufferAttribute(out, a.itemSize));
  });
  g.setIndex(new BufferAttribute(first.length < 65536 ? Uint16Array.from(index) : index, 1));
  if (src !== geo) src.dispose();
  geo.dispose();
  g.computeBoundingSphere();
  return g;
}

/**
 * The detailed trains in their simpler look everywhere (no insides, plain
 * bogies and doors): on the low quality setting, or when the game has
 * already gone down to the lowest resolution without shadows and is still
 * slow (an older device). `force` is the preview page's switch.
 */
export const DETAIL = { simple: false, force: false };
export const simpleLook = (): boolean => DETAIL.simple || DETAIL.force;
