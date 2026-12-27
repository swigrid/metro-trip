/**
 * Checks on a train's finished geometry, as it stands on the track: faces of different colours
 * lying in one plane over each other (they flicker on screen), and parts that touch nothing
 * (they hang in the air). Used by tests/detailGeometry.test.ts.
 */
import type { BufferGeometry, InstancedMesh, Material, Mesh, Object3D } from 'three';
import { BackSide, DoubleSide, Matrix4, Vector3 } from 'three';

/** One triangle in world space, with what it is painted with and which part it belongs to. */
interface Tri {
  a: Vector3;
  b: Vector3;
  c: Vector3;
  n: Vector3;
  d: number;
  min: Vector3;
  max: Vector3;
  paint: string;
  twoSided: boolean;
  part: number;
  where: string;
}

export interface Overlap {
  where: [string, string];
  /** The two colours (hex) where the faces are vertex-coloured. */
  paints: [string, string];
  at: [number, number, number];
  area: number;
  gap: number;
}

export interface Floating {
  where: string;
  at: [number, number, number];
  size: [number, number, number];
  tris: number;
}

const r3 = (v: Vector3): [number, number, number] => [
  Math.round(v.x * 1000) / 1000,
  Math.round(v.y * 1000) / 1000,
  Math.round(v.z * 1000) / 1000,
];

/** Every visible triangle of `root`, in world space, grouped into parts (pieces whose vertices meet). */
export function collect(root: Object3D): { tris: Tri[]; parts: number } {
  root.updateMatrixWorld(true);
  const tris: Tri[] = [];
  let parts = 0;
  const shown = (o: Object3D | null): boolean => !o || (o.visible && shown(o.parent));
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !shown(mesh)) return;
    if (Array.isArray(mesh.material)) return;
    const mat = mesh.material as Material & {
      color?: { r: number; g: number; b: number };
      vertexColors?: boolean;
    };
    // Shadow stand-ins and anything not drawn in colour.
    if (mat.colorWrite === false || (mesh.layers.mask & 1) === 0) return;
    const inst = mesh as unknown as InstancedMesh;
    const count = inst.isInstancedMesh ? inst.count : 1;
    const geo = mesh.geometry as BufferGeometry;
    const pos = geo.attributes.position!;
    const colors = mat.vertexColors ? geo.attributes.color : undefined;
    const index = geo.index;
    const n = index ? index.count : pos.count;
    const im = new Matrix4();
    const m = new Matrix4();
    const where = `${(mesh.userData.part as string | undefined) ?? mat.type}${inst.isInstancedMesh ? '[i]' : ''}`;
    const twoSided = mat.side === DoubleSide;
    const flip = mat.side === BackSide;
    for (let k = 0; k < count; k++) {
      m.copy(mesh.matrixWorld);
      if (inst.isInstancedMesh) {
        inst.getMatrixAt(k, im);
        m.multiply(im);
      }
      // Parts: vertices that meet (same place) belong to the same part.
      const verts: Vector3[] = [];
      for (let i = 0; i < pos.count; i++)
        verts.push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(m));
      const parent = verts.map((_, i) => i);
      const find = (i: number): number => {
        while (parent[i] !== i) {
          parent[i] = parent[parent[i]!]!;
          i = parent[i]!;
        }
        return i;
      };
      const unite = (i: number, j: number) => {
        const a = find(i);
        const b = find(j);
        if (a !== b) parent[a] = b;
      };
      const at = new Map<string, number>();
      verts.forEach((v, i) => {
        const key = `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`;
        const j = at.get(key);
        if (j === undefined) at.set(key, i);
        else unite(i, j);
      });
      for (let t = 0; t < n; t += 3) {
        const i0 = index ? index.getX(t) : t;
        const i1 = index ? index.getX(t + 1) : t + 1;
        const i2 = index ? index.getX(t + 2) : t + 2;
        unite(i0, i1);
        unite(i0, i2);
      }
      const ids = new Map<number, number>();
      for (let t = 0; t < n; t += 3) {
        const i0 = index ? index.getX(t) : t;
        const i1 = index ? index.getX(t + 1) : t + 1;
        const i2 = index ? index.getX(t + 2) : t + 2;
        const a = verts[i0]!;
        const b = flip ? verts[i2]! : verts[i1]!;
        const c = flip ? verts[i1]! : verts[i2]!;
        const nn = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
        const len = nn.length();
        if (len < 1e-9) continue;
        nn.divideScalar(len);
        const root = find(i0);
        let part = ids.get(root);
        if (part === undefined) {
          part = parts++;
          ids.set(root, part);
        }
        let paint = mat.uuid;
        if (colors) {
          // The colour as painted (sRGB), to the nearest step of 1/255.
          const srgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
          const ch = (get: (i: number) => number) =>
            Math.round(srgb((get(i0) + get(i1) + get(i2)) / 3) * 255);
          const rgb =
            (Math.min(
              255,
              ch((i) => colors.getX(i)),
            ) <<
              16) |
            (Math.min(
              255,
              ch((i) => colors.getY(i)),
            ) <<
              8) |
            Math.min(
              255,
              ch((i) => colors.getZ(i)),
            );
          paint += `|${rgb.toString(16).padStart(6, '0')}`;
        }
        tris.push({
          a,
          b,
          c,
          n: nn,
          d: nn.dot(a),
          min: new Vector3().copy(a).min(b).min(c),
          max: new Vector3().copy(a).max(b).max(c),
          paint,
          twoSided,
          part,
          where,
        });
      }
    }
  });
  return { tris, parts };
}

// ---------- faces over each other in one plane ----------

/**
 * Where two triangles in (nearly) the same plane cover each other: the area, and how far apart
 * their planes are in the middle of it.
 */
function shared(p: Tri, q: Tri): { area: number; gap: number; at: Vector3 } {
  // A 2D frame in p's plane.
  const n = p.n;
  const u = Math.abs(n.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  u.sub(n.clone().multiplyScalar(u.dot(n))).normalize();
  const v = new Vector3().crossVectors(n, u);
  const flat = (t: Tri) => {
    const pts = [t.a, t.b, t.c].map((w) => [w.dot(u), w.dot(v)] as [number, number]);
    // Counter-clockwise.
    const s =
      (pts[1]![0] - pts[0]![0]) * (pts[2]![1] - pts[0]![1]) -
      (pts[2]![0] - pts[0]![0]) * (pts[1]![1] - pts[0]![1]);
    return s < 0 ? [pts[0]!, pts[2]!, pts[1]!] : pts;
  };
  let poly = flat(p);
  const clipper = flat(q);
  for (let i = 0; i < 3 && poly.length; i++) {
    const [ax, ay] = clipper[i]!;
    const [bx, by] = clipper[(i + 1) % 3]!;
    const side = (x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const out: [number, number][] = [];
    for (let k = 0; k < poly.length; k++) {
      const c = poly[k]!;
      const d = poly[(k + 1) % poly.length]!;
      const sc = side(c[0], c[1]);
      const sd = side(d[0], d[1]);
      if (sc >= 0) out.push(c);
      if (sc >= 0 !== sd >= 0) {
        const f = sc / (sc - sd);
        out.push([c[0] + (d[0] - c[0]) * f, c[1] + (d[1] - c[1]) * f]);
      }
    }
    poly = out;
  }
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let k = 0; k < poly.length; k++) {
    const c = poly[k]!;
    const d = poly[(k + 1) % poly.length]!;
    area += c[0] * d[1] - d[0] * c[1];
    cx += c[0];
    cy += c[1];
  }
  if (!poly.length) return { area: 0, gap: Infinity, at: new Vector3() };
  // The middle of the shared patch on p's plane, and how far q's plane is from it along p's normal.
  const m = u
    .clone()
    .multiplyScalar(cx / poly.length)
    .addScaledVector(v, cy / poly.length)
    .addScaledVector(n, p.d);
  const gap = Math.abs((q.n.dot(m) - q.d) / q.n.dot(n));
  return { area: Math.abs(area) / 2, gap, at: m };
}

/**
 * Faces painted differently that lie over each other closer than `gap` metres, facing the same way
 * (or either way when one of them is seen from both sides), over more than `minArea` square metres.
 */
export function overlaps(tris: Tri[], gap = 0.0015, minArea = 2e-5): Overlap[] {
  const buckets = new Map<string, Tri[]>();
  const nKey = (t: Tri, s: number) =>
    `${Math.round(t.n.x * s * 20)},${Math.round(t.n.y * s * 20)},${Math.round(t.n.z * s * 20)}`;
  const cell = 0.01;
  for (const t of tris) {
    const k = `${nKey(t, 1)}|${Math.round(t.d / cell)}`;
    let b = buckets.get(k);
    if (!b) buckets.set(k, (b = []));
    b.push(t);
  }
  const out: Overlap[] = [];
  const seen = new Set<string>();
  for (const t of tris) {
    const keys: string[] = [];
    for (const s of t.twoSided ? [1, -1] : [1]) {
      const dk = Math.round((s * t.d) / cell);
      for (const dd of [dk - 1, dk, dk + 1]) keys.push(`${nKey(t, s)}|${dd}`);
    }
    for (const k of keys)
      for (const o of buckets.get(k) ?? []) {
        if (o === t || o.paint === t.paint) continue;
        const dot = o.n.dot(t.n);
        if (dot < 0.9995 && !((t.twoSided || o.twoSided) && dot < -0.9995)) continue;
        if (o.min.x > t.max.x || o.max.x < t.min.x) continue;
        if (o.min.y > t.max.y || o.max.y < t.min.y) continue;
        if (o.min.z > t.max.z || o.max.z < t.min.z) continue;
        const sh = shared(t, o);
        if (sh.area < minArea || sh.gap > gap) continue;
        const area = sh.area;
        const where: [string, string] = [t.where, o.where].sort() as [string, string];
        const c = sh.at;
        const key = `${where.join('/')}@${Math.round(c.x * 10)},${Math.round(c.y * 10)},${Math.round(c.z * 10)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const hex = (p: string) => p.split('|')[1] ?? p.slice(0, 4);
        out.push({
          where,
          paints: [hex(t.paint), hex(o.paint)],
          at: r3(c),
          area: Math.round(area * 1e6) / 1e6,
          gap: Math.round(sh.gap * 1e5) / 1e5,
        });
      }
  }
  return out;
}

// ---------- parts that touch nothing ----------

/** Does the triangle touch the box (centre `c`, half sizes `h`)? (Separating axes.) */
function triBox(t: Tri, c: Vector3, h: Vector3): boolean {
  const v = [t.a, t.b, t.c].map((p) => p.clone().sub(c));
  const e = [v[1]!.clone().sub(v[0]!), v[2]!.clone().sub(v[1]!), v[0]!.clone().sub(v[2]!)];
  const axes: Vector3[] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1), t.n];
  for (const ed of e) {
    axes.push(new Vector3(0, -ed.z, ed.y), new Vector3(ed.z, 0, -ed.x), new Vector3(-ed.y, ed.x, 0));
  }
  for (const ax of axes) {
    if (ax.lengthSq() < 1e-14) continue;
    const p = v.map((w) => w.dot(ax));
    const r = h.x * Math.abs(ax.x) + h.y * Math.abs(ax.y) + h.z * Math.abs(ax.z);
    if (Math.min(...p) > r || Math.max(...p) < -r) return false;
  }
  return true;
}

/**
 * Groups of parts that touch (within `reach` metres) each other but nothing else of the train:
 * every group except the biggest one of each car hangs in the air. `carOf` says which car a point
 * belongs to (by where it is along the train).
 */
export function floating(tris: Tri[], parts: number, carOf: (x: number) => number, reach = 0.01): Floating[] {
  const byPart: Tri[][] = Array.from({ length: parts }, () => []);
  for (const t of tris) byPart[t.part]!.push(t);
  // A grid over the train for finding neighbours.
  const size = 0.25;
  const grid = new Map<string, Tri[]>();
  const cells = (min: Vector3, max: Vector3, f: (k: string) => void) => {
    for (let x = Math.floor(min.x / size); x <= Math.floor(max.x / size); x++)
      for (let y = Math.floor(min.y / size); y <= Math.floor(max.y / size); y++)
        for (let z = Math.floor(min.z / size); z <= Math.floor(max.z / size); z++) f(`${x},${y},${z}`);
  };
  for (const t of tris)
    cells(t.min, t.max, (k) => {
      let g = grid.get(k);
      if (!g) grid.set(k, (g = []));
      g.push(t);
    });
  const parent = Array.from({ length: parts }, (_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  const boxes = byPart.map((ts) => {
    const min = new Vector3(Infinity, Infinity, Infinity);
    const max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const t of ts) {
      min.min(t.min);
      max.max(t.max);
    }
    return { min, max };
  });
  const c = new Vector3();
  const h = new Vector3();
  for (let p = 0; p < parts; p++) {
    const ts = byPart[p]!;
    if (!ts.length) continue;
    // Test each triangle's own box (grown by the reach) against other parts' triangles.
    for (const t of ts) {
      const min = t.min.clone().subScalar(reach);
      const max = t.max.clone().addScalar(reach);
      c.addVectors(min, max).multiplyScalar(0.5);
      h.subVectors(max, min).multiplyScalar(0.5);
      cells(min, max, (k) => {
        for (const o of grid.get(k) ?? []) {
          if (o.part === p || find(o.part) === find(p)) continue;
          if (o.min.x > max.x || o.max.x < min.x || o.min.y > max.y || o.max.y < min.y) continue;
          if (o.min.z > max.z || o.max.z < min.z) continue;
          // The other triangle must touch this triangle's neighbourhood: a box round it, then
          // closer: its plane within reach.
          if (!triBox(o, c, h)) continue;
          parent[find(o.part)] = find(p);
        }
      });
    }
  }
  // Per car: the biggest group is the car; any other group floats.
  const groups = new Map<number, { parts: number[]; tris: number; car: number }>();
  for (let p = 0; p < parts; p++) {
    if (!byPart[p]!.length) continue;
    const r = find(p);
    let g = groups.get(r);
    if (!g) {
      const b = boxes[p]!;
      groups.set(r, (g = { parts: [], tris: 0, car: carOf((b.min.x + b.max.x) / 2) }));
    }
    g.parts.push(p);
    g.tris += byPart[p]!.length;
  }
  const biggest = new Map<number, number>();
  for (const [r, g] of groups)
    if ((groups.get(biggest.get(g.car) ?? -1)?.tris ?? -1) < g.tris) biggest.set(g.car, r);
  const out: Floating[] = [];
  for (const [r, g] of groups) {
    if (biggest.get(g.car) === r) continue;
    const min = new Vector3(Infinity, Infinity, Infinity);
    const max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const p of g.parts) {
      min.min(boxes[p]!.min);
      max.max(boxes[p]!.max);
    }
    const where = [...new Set(g.parts.flatMap((p) => byPart[p]!.map((t) => t.where)))].join(',');
    out.push({
      where,
      at: r3(min.clone().add(max).multiplyScalar(0.5)),
      size: r3(max.clone().sub(min)),
      tris: g.tris,
    });
  }
  return out;
}
