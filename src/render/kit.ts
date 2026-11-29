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
    this.parts.push(g);
    return this;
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

  /** Raw triangles (non-indexed positions) with one colour. */
  triangles(positions: number[], color: number): this {
    if (!positions.length) return this;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return this.add(g, color);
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
