import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const tmpColor = new Color();
const tmpM = new Matrix4();
const tmpQ = new Quaternion();
const tmpE = new Euler();
const tmpS = new Vector3();
const tmpP = new Vector3();
const UP = new Vector3(0, 1, 0);

export interface Placement {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

export function placementMatrix(p: Placement, out = new Matrix4()): Matrix4 {
  tmpE.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ');
  tmpQ.setFromEuler(tmpE);
  tmpS.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
  tmpP.set(p.x ?? 0, p.y ?? 0, p.z ?? 0);
  return out.compose(tmpP, tmpQ, tmpS);
}

/**
 * Collects many small low-poly primitives with baked vertex colours and merges
 * them into one geometry, so a whole piece of scenery is a single draw call.
 */
export class GeoBuilder {
  private parts: BufferGeometry[] = [];
  /** Optional transform applied to everything added (e.g. a prop's position). */
  base: Matrix4 | null = null;
  /**
   * The landscape preview: every vertex also says what it is made of (stone,
   * wood, steel..., see real/scenery.ts), from `mat` or from its colour.
   */
  static materials: ((color: number) => number) | null = null;
  /** What the next parts are made of (0: by their colour). */
  mat = 0;

  get size(): number {
    return this.parts.length;
  }

  /** Add a geometry (consumed: do not reuse it) with a flat colour. */
  add(geo: BufferGeometry, color: number | Color, matrix?: Matrix4): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    for (const name of Object.keys(g.attributes))
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (matrix) g.applyMatrix4(matrix);
    if (this.base) g.applyMatrix4(this.base);
    const c = typeof color === 'number' ? tmpColor.setHex(color) : tmpColor.copy(color);
    const n = g.attributes.position!.count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new BufferAttribute(cols, 3));
    this.tag(g, typeof color === 'number' ? color : c.getHex());
    this.parts.push(g);
    return this;
  }

  /** The landscape preview's material of every vertex (see `materials`). */
  private tag(g: BufferGeometry, color: number): void {
    const by = GeoBuilder.materials;
    if (!by) return;
    const id = this.mat || by(color);
    const n = g.attributes.position!.count;
    g.setAttribute('mat', new BufferAttribute(new Float32Array(n).fill(id), 1));
  }

  addAt(geo: BufferGeometry, color: number | Color, p: Placement): this {
    return this.add(geo, color, placementMatrix(p, tmpM));
  }

  box(w: number, h: number, d: number, color: number, p: Placement = {}): this {
    return this.addAt(new BoxGeometry(w, h, d), color, p);
  }

  cyl(rTop: number, rBottom: number, h: number, color: number, p: Placement = {}, seg = 6): this {
    return this.addAt(new CylinderGeometry(rTop, rBottom, h, seg), color, p);
  }

  cone(r: number, h: number, color: number, p: Placement = {}, seg = 6): this {
    return this.addAt(new ConeGeometry(r, h, seg), color, p);
  }

  sphere(r: number, color: number, p: Placement = {}, w = 7, h = 5): this {
    return this.addAt(new SphereGeometry(r, w, h), color, p);
  }

  ico(r: number, color: number, p: Placement = {}, detail = 0): this {
    return this.addAt(new IcosahedronGeometry(r, detail), color, p);
  }

  dodeca(r: number, color: number, p: Placement = {}): this {
    return this.addAt(new DodecahedronGeometry(r, 0), color, p);
  }

  torus(r: number, tube: number, color: number, p: Placement = {}, arc = Math.PI * 2, rs = 6, ts = 16): this {
    return this.addAt(new TorusGeometry(r, tube, rs, ts, arc), color, p);
  }

  /** A box-shaped rod between two points. */
  rod(a: Vector3, b: Vector3, thickness: number, color: number): this {
    const d = tmpP.copy(b).sub(a);
    const len = d.length();
    if (len < 1e-4) return this;
    const g = new BoxGeometry(thickness, len, thickness);
    tmpQ.setFromUnitVectors(UP, d.normalize());
    const mid = a.clone().add(b).multiplyScalar(0.5);
    tmpM.compose(mid, tmpQ, tmpS.set(1, 1, 1));
    return this.add(g, color, tmpM);
  }

  /**
   * Raw triangles (non-indexed positions) with a colour of their own per
   * vertex (sRGB hex, one per vertex): terrain that changes from grass to
   * rock and snow.
   */
  painted(positions: number[], colors: readonly number[]): this {
    if (!positions.length) return this;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    if (this.base) g.applyMatrix4(this.base);
    const cols = new Float32Array((positions.length / 3) * 3);
    for (let i = 0; i < colors.length; i++) {
      tmpColor.setHex(colors[i]!);
      cols[i * 3] = tmpColor.r;
      cols[i * 3 + 1] = tmpColor.g;
      cols[i * 3 + 2] = tmpColor.b;
    }
    g.setAttribute('color', new BufferAttribute(cols, 3));
    this.tag(g, colors[0] ?? 0);
    this.parts.push(g);
    return this;
  }

  /** Raw triangles (non-indexed positions) with one colour. */
  triangles(positions: number[], color: number): this {
    if (!positions.length) return this;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return this.add(g, color);
  }

  /** A point to measure from or go back to (see `footprint`, `rollback`). */
  mark(): number {
    return this.parts.length;
  }

  /**
   * The ground a thing built since `mark` stands on: the middle of its
   * outline seen from above and the radius that covers it (its longer half),
   * or null when nothing was built. Only what is above the ground counts (a
   * dune is a sphere mostly sunk into the sand).
   */
  footprint(mark: number): { x: number; z: number; r: number; top: number } | null {
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    let top = -Infinity;
    for (let i = mark; i < this.parts.length; i++) {
      const pos = this.parts[i]!.attributes.position!;
      for (let k = 0; k < pos.count; k++) {
        if (pos.getY(k) <= 0) continue;
        const x = pos.getX(k);
        const z = pos.getZ(k);
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (z < z0) z0 = z;
        if (z > z1) z1 = z;
        if (pos.getY(k) > top) top = pos.getY(k);
      }
    }
    if (x0 > x1) return null;
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.max(x1 - x0, z1 - z0) / 2, top };
  }

  /** Throw away everything built since `mark` (it did not fit where it was put). */
  rollback(mark: number): void {
    for (const p of this.parts.splice(mark)) p.dispose();
  }

  /** Merge everything added so far; returns null when empty. */
  build(): BufferGeometry | null {
    if (!this.parts.length) return null;
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    if (!merged) return null;
    merged.computeBoundingSphere();
    return merged;
  }
}
