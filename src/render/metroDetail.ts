/*
 * A detailed metro (a design proposal, shown only with `?vlak=novy`): the
 * same train the game knows, with the same doors, pantographs, lights,
 * paint and stickers, but modelled like a fine model train. A rounded nose
 * with a big raked windscreen in a dark mask, recessed windows with glass
 * and gaskets, plug doors with windows, seats and poles behind the glass,
 * bogies with springs and turning wheels that follow the curves, couplers,
 * bellows between the cars, air conditioning on the roof and a proper
 * single-arm pantograph on insulators. Our own design: inspired by the
 * friendly look of a city metro, no real vehicle, livery or logo.
 */
import {
  BufferGeometry,
  Color,
  DoubleSide,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Path,
  Quaternion,
  Shape,
  ShapeGeometry,
  Vector3,
} from 'three';
import type { StickerId } from '../core/album';
import { DECAL_GEO, decalMaterial } from './decals';
import { GeoBuilder } from './kit';
import { MAT, shade } from './materials';
import { RAIL_TOP } from './trackView';
import {
  BOGIE,
  CAR_GAP,
  CAR_LENGTH,
  CAR_WIDTH,
  TrainBase,
  type CarView,
  type PantographLike,
  type TrainLook,
  type TrainTrack,
  type TrainUpdate,
} from './train';
import type { MetroSet } from './trainSets';

const L = CAR_LENGTH / 2;
const HALF = CAR_WIDTH / 2;
/** Floor and door sill above the rail head. */
const FLOOR = 0.64;
/** Window band. */
const SILL = 1.62;
const HEAD = 2.48;
/** Where the straight side ends and the roof curves over. */
const EAVE = 2.66;
const WALL = 0.06;
const DOOR_X = [-1.45, 1.45] as const;
const LEAF_W = 0.62;
const LEAF_H = 1.95;
const LEAF_T = 0.05;
/** Plug doors: first out by this much, then they slide. */
const PLUG = 0.075;
/** The nose starts this far from the car's centre. */
const NOSE_X0 = L - 0.85;
/** The green band along the sides and round the front. */
const BAND = [0.98, 1.26] as const;
/** Wheels. */
const WHEEL_R = 0.3;
const AXLE_X = 0.65;
const GAUGE_Z = 0.72;
/** Pantograph base above the rail, and its arms. */
const PANTO_Y = 3.13;
const PANTO_FOLDED = 0.52;
const PANTO_RATE = 2.2;

/** Lamp clusters on the band: where on the nose, and their lamps (x along the cluster, radius, kind). */
const LAMP_TH = 0.42;
const LAMP_Y = 1.12;
const LAMPS: readonly { x: number; r: number; tail: boolean }[] = [
  { x: -0.19, r: 0.045, tail: false },
  { x: -0.06, r: 0.08, tail: false },
  { x: 0.15, r: 0.076, tail: true },
];

const DARK = 0x1b2027;
const GASKET = 0x14181d;
const STEEL = 0xaab2bb;
const SILVER = 0xc6cdd4;
const GREY = 0x3a3f47;
const RUBBER = 0x22262c;

const UP = new Vector3(0, 1, 0);
const tA = new Vector3();
const tB = new Vector3();
const tC = new Vector3();
const tD = new Vector3();
const tM = new Matrix4();
const tM2 = new Matrix4();
const tM3 = new Matrix4();
const tQ = new Quaternion();

// ---------- shapes of the body ----------

/** Half the body's cross-section (z, y), from the bottom edge round the side and over the roof. */
const LOWER: readonly [number, number][] = [
  [1.08, 0.64],
  [1.17, 0.66],
  [1.225, 0.71],
  [1.248, 0.77],
  [1.25, 0.84],
];
const ROOF_EDGE: readonly [number, number][] = [
  [1.25, EAVE],
  [1.247, 2.73],
  [1.232, 2.8],
  [1.2, 2.88],
  [1.15, 2.95],
  [1.08, 3.01],
  [0.98, 3.06],
  [0.84, 3.1],
];
const ROOF_TOP: readonly [number, number][] = [
  [0.84, 3.1],
  [0.66, 3.125],
  [0.44, 3.143],
  [0.22, 3.152],
  [0, 3.155],
];
/** The whole half-section, bottom to top (for the nose and the end walls). */
const SECTION: readonly [number, number][] = [...LOWER, ...ROOF_EDGE, ...ROOF_TOP.slice(1)];

/** Half the body's width at height `y` (the section is monotonic in y). */
function halfWidthAt(y: number): number {
  if (y <= SECTION[0]![1]) return SECTION[0]![0];
  for (let i = 1; i < SECTION.length; i++) {
    const [z1, y1] = SECTION[i]!;
    const [z0, y0] = SECTION[i - 1]!;
    if (y <= y1) return z0 + ((z1 - z0) * (y - y0)) / Math.max(1e-6, y1 - y0);
  }
  return 0;
}

/** A smooth curve through (t, v) points (cubic Hermite with finite-difference tangents). */
function smooth(pts: readonly [number, number][]): (t: number) => number {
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

/** How far the nose reaches ahead of NOSE_X0 at height y: a chin, then the raked windscreen. */
const noseDepth = smooth([
  [0.64, 1.22],
  [0.84, 1.29],
  [1.12, 1.32],
  [1.42, 1.29],
  [1.62, 1.24],
  [2.1, 1.08],
  [2.6, 0.88],
  [2.88, 0.72],
  [3.06, 0.54],
  [3.155, 0.3],
]);
/** Squareness of the nose seen from above (2 = round, higher = square with round corners). */
const noseExp = smooth([
  [0.64, 4.4],
  [1.6, 4.2],
  [2.6, 3.6],
  [3.155, 2.5],
]);

const spow = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;

/** A point of the nose surface: `th` round the front (-pi/2 left side .. pi/2 right side), `y` up. */
function noseAt(th: number, y: number, out: Vector3): Vector3 {
  const w = halfWidthAt(y);
  const d = noseDepth(y);
  const p = 2 / noseExp(y);
  return out.set(NOSE_X0 + d * spow(Math.cos(th), p), y, w * spow(Math.sin(th), p));
}

function noseNormal(th: number, y: number, out: Vector3): Vector3 {
  const e = 0.004;
  const t0 = Math.max(-Math.PI / 2, th - e);
  const t1 = Math.min(Math.PI / 2, th + e);
  const y0 = Math.max(0.64, y - e);
  const y1 = Math.min(3.155, y + e);
  const pu = noseAt(t1, y, tC).sub(noseAt(t0, y, tD));
  const pv = noseAt(th, y1, tA).sub(noseAt(th, y0, tB));
  out.crossVectors(pv, pu);
  if (out.lengthSq() < 1e-10) return out.set(0, 1, 0);
  return out.normalize();
}

/** Triangles with a normal and colour per vertex, wound to face along their normals. */
class Tris {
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

  geometry(): BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/** Mirror a geometry along the car (x -> -x), keeping it wound outwards. */
function mirrored(geo: BufferGeometry, axis: 'x' | 'z'): BufferGeometry {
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

const col = (hex: number) => new Color(hex);

/** A rounded rectangle path (x0..x1, y0..y1, corner radius r). */
function roundRect(
  p: Path,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  reverse = false,
): void {
  const pts: [number, number, number, number][] = [
    // corner centre and start angle of each corner, counter-clockwise from bottom-left
    [x0 + r, y0 + r, Math.PI, 1.5 * Math.PI],
    [x1 - r, y0 + r, 1.5 * Math.PI, 2 * Math.PI],
    [x1 - r, y1 - r, 0, 0.5 * Math.PI],
    [x0 + r, y1 - r, 0.5 * Math.PI, Math.PI],
  ];
  const seq = reverse ? [...pts].reverse() : pts;
  let first = true;
  for (const [cx, cy, a0, a1] of seq) {
    const [s, e] = reverse ? [a1, a0] : [a0, a1];
    for (let k = 0; k <= 3; k++) {
      const a = s + ((e - s) * k) / 3;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (first) p.moveTo(x, y);
      else p.lineTo(x, y);
      first = false;
    }
  }
  p.closePath();
}

/** One car's layout along its length: where its body ends and where its windows are. */
interface CarPlan {
  /** Straight body from xa to xb (a cab's nose continues past it). */
  xa: number;
  xb: number;
  noseFront: boolean;
  noseBack: boolean;
  windows: [number, number][];
}

function carPlan(first: boolean, last: boolean): CarPlan {
  const noseFront = first;
  const noseBack = last && !first;
  const xa = noseBack ? -NOSE_X0 : -L;
  const xb = noseFront ? NOSE_X0 : L;
  const doorways = DOOR_X.map((d) => [d - LEAF_W, d + LEAF_W] as const);
  const bays: [number, number, number, number][] = [
    [xa, doorways[0]![0], noseBack ? 0.6 : 0.14, 0.13],
    [doorways[0]![1], doorways[1]![0], 0.13, 0.13],
    [doorways[1]![1], xb, 0.13, noseFront ? 0.6 : 0.14],
  ];
  const windows: [number, number][] = [];
  for (const [b0, b1, p0, p1] of bays) if (b1 - p1 - (b0 + p0) > 0.3) windows.push([b0 + p0, b1 - p1]);
  return { xa, xb, noseFront, noseBack, windows };
}

// ---------- the pantograph ----------

/** Single-arm pantograph: lower arm from a pivot at the back, knee forward, upper arm back to the head. */
class DetailPantograph implements PantographLike {
  readonly group = new Group();
  private readonly lower: Mesh;
  private readonly upper: Mesh;
  private readonly guide: Mesh;
  private readonly head: Mesh;
  private static readonly P = new Vector3(-0.75, 0.38, 0);
  private static readonly L1 = 1.85;
  private static readonly L2 = 1.3;
  /** Lower arm angle when raised to the open line's wire (rad). */
  private static readonly RAISED_A = (13 * Math.PI) / 180;
  private static readonly RAISED_H = 1.95;
  height = 1.9;
  /** Where the head is along the pantograph now (its contact with the wire). */
  headX = 0.2;

  constructor(
    readonly localX: number,
    mat: MeshLambertMaterial | MeshPhongMaterial,
    owned: { dispose(): void }[],
  ) {
    this.group.position.set(localX, PANTO_Y, 0);
    const mk = (b: GeoBuilder) => {
      const g = b.build()!;
      owned.push(g);
      const m = new Mesh(g, mat);
      this.group.add(m);
      return m;
    };
    const { L1, L2 } = DetailPantograph;

    // Lower arm along +x from the pivot: a tapered tube with a yoke to the bearings and the knee joint.
    const lo = new GeoBuilder();
    lo.cyl(0.042, 0.06, L1 - 0.25, SILVER, { x: 0.2 + (L1 - 0.25) / 2, rz: Math.PI / 2 }, 10);
    for (const z of [-1, 1]) lo.rod(new Vector3(0.45, 0, 0), new Vector3(0.02, 0, z * 0.32), 0.05, SILVER);
    lo.box(0.16, 0.1, 0.18, GREY, { x: 0.38 });
    lo.cyl(0.055, 0.055, 0.2, GREY, { x: L1, rx: Math.PI / 2 }, 10);
    lo.cyl(0.03, 0.03, 0.24, STEEL, { x: L1, rx: Math.PI / 2 }, 8);
    this.lower = mk(lo);

    // Upper arm along +x from the knee: an A-frame narrow at the knee, wide at the head.
    const up = new GeoBuilder();
    for (const z of [-1, 1]) {
      up.rod(new Vector3(0.05, 0, z * 0.05), new Vector3(L2, 0, z * 0.36), 0.04, SILVER);
      up.cyl(0.03, 0.03, 0.08, GREY, { x: L2, z: z * 0.36, rx: Math.PI / 2 }, 8);
    }
    for (const t of [0.42, 0.78])
      up.rod(
        new Vector3(L2 * t, 0, -0.05 - 0.31 * t),
        new Vector3(L2 * t, 0, 0.05 + 0.31 * t),
        0.025,
        SILVER,
      );
    up.rod(new Vector3(0, 0, 0), new Vector3(-0.22, -0.05, 0), 0.06, GREY);
    this.upper = mk(up);

    // The guide rod that keeps the head level: a unit rod, stretched each frame.
    const gd = new GeoBuilder();
    gd.cyl(0.018, 0.018, 1, STEEL, { y: 0.5 }, 6);
    this.guide = mk(gd);

    // Head: frame, two carbon strips on their carriers, springs and the horns bent down at the ends.
    const hd = new GeoBuilder();
    hd.cyl(0.028, 0.028, 0.82, GREY, { rx: Math.PI / 2 }, 8);
    for (const z of [-1, 1]) {
      hd.box(0.44, 0.035, 0.05, GREY, { y: 0.06, z: z * 0.42 });
      for (const x of [-0.16, 0.16]) hd.cyl(0.028, 0.028, 0.07, 0x5a616b, { x, y: 0.1, z: z * 0.42 }, 8);
    }
    for (const x of [-0.16, 0.16]) {
      hd.box(0.085, 0.04, 1.24, 0xb8c0c8, { x, y: 0.125 });
      hd.box(0.062, 0.022, 1.18, 0x2a2b2f, { x, y: 0.149 });
      for (const z of [-1, 1]) {
        const pts = [
          new Vector3(x, 0.125, z * 0.6),
          new Vector3(x, 0.105, z * 0.78),
          new Vector3(x, 0.035, z * 0.9),
          new Vector3(x, -0.07, z * 0.95),
        ];
        for (let k = 0; k < 3; k++) hd.rod(pts[k]!, pts[k + 1]!, 0.032, SILVER);
      }
    }
    this.head = mk(hd);
    this.setHeight(this.height);
  }

  /** The base on its insulators, built into the car's own mesh (it never moves). */
  static base(b: GeoBuilder, insulator: number): void {
    for (const x of [-0.62, 0.62])
      for (const z of [-0.42, 0.42]) {
        b.cyl(0.04, 0.05, 0.22, insulator, { x, y: 0.11, z }, 8);
        for (const y of [0.05, 0.1, 0.15]) b.cyl(0.09, 0.09, 0.022, insulator, { x, y, z }, 10);
        b.cyl(0.05, 0.05, 0.03, STEEL, { x, y: 0.225, z }, 8);
      }
    for (const z of [-0.42, 0.42]) b.box(1.9, 0.07, 0.07, GREY, { y: 0.27, z });
    for (const x of [-0.62, 0.62, -0.75]) b.box(0.07, 0.07, 0.84, GREY, { x, y: 0.27 });
    for (const z of [-0.36, 0.36]) b.box(0.13, 0.13, 0.09, 0x2b3038, { x: -0.75, y: 0.34, z });
    b.cyl(0.035, 0.035, 0.8, STEEL, { x: -0.75, y: 0.38, rx: Math.PI / 2 }, 8);
    // Lifting device: an air bellows and its rod.
    b.cyl(0.075, 0.075, 0.42, 0x2b3038, { x: -0.3, y: 0.34, rz: Math.PI / 2 }, 10);
    b.cyl(0.02, 0.02, 0.3, STEEL, { x: -0.6, y: 0.35, rz: Math.PI / 2 }, 6);
    // The cable from the pantograph down to the roof.
    const c = [new Vector3(0.95, 0.27, 0.42), new Vector3(1.12, 0.2, 0.5), new Vector3(1.3, 0.03, 0.55)];
    for (let k = 0; k < 2; k++) b.rod(c[k]!, c[k + 1]!, 0.045, 0x1c1e22);
  }

  private static place(m: Mesh, a: Vector3, angle: number): void {
    m.position.copy(a);
    m.rotation.set(0, 0, angle);
  }

  /** Put the top of the carbon strips at `h` above the pantograph base. */
  setHeight(h: number): void {
    this.height = h;
    const { P, L1, L2, RAISED_A, RAISED_H } = DetailPantograph;
    // The lower arm rises with the head; the upper arm reaches back from the knee to it.
    const k = (h - (P.y + 0.16)) / (RAISED_H - (P.y + 0.16));
    const a = Math.max(0, k) * RAISED_A;
    const K = tA.set(P.x + Math.cos(a) * L1, P.y + Math.sin(a) * L1, 0);
    const hy = h - 0.16;
    const dy = Math.min(L2 * 0.999, Math.max(-L2 * 0.999, hy - K.y));
    const hx = K.x - Math.sqrt(L2 * L2 - dy * dy);
    this.headX = hx;
    DetailPantograph.place(this.lower, P, a);
    const b = Math.atan2(hy - K.y, hx - K.x);
    DetailPantograph.place(this.upper, K, b);
    // Guide rod: from below the pivot to the stub behind the knee.
    const g0 = tB.set(P.x - 0.1, P.y - 0.08, 0);
    const g1 = tC.set(
      K.x - Math.cos(b) * 0.22 + Math.sin(b) * 0.05,
      K.y - Math.sin(b) * 0.22 - Math.cos(b) * 0.05,
      0,
    );
    tD.subVectors(g1, g0);
    this.guide.position.copy(g0);
    const len = tD.length();
    this.guide.quaternion.setFromUnitVectors(UP, tD.normalize());
    this.guide.scale.set(1, len, 1);
    this.head.position.set(hx, hy, 0);
  }
}

// ---------- the train ----------

/** The detailed metro. */
export class DetailedMetro extends TrainBase {
  readonly electric = true;
  /** Paint and parts (vertex colours): smooth, with a little sheen. */
  private readonly bodyMat: MeshPhongMaterial;
  private readonly interiorMat: MeshLambertMaterial;
  private readonly glassMat: MeshPhongMaterial;
  /** Door leaves, bogies and wheelsets of the whole train: instanced, placed in world space each frame. */
  private readonly leaves: InstancedMesh;
  private readonly leafGlass: InstancedMesh;
  private readonly bogies: InstancedMesh;
  private readonly wheelsets: InstancedMesh;
  private travelled = 0;
  private pantoFresh = true;
  /** Far from the camera: the inside is hidden and the bogies simpler (see `setFar`). */
  private far = false;
  private camDist = 0;
  private readonly inside: Mesh[] = [];
  private readonly near: { bogie: BufferGeometry; wheels: BufferGeometry; leaf: BufferGeometry };
  private readonly farGeo: { bogie: BufferGeometry; wheels: BufferGeometry; leaf: BufferGeometry };

  constructor(set: MetroSet, look: TrainLook = {}) {
    super(set, look);
    this.bodyMat = new MeshPhongMaterial({
      vertexColors: true,
      side: DoubleSide,
      specular: 0x2a2a2a,
      shininess: 28,
    });
    this.interiorMat = new MeshLambertMaterial({
      vertexColors: true,
      emissive: 0x8c7a5c,
      emissiveIntensity: 0,
    });
    this.glassMat = new MeshPhongMaterial({
      vertexColors: true,
      side: DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      specular: 0xdfefff,
      shininess: 90,
      emissive: 0xffd98a,
      emissiveIntensity: 0,
    });
    this.owned.push(this.bodyMat, this.interiorMat, this.glassMat);
    this.doorSpec = { leafW: LEAF_W, leafH: LEAF_H, bottom: 0.62, halfWidth: HALF };
    this.stickerX = 0;
    this.stickerY = 1.23;

    for (let i = 0; i < set.cars; i++) {
      const first = i === 0;
      const last = i === set.cars - 1;
      const g = new Group();
      const plan = carPlan(first, last);
      const color = set.carBodies?.[i] ?? set.body;
      const body = new GeoBuilder();
      const interior = new GeoBuilder();
      const glass = new GeoBuilder();
      const glow = new GeoBuilder();
      this.buildShell(body, glass, plan, color);
      this.buildUnder(body, plan);
      this.buildRoof(body, first, last, set.cars);
      this.buildInterior(interior, glow, plan);
      if (plan.noseFront) this.buildNose(body, glass, interior, glow, color, 1, true);
      if (plan.noseBack) this.buildNose(body, glass, interior, glow, color, -1, false);
      const shell = new Mesh(body.build()!, this.bodyMat);
      shell.castShadow = true;
      g.add(shell);
      // How far the camera is (not the sun's shadow camera): for the simpler look far away.
      if (first)
        shell.onBeforeRender = (_r, _s, cam) => {
          if (!(cam as { isPerspectiveCamera?: boolean }).isPerspectiveCamera) return;
          let d = Infinity;
          for (const c of this.cars) d = Math.min(d, cam.position.distanceTo(c.group.position));
          this.camDist = d;
        };
      const gl = glass.build();
      if (gl) g.add(new Mesh(gl, this.glassMat));
      for (const [geo, mat] of [
        [interior.build(), this.interiorMat],
        [glow.build(), MAT.glow],
      ] as const)
        if (geo) {
          const m = new Mesh(geo, mat);
          g.add(m);
          this.inside.push(m);
        }
      const lit = this.buildLamps(g, plan);
      if (lit) g.add(lit);

      const pantograph =
        first || (last && set.cars > 2)
          ? new DetailPantograph(first ? -1.35 : 1.35, this.bodyMat, this.owned)
          : null;
      if (pantograph) g.add(pantograph.group);
      this.group.add(g);
      this.cars.push({ group: g, doors: null, doorX: DOOR_X, pantograph });
    }

    // Door leaves (with their windows), bogies and wheelsets: four draw calls for the whole train.
    const leaf = this.leafGeometry(set.doors);
    this.leaves = this.instanced(leaf.body, this.bodyMat, set.cars * 8);
    this.leafGlass = this.instanced(leaf.glass, this.glassMat, set.cars * 8);
    this.near = { bogie: bogieGeometry(set.skirt), wheels: wheelsetGeometry(), leaf: leaf.body };
    this.farGeo = {
      bogie: bogieGeometry(set.skirt, true),
      wheels: wheelsetGeometry(true),
      leaf: farLeaf(set.doors),
    };
    this.owned.push(
      this.near.bogie,
      this.near.wheels,
      this.farGeo.bogie,
      this.farGeo.wheels,
      this.farGeo.leaf,
    );
    this.bogies = this.instanced(this.near.bogie, this.bodyMat, set.cars * 2);
    this.wheelsets = this.instanced(this.near.wheels, this.bodyMat, set.cars * 4);
    for (const c of this.cars) c.doors = this.leaves;

    this.mountHeadlight(L + 0.75, 1.12);
  }

  private instanced(geo: BufferGeometry, mat: MeshPhongMaterial, n: number): InstancedMesh {
    const m = new InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    // Placed in world space each frame: its bounds would be stale (taps go by the cars).
    m.raycast = () => undefined;
    this.group.add(m);
    return m;
  }

  // ----- body shell -----

  private buildShell(b: GeoBuilder, glass: GeoBuilder, plan: CarPlan, color: number): void {
    const { xa, xb } = plan;
    const set = this.set as MetroSet;
    const doorways = DOOR_X.map((d) => [d - LEAF_W, d + LEAF_W] as const);
    const solid: [number, number][] = [];
    let x = xa;
    for (const [d0, d1] of doorways) {
      solid.push([x, d0]);
      x = d1;
    }
    solid.push([x, xb]);

    const bodyC = col(color);
    const roofC = col(set.roof);
    // Rounded lower edge (cut at the doorways) and the roof (over the whole car).
    for (const [x0, x1] of solid) b.addPainted(loft(LOWER, x0, x1, bodyC));
    b.addPainted(loft(ROOF_EDGE, xa, xb, bodyC));
    b.addPainted(loft(ROOF_TOP, xa, xb, roofC));
    // Rain gutters along the roof edge.
    for (const z of [-1, 1])
      b.box(xb - xa, 0.035, 0.035, shade(color, 0.86), { x: (xa + xb) / 2, y: 2.72, z: z * 1.252 });

    // The straight side: a wall with the doorways cut out and rounded window openings.
    const side = new Shape();
    side.moveTo(xa, 0.84);
    for (const [d0, d1] of doorways) {
      side.lineTo(d0, 0.84);
      side.lineTo(d0, FLOOR + LEAF_H + 0.01);
      side.lineTo(d1, FLOOR + LEAF_H + 0.01);
      side.lineTo(d1, 0.84);
    }
    side.lineTo(xb, 0.84);
    side.lineTo(xb, EAVE);
    side.lineTo(xa, EAVE);
    side.closePath();
    for (const [w0, w1] of plan.windows) {
      const h = new Path();
      roundRect(h, w0, SILL, w1, HEAD, 0.08, true);
      side.holes.push(h);
    }
    const wall = new ExtrudeGeometry(side, { depth: WALL, bevelEnabled: false, curveSegments: 3 });
    wall.translate(0, 0, HALF - WALL);
    b.add(wall.clone(), color);
    b.add(mirrored(wall, 'z'), color);

    // Gaskets and recessed glass in every window, a slim frame bar across the top light.
    for (const [w0, w1] of plan.windows)
      for (const z of [-1, 1]) {
        const ring = new Shape();
        roundRect(ring, w0, SILL, w1, HEAD, 0.08);
        const hole = new Path();
        roundRect(hole, w0 + 0.035, SILL + 0.035, w1 - 0.035, HEAD - 0.035, 0.05, true);
        ring.holes.push(hole);
        const rg = new ShapeGeometry(ring, 3);
        rg.translate(0, 0, HALF - 0.03);
        b.add(z > 0 ? rg : mirrored(rg, 'z'), GASKET);
        const zz = z * (HALF - 0.045);
        b.box(w1 - w0 - 0.04, 0.035, 0.02, GASKET, { x: (w0 + w1) / 2, y: 2.25, z: zz });
        if (w1 - w0 > 1)
          b.box(0.035, HEAD - SILL - 0.04, 0.02, GASKET, { x: (w0 + w1) / 2, y: (SILL + HEAD) / 2, z: zz });
        glass.addPainted(pane(w0 + 0.02, w1 - 0.02, SILL + 0.02, HEAD - 0.02, z * (HALF - 0.046), z));
      }

    // The green band under the windows (the doors are green too), proud of the side by a hair.
    for (const [x0, x1] of solid)
      for (const z of [-1, 1])
        b.box(x1 - x0, BAND[1] - BAND[0], 0.008, set.stripe, {
          x: (x0 + x1) / 2,
          y: (BAND[0] + BAND[1]) / 2,
          z: z * (HALF + 0.004),
        });
    // Door sills and the dark portal behind the plug doors.
    for (const [d0, d1] of doorways)
      for (const z of [-1, 1]) {
        b.box(d1 - d0, 0.03, 0.2, 0xaab2ba, { x: (d0 + d1) / 2, y: FLOOR - 0.005, z: z * (HALF - 0.1) });
        for (const x of [d0 + 0.015, d1 - 0.015])
          b.box(0.03, LEAF_H, WALL, GASKET, { x, y: FLOOR + LEAF_H / 2, z: z * (HALF - WALL / 2 - 0.004) });
      }

    // Flat ends between cars: the end wall and half of the bellows.
    for (const end of [plan.noseBack ? 0 : -1, plan.noseFront ? 0 : 1])
      if (end) {
        b.addPainted(endWall(end * L, bodyC));
        bellows(b, end);
      }
  }

  // ----- under the floor -----

  private buildUnder(b: GeoBuilder, plan: CarPlan): void {
    const set = this.set as MetroSet;
    const sk = set.skirt;
    b.box(plan.xb - plan.xa - 0.1, 0.07, 2.12, 0x23272e, { x: (plan.xa + plan.xb) / 2, y: FLOOR - 0.04 });
    // Equipment boxes between the bogies, different on each side.
    const boxes: [number, number, number, number, number][] = [
      // x0, x1, depth (from the side inwards), bottom, shade
      [-0.95, 0.05, 0.5, 0.24, 1],
      [0.15, 0.95, 0.42, 0.33, 0.85],
    ];
    for (const z of [-1, 1])
      for (const [x0, x1, d, y0, f] of boxes) {
        const xs = z > 0 ? [x0, x1] : [-x1, -x0];
        const xc = (xs[0]! + xs[1]!) / 2;
        const zc = z * (1.02 - d / 2);
        b.box(x1 - x0, FLOOR - 0.04 - y0, d, shade(sk, f * 1.15), {
          x: xc,
          y: (y0 + FLOOR - 0.04) / 2,
          z: zc,
        });
        // Louvres and a handle on the outer face.
        for (let k = 0; k < 4; k++)
          b.box(x1 - x0 - 0.16, 0.022, 0.012, shade(sk, 0.6), {
            x: xc,
            y: y0 + 0.07 + k * 0.06,
            z: z * 1.022,
          });
      }
    // An air reservoir along one side, a cable duct along the other.
    b.cyl(0.11, 0.11, 0.95, 0x4a515b, { x: 0.4, y: 0.42, z: -0.3, rz: Math.PI / 2 }, 12);
    b.box(1.9, 0.08, 0.1, 0x2a2e35, { y: 0.52, z: 0.25 });
    // Bar couplers to the neighbours (the front's automatic coupler is part of the nose).
    for (const end of [-1, 1])
      if (end < 0 ? !plan.noseBack : !plan.noseFront) {
        b.box(0.5, 0.12, 0.16, 0x30353d, { x: end * (L - 0.05), y: 0.5 });
        b.box(0.08, 0.2, 0.22, 0x4a515b, { x: end * (L + 0.2), y: 0.5 });
      }
  }

  // ----- roof -----

  private buildRoof(b: GeoBuilder, first: boolean, last: boolean, cars: number): void {
    const set = this.set as MetroSet;
    const hasPanto = first || (last && cars > 2);
    const px = first ? -1.35 : 1.35;
    const ac = (xc: number, len: number) => airCon(b, xc, len, shade(set.roof, 1.04));
    if (hasPanto) {
      b.base = new Matrix4().makeTranslation(px, PANTO_Y, 0);
      DetailPantograph.base(b, 0xa8452c);
      b.base = null;
      const dir = first ? 1 : -1;
      // Main switch box with its insulator, where the cable comes down.
      b.box(0.42, 0.2, 0.38, shade(set.roof, 0.8), { x: px + 1.45, y: 3.2, z: 0.45 });
      b.cyl(0.035, 0.045, 0.14, 0xa8452c, { x: px + 1.45, y: 3.37, z: 0.45 }, 8);
      // Anti-slip walkway beside the pantograph.
      for (const z of [-0.78, 0.78]) b.box(1.8, 0.015, 0.22, 0x5d646d, { x: px, y: 3.118, z });
      ac(dir * 1.25, 1.45);
    } else {
      ac(0, 1.7);
      for (const x of [-2.25, 2.25]) {
        b.box(0.5, 0.06, 0.5, shade(set.roof, 0.85), { x, y: 3.17 });
        b.box(0.4, 0.02, 0.4, 0x4a515b, { x, y: 3.205 });
      }
    }
  }

  // ----- inside -----

  private buildInterior(b: GeoBuilder, glow: GeoBuilder, plan: CarPlan): void {
    const set = this.set as MetroSet;
    const { xa, xb } = plan;
    const seat = shade(set.stripe, 0.78);
    const seatBack = shade(set.stripe, 0.9);
    const frame = 0x9aa3ad;
    const pole = 0xf2c230;
    const x0 = xa + (plan.noseBack ? 0 : 0.08);
    const x1 = xb - (plan.noseFront ? 0 : 0.08);
    b.box(x1 - x0, 0.04, 2.36, 0x55606c, { x: (x0 + x1) / 2, y: FLOOR - 0.02 });
    b.box(x1 - x0, 0.005, 0.7, 0x6d7885, { x: (x0 + x1) / 2, y: FLOOR + 0.002 });
    b.box(x1 - x0, 0.04, 2.36, 0xe9ecef, { x: (x0 + x1) / 2, y: 2.64 });
    for (const z of [-0.55, 0.55])
      glow.box(x1 - x0 - 0.4, 0.012, 0.16, 0xfff4d8, { x: (x0 + x1) / 2, y: 2.615, z });
    // Handrails under the ceiling and poles by the doors.
    for (const z of [-0.45, 0.45])
      b.cyl(0.018, 0.018, x1 - x0 - 0.3, frame, { x: (x0 + x1) / 2, y: 2.3, z, rz: Math.PI / 2 }, 6);
    for (const dx of DOOR_X) {
      for (const sx of [-0.68, 0.68])
        for (const z of [-0.98, 0.98]) b.cyl(0.024, 0.024, 1.98, pole, { x: dx + sx, y: FLOOR + 0.99, z }, 8);
      b.cyl(0.024, 0.024, 1.98, pole, { x: dx, y: FLOOR + 0.99 }, 8);
    }
    // Seats: pairs facing each other in the middle, a row at each end looking in.
    const row = (x: number, facing: 1 | -1) => {
      for (const z of [-1, 1]) {
        const zc = z * 0.76;
        b.box(0.44, 0.1, 0.8, seat, { x, y: FLOOR + 0.42, z: zc });
        b.box(0.08, 0.66, 0.8, seatBack, { x: x - facing * 0.22, y: FLOOR + 0.78, z: zc, rz: facing * 0.1 });
        b.box(0.05, 0.36, 0.06, frame, { x, y: FLOOR + 0.18, z: zc });
        b.cyl(0.02, 0.02, 0.8, frame, { x: x - facing * 0.25, y: FLOOR + 1.14, z: zc, rx: Math.PI / 2 }, 6);
      }
    };
    row(-0.42, 1);
    row(0.42, -1);
    if (!plan.noseBack) row(xa + 0.55, 1);
    if (!plan.noseFront) row(xb - 0.55, -1);
    // Inner end walls with the way through to the next car.
    for (const end of [plan.noseBack ? 0 : -1, plan.noseFront ? 0 : 1])
      if (end) {
        const x = end * (L - 0.07);
        for (const z of [-1, 1]) b.box(0.05, 1.98, 0.72, 0xdfe3e7, { x, y: FLOOR + 0.99, z: z * 0.83 });
        b.box(0.05, 0.3, 2.36, 0xdfe3e7, { x, y: 2.47 });
      }
  }

  // ----- the nose -----

  private buildNose(
    b: GeoBuilder,
    glass: GeoBuilder,
    interior: GeoBuilder,
    glow: GeoBuilder,
    color: number,
    dir: 1 | -1,
    front: boolean,
  ): void {
    const set = this.set as MetroSet;
    const shell = new Tris();
    const pane = new Tris();
    const glowT = new Tris();
    const WS = { th: 0.8, y0: 1.62, y1: 2.6 };
    const MASK = { th: 0.9, y0: 1.52, y1: 2.88 };
    const SIDEWIN = { th0: 1.02, th1: 1.42, y0: 1.62, y1: 2.4 };
    const DISPLAY = { th: 0.4, y0: 2.66, y1: 2.8 };
    const ths = new Set<number>();
    for (let k = 0; k <= 24; k++) ths.add(-Math.PI / 2 + (k / 24) * Math.PI);
    for (const t of [WS.th, MASK.th, SIDEWIN.th0, SIDEWIN.th1, DISPLAY.th]) {
      ths.add(t);
      ths.add(-t);
    }
    const thList = [...ths].sort((p, q) => p - q);
    const yList = [
      0.64,
      0.66,
      0.71,
      0.77,
      0.84,
      BAND[0],
      1.12,
      BAND[1],
      1.4,
      MASK.y0,
      WS.y0,
      1.76,
      1.92,
      2.08,
      2.24,
      2.4,
      2.5,
      WS.y1,
      DISPLAY.y0,
      2.73,
      DISPLAY.y1,
      MASK.y1,
      2.95,
      3.01,
      3.06,
      3.1,
      3.125,
      3.143,
      3.152,
      3.155,
    ];
    const P = (th: number, y: number) => noseAt(th, y, new Vector3());
    const N = (th: number, y: number) => noseNormal(th, y, new Vector3());
    const bodyC = col(color);
    const black = col(DARK);
    const band = col(set.accent);
    const display = col(0x0b0f14);
    type Cell = 'ws' | 'side' | Color;
    const cell = (th: number, y: number): Cell => {
      const a = Math.abs(th);
      if (a < WS.th && y > WS.y0 && y < WS.y1) return 'ws';
      if (a > SIDEWIN.th0 && a < SIDEWIN.th1 && y > SIDEWIN.y0 && y < SIDEWIN.y1) return 'side';
      if (a < DISPLAY.th && y > DISPLAY.y0 && y < DISPLAY.y1) return display;
      if (a < MASK.th && y > MASK.y0 && y < MASK.y1) return black;
      if (y > BAND[0] && y < BAND[1]) return band;
      return bodyC;
    };
    const kinds: Cell[][] = [];
    for (let j = 0; j + 1 < yList.length; j++) {
      const r: Cell[] = [];
      for (let i = 0; i + 1 < thList.length; i++)
        r.push(cell((thList[i]! + thList[i + 1]!) / 2, (yList[j]! + yList[j + 1]!) / 2));
      kinds.push(r);
    }
    const inset = (th: number, y: number, d: number) => P(th, y).addScaledVector(N(th, y), -d);
    const sky = (y: number) => {
      const k = (y - WS.y0) / (WS.y1 - WS.y0);
      return new Color(0x23384a).lerp(new Color(0x9cc3dc), Math.max(0, Math.min(1, k)) * 0.8);
    };
    for (let j = 0; j + 1 < yList.length; j++)
      for (let i = 0; i + 1 < thList.length; i++) {
        const t0 = thList[i]!;
        const t1 = thList[i + 1]!;
        const y0 = yList[j]!;
        const y1 = yList[j + 1]!;
        const k = kinds[j]![i]!;
        const corners: [number, number][] = [
          [t0, y0],
          [t1, y0],
          [t1, y1],
          [t0, y1],
        ];
        if (k === 'ws' || k === 'side') {
          // Recessed glass, and the gasket round the opening wherever the neighbour is not glass.
          const d = 0.035;
          pane.quad(
            corners.map(([t, y]) => inset(t, y, d)),
            corners.map(([t, y]) => N(t, y)),
            corners.map(([, y]) => sky(y)),
          );
          const nb: [number, number, [number, number], [number, number]][] = [
            [j - 1, i, [t0, y0], [t1, y0]],
            [j + 1, i, [t0, y1], [t1, y1]],
            [j, i - 1, [t0, y0], [t0, y1]],
            [j, i + 1, [t1, y0], [t1, y1]],
          ];
          for (const [jj, ii, a, c] of nb) {
            if (kinds[jj]?.[ii] === k) continue;
            shell.quad(
              [P(a[0], a[1]), P(c[0], c[1]), inset(c[0], c[1], d), inset(a[0], a[1], d)],
              [N(a[0], a[1]), N(c[0], c[1]), N(c[0], c[1]), N(a[0], a[1])],
              col(GASKET),
            );
          }
          continue;
        }
        shell.quad(
          corners.map(([t, y]) => P(t, y)),
          corners.map(([t, y]) => N(t, y)),
          k,
        );
      }
    // The line display above the windscreen: a glowing bar in the line's colour, no letters.
    {
      const bar = col(set.accent).multiplyScalar(1.15);
      const dot = col(0xfff6dc);
      const seg = (t0: number, t1: number, y0: number, y1: number, c: Color) => {
        const k = Math.max(1, Math.round((t1 - t0) / 0.05));
        for (let i = 0; i < k; i++) {
          const a = t0 + ((t1 - t0) * i) / k;
          const b = t0 + ((t1 - t0) * (i + 1)) / k;
          const q: [number, number][] = [
            [a, y0],
            [b, y0],
            [b, y1],
            [a, y1],
          ];
          glowT.quad(
            q.map(([t, y]) => P(t, y).addScaledVector(N(t, y), 0.004)),
            q.map(([t, y]) => N(t, y)),
            c,
          );
        }
      };
      // A round-ish badge in the line's colour and a bar of light beside it.
      seg(-0.34, -0.26, 2.69, 2.77, bar);
      seg(-0.22, 0.34, 2.715, 2.745, bar);
      seg(-0.31, -0.29, 2.72, 2.74, dot);
    }
    // Front apron under the nose with a gap for the coupler.
    {
      const ap = col(0x3a4049);
      const ys = [0.64, 0.5, 0.36, 0.26];
      const tl = [...thList.filter((t) => Math.abs(t) <= 1.25)];
      for (let j = 0; j + 1 < ys.length; j++)
        for (let i = 0; i + 1 < tl.length; i++) {
          const tm = (tl[i]! + tl[i + 1]!) / 2;
          if (Math.abs(tm) < 0.24 && ys[j + 1]! < 0.6) continue;
          const pt = (t: number, y: number) => {
            const p = P(t, 0.64);
            const pull = (0.64 - y) * 0.18;
            p.x -= pull * Math.cos(t);
            p.z *= 1 - pull * 0.25;
            p.y = y;
            return p;
          };
          const nn = (t: number) => N(t, 0.66).setY(0.15).normalize();
          shell.quad(
            [pt(tl[i]!, ys[j]!), pt(tl[i + 1]!, ys[j]!), pt(tl[i + 1]!, ys[j + 1]!), pt(tl[i]!, ys[j + 1]!)],
            [nn(tl[i]!), nn(tl[i + 1]!), nn(tl[i + 1]!), nn(tl[i]!)],
            ap,
          );
        }
    }
    const place = (g: BufferGeometry | null) => (g && dir < 0 ? mirrored(g, 'x') : g);
    b.addPainted(place(shell.geometry()));
    glass.addPainted(place(pane.geometry()));
    glow.addPainted(place(glowT.geometry()));

    // Parts on the nose, placed on its surface (and mirrored for the back of the train).
    const frame = (th: number, y: number) => {
      const p = P(th, y);
      const n = N(th, y);
      const u = P(Math.min(Math.PI / 2, th + 0.01), y)
        .sub(P(Math.max(-Math.PI / 2, th - 0.01), y))
        .normalize();
      const v = new Vector3().crossVectors(n, u);
      return new Matrix4().makeBasis(u, v, n).setPosition(p);
    };
    const put = (g: GeoBuilder, f: Matrix4) => {
      const geo = g.build();
      if (!geo) return;
      geo.applyMatrix4(f);
      b.addPainted(dir < 0 ? mirrored(geo, 'x') : geo);
    };
    // Headlight clusters on the band: housing, chrome rings; the lenses glow (see buildLamps).
    for (const s of [-1, 1]) {
      const h = new GeoBuilder();
      const housing = new Shape();
      roundRect(housing, -0.25, -0.12, 0.25, 0.12, 0.07);
      const hg = new ExtrudeGeometry(housing, { depth: 0.05, bevelEnabled: false, curveSegments: 4 });
      hg.translate(0, 0, -0.02);
      h.add(hg, DARK);
      for (const { x, r, tail } of LAMPS) {
        h.cyl(r + 0.016, r + 0.016, 0.04, 0xd5dbe1, { x: s * x, z: 0.03, rx: Math.PI / 2 }, 14);
        // The lens at the other end of the train (unlit): clear glass, or dark red for a tail lamp.
        h.cyl(r, r, 0.045, tail ? 0x5a1d18 : 0xc9d0d6, { x: s * x, z: 0.035, rx: Math.PI / 2 }, 14);
      }
      put(h, frame(s * LAMP_TH, LAMP_Y));
    }
    // A wiper on the windscreen.
    {
      const w = new GeoBuilder();
      const a = P(0.3, 1.7).addScaledVector(N(0.3, 1.7), 0.012);
      const c = P(0.02, 2.25).addScaledVector(N(0.02, 2.25), 0.012);
      w.rod(a, c, 0.025, 0x15171a);
      w.cyl(0.03, 0.03, 0.03, 0x15171a, { x: a.x, y: a.y, z: a.z });
      const geo = w.build()!;
      b.addPainted(dir < 0 ? mirrored(geo, 'x') : geo);
    }
    // Automatic coupler under the nose: draw bar, head with its cone and funnel.
    {
      const c = new GeoBuilder();
      const tip = NOSE_X0 + noseDepth(0.64);
      c.box(0.9, 0.12, 0.16, 0x30353d, { x: tip - 0.35, y: 0.48 });
      c.box(0.26, 0.26, 0.36, 0x5a616b, { x: tip + 0.16, y: 0.48 });
      c.box(0.03, 0.22, 0.32, 0x7c848e, { x: tip + 0.3, y: 0.48 });
      // The back of the recess the coupler comes out of.
      c.box(0.04, 0.34, 0.72, 0x23272e, { x: tip - 0.2, y: 0.45 });
      c.cone(0.06, 0.12, 0x9aa3ad, { x: tip + 0.36, y: 0.5, z: 0.08, rz: -Math.PI / 2 }, 8);
      c.cyl(0.06, 0.06, 0.02, 0x15171a, { x: tip + 0.315, y: 0.5, z: -0.08, rz: Math.PI / 2 }, 10);
      const geo = c.build()!;
      b.addPainted(dir < 0 ? mirrored(geo, 'x') : geo);
    }

    // The cab: floor, ceiling, desk, seat and the driver at the front (an empty seat at the back).
    {
      const c = new GeoBuilder();
      const fan = (y: number, shrink: number, color: number) => {
        const pts: Vector3[] = [];
        for (let k = 0; k <= 16; k++) {
          const p = P(-Math.PI / 2 + (k / 16) * Math.PI, y);
          p.x = NOSE_X0 + (p.x - NOSE_X0) * shrink;
          p.z *= shrink;
          pts.push(p);
        }
        const pos: number[] = [];
        const ctr = new Vector3(NOSE_X0, y, 0);
        for (let k = 0; k < 16; k++)
          pos.push(...ctr.toArray(), ...pts[k + 1]!.toArray(), ...pts[k]!.toArray());
        c.triangles(pos, color);
      };
      fan(FLOOR + 0.005, 0.95, 0x55606c);
      fan(2.62, 0.93, 0xe9ecef);
      // The cab's back wall: solid below, a big window above, so the saloon shows through the cab.
      c.box(0.05, 0.9, 2.3, 0xdfe3e7, { x: NOSE_X0 - 0.02, y: FLOOR + 0.45 });
      for (const z of [-1, 1]) c.box(0.05, 1.06, 0.2, 0xdfe3e7, { x: NOSE_X0 - 0.02, y: 2.07, z: z * 1.05 });
      c.box(0.05, 0.1, 2.3, 0xdfe3e7, { x: NOSE_X0 - 0.02, y: 2.57 });
      c.box(0.06, 0.04, 1.9, GASKET, { x: NOSE_X0 - 0.02, y: FLOOR + 0.92 });
      // Desk under the windscreen with a few lit buttons.
      c.box(0.5, 0.75, 1.7, 0x3a414b, { x: NOSE_X0 + 0.78, y: FLOOR + 0.6 });
      c.box(0.42, 0.05, 1.6, 0x4d5560, { x: NOSE_X0 + 0.8, y: 1.38, rz: -0.35 });
      for (const [z, h] of [
        [-0.4, 0x34c759],
        [-0.25, 0xffd23f],
        [0.3, 0xff3b30],
        [0.45, 0x32ade6],
      ] as const)
        c.box(0.06, 0.03, 0.06, h, { x: NOSE_X0 + 0.78, y: 1.41, z, rz: -0.35 });
      // Driver's seat.
      c.box(0.42, 0.1, 0.46, 0x2b2f36, { x: NOSE_X0 + 0.35, y: 1.08 });
      c.box(0.08, 0.6, 0.46, 0x2b2f36, { x: NOSE_X0 + 0.12, y: 1.42, rz: 0.12 });
      c.cyl(0.04, 0.04, 0.42, 0x6b7380, { x: NOSE_X0 + 0.35, y: 0.84 }, 8);
      if (front) {
        // The driver in a dark blue jacket and cap, hands on the controls.
        c.box(0.3, 0.46, 0.4, 0x2a3f6a, { x: NOSE_X0 + 0.3, y: 1.38 });
        c.box(0.36, 0.14, 0.42, 0x2a3f6a, { x: NOSE_X0 + 0.42, y: 1.16 });
        for (const z of [-0.17, 0.17])
          c.rod(
            new Vector3(NOSE_X0 + 0.32, 1.52, z * 1.3),
            new Vector3(NOSE_X0 + 0.68, 1.42, z),
            0.08,
            0x2a3f6a,
          );
        c.sphere(0.125, 0xf2c7a5, { x: NOSE_X0 + 0.32, y: 1.74 }, 12, 9);
        c.cyl(0.135, 0.14, 0.09, 0x1d2c4f, { x: NOSE_X0 + 0.31, y: 1.86 }, 14);
        c.box(0.14, 0.02, 0.22, 0x15203a, { x: NOSE_X0 + 0.44, y: 1.82 });
        c.box(0.03, 0.03, 0.24, 0xd4a537, { x: NOSE_X0 + 0.43, y: 1.87 });
      }
      const geo = c.build()!;
      interior.addPainted(dir < 0 ? mirrored(geo, 'x') : geo);
      const part = paneAcross(NOSE_X0 - 0.02, -0.95, 0.95, FLOOR + 0.94, 2.52);
      glass.addPainted(part && dir < 0 ? mirrored(part, 'x') : part);
    }
    // The cab's lights in the ceiling.
    glow.box(0.5, 0.01, 0.6, 0xfff4d8, { x: dir * (NOSE_X0 + 0.4), y: 2.61 });
  }

  /** Lit lenses: head lamps on the front of the train, tail lamps on its back. */
  private buildLamps(g: Group, plan: CarPlan): Mesh | null {
    if (!plan.noseFront && !plan.noseBack) return null;
    const front = plan.noseFront;
    const dir = front ? 1 : -1;
    const lit = new GeoBuilder();
    for (const s of [-1, 1]) {
      const p = noseAt(s * LAMP_TH, LAMP_Y, new Vector3());
      const n = noseNormal(s * LAMP_TH, LAMP_Y, new Vector3());
      const u = noseAt(s * LAMP_TH + 0.01, LAMP_Y, new Vector3())
        .sub(noseAt(s * LAMP_TH - 0.01, LAMP_Y, new Vector3()))
        .normalize();
      const v = new Vector3().crossVectors(n, u);
      const f = new Matrix4().makeBasis(u, v, n).setPosition(p);
      for (const { x, r, tail } of LAMPS) {
        if (tail === front) continue;
        const one = new GeoBuilder();
        one.cyl(r, r, 0.05, 0xffffff, { x: s * x, z: 0.04, rx: Math.PI / 2 }, 14);
        const geo = one.build()!;
        geo.applyMatrix4(f);
        lit.add(dir < 0 ? mirrored(geo, 'x') : geo, 0xffffff);
        if (front) {
          const at = new Vector3(s * x, 0, 0.3).applyMatrix4(f);
          this.addHalo(g, at.x, at.y, at.z);
        }
      }
    }
    const geo = lit.build();
    return geo ? new Mesh(geo, front ? this.headMat : this.tailMat) : null;
  }

  /** A door leaf with its window (two geometries: the leaf and its glass), outer face at z = 0. */
  private leafGeometry(color: number): { body: BufferGeometry; glass: BufferGeometry } {
    const w = LEAF_W / 2;
    const h = LEAF_H / 2;
    const s = new Shape();
    s.moveTo(-w, -h);
    s.lineTo(w, -h);
    s.lineTo(w, h);
    s.lineTo(-w, h);
    s.closePath();
    const win = { x0: -0.19, x1: 0.19, y0: -h + 0.78, y1: h - 0.17 };
    const hole = new Path();
    roundRect(hole, win.x0, win.y0, win.x1, win.y1, 0.07, true);
    s.holes.push(hole);
    const b = new GeoBuilder();
    const leaf = new ExtrudeGeometry(s, { depth: LEAF_T, bevelEnabled: false, curveSegments: 3 });
    leaf.translate(0, 0, -LEAF_T);
    b.add(leaf, color);
    const ring = new Shape();
    roundRect(ring, win.x0, win.y0, win.x1, win.y1, 0.07);
    const inner = new Path();
    roundRect(inner, win.x0 + 0.03, win.y0 + 0.03, win.x1 - 0.03, win.y1 - 0.03, 0.045, true);
    ring.holes.push(inner);
    const rg = new ShapeGeometry(ring, 3);
    rg.translate(0, 0, -0.022);
    b.add(rg, GASKET);
    // Rubber edges where the leaves meet and a kick plate at the bottom.
    for (const x of [-w + 0.014, w - 0.014])
      b.box(0.028, LEAF_H, LEAF_T + 0.008, RUBBER, { x, z: -LEAF_T / 2 + 0.002 });
    b.box(LEAF_W - 0.06, 0.18, 0.006, shade(color, 0.8), { y: -h + 0.12, z: 0.003 });
    const g = new GeoBuilder();
    g.addPainted(pane(win.x0 + 0.02, win.x1 - 0.02, win.y0 + 0.02, win.y1 - 0.02, -0.03, 1));
    const body = b.build()!;
    const glass = g.build()!;
    this.owned.push(body, glass);
    return { body, glass };
  }

  // ----- every frame -----

  /** Beyond 45 m the inside and the small parts of the bogies are not worth drawing (back under 38 m). */
  private setFar(far: boolean): void {
    if (far === this.far) return;
    this.far = far;
    for (const m of this.inside) m.visible = !far;
    const g = far ? this.farGeo : this.near;
    this.bogies.geometry = g.bogie;
    this.wheelsets.geometry = g.wheels;
    this.leaves.geometry = g.leaf;
    this.leafGlass.visible = !far;
  }

  /** The simpler look far away (tests and the preview page). */
  get isFar(): boolean {
    return this.far;
  }

  protected override animate(u: TrainUpdate): void {
    if (this.camDist > 0) this.setFar(this.far ? this.camDist > 38 : this.camDist > 45);
    this.travelled += u.speed * u.dt;
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i]!;
      const sc = u.sFront - L - i * (CAR_LENGTH + CAR_GAP);
      this.placeBogies(i, car, u.track, sc);
      const p = car.pantograph as DetailPantograph | null;
      if (p) this.updatePantograph(car, p, u.track, sc, u.dt);
    }
    this.pantoFresh = false;
    this.bogies.instanceMatrix.needsUpdate = true;
    this.wheelsets.instanceMatrix.needsUpdate = true;
  }

  /** Bogies turn under the car to follow the track; their wheels roll with the distance travelled. */
  private placeBogies(i: number, car: CarView, track: TrainTrack, sc: number): void {
    const inv = tQ.copy(car.group.quaternion).invert();
    const spin = -this.travelled / WHEEL_R;
    for (let k = 0; k < 2; k++) {
      const s = sc + (k === 0 ? BOGIE : -BOGIE);
      const centre = track.pointAt(s, tA);
      const ahead = track
        .pointAt(s + 0.6, tB)
        .sub(track.pointAt(s - 0.6, tC))
        .normalize();
      ahead.applyQuaternion(inv);
      // In the car's space: the bogie centre (on the rails) and its heading.
      const local = car.group.worldToLocal(centre.setY(centre.y + RAIL_TOP));
      const yaw = Math.atan2(-ahead.z, ahead.x);
      const pitch = Math.asin(Math.max(-1, Math.min(1, ahead.y)));
      tM.makeRotationY(yaw);
      tM2.makeRotationZ(pitch);
      tM.multiply(tM2).setPosition(local.x, local.y, local.z);
      const bogie = tM2.multiplyMatrices(car.group.matrixWorld, tM);
      this.bogies.setMatrixAt(i * 2 + k, bogie);
      for (let a = 0; a < 2; a++) {
        tM3.makeRotationZ(spin).setPosition(a === 0 ? AXLE_X : -AXLE_X, WHEEL_R, 0);
        this.wheelsets.setMatrixAt(i * 4 + k * 2 + a, tM3.premultiply(bogie));
      }
    }
  }

  private updatePantograph(
    car: CarView,
    p: DetailPantograph,
    track: TrainTrack,
    sc: number,
    dt: number,
  ): void {
    const s = sc + p.localX + p.headX;
    const wire = track.wireAt(s, tD);
    wire.y -= 0.035;
    car.group.worldToLocal(wire);
    const want = track.hasWire(s) ? wire.y - p.group.position.y : PANTO_FOLDED;
    const step = this.pantoFresh ? Infinity : dt * PANTO_RATE;
    p.setHeight(p.height + Math.max(-step, Math.min(step, want - p.height)));
  }

  override pantographS(sFront: number): number[] {
    const out: number[] = [];
    this.cars.forEach((car, ci) => {
      const p = car.pantograph as DetailPantograph | null;
      if (p) out.push(sFront - L - ci * (CAR_LENGTH + CAR_GAP) + p.localX + p.headX);
    });
    return out;
  }

  get pantographsUp(): boolean {
    return this.cars.every((c) => !c.pantograph || c.pantograph.height > PANTO_FOLDED + 0.5);
  }

  /** Plug doors: out a little, then slide along the side; every leaf of the train in two instanced meshes. */
  protected override setDoors(open: number, side: number): void {
    const o = Math.max(0, Math.min(1, open));
    const out = Math.min(1, o / 0.18) * PLUG;
    const slide = Math.max(0, (o - 0.18) / 0.82) * LEAF_W * 0.92;
    let k = 0;
    for (const car of this.cars)
      for (const dx of DOOR_X)
        for (const z of [-1, 1])
          for (const sgn of [-1, 1]) {
            const opens = z === side;
            tM.makeRotationY(z > 0 ? 0 : Math.PI).setPosition(
              dx + sgn * (LEAF_W / 2 + (opens ? slide : 0)),
              FLOOR + LEAF_H / 2,
              z * (HALF + (opens ? out : 0)),
            );
            const m = tM2.multiplyMatrices(car.group.matrixWorld, tM);
            this.leaves.setMatrixAt(k, m);
            this.leafGlass.setMatrixAt(k, m);
            k++;
          }
    this.leaves.instanceMatrix.needsUpdate = true;
    this.leafGlass.instanceMatrix.needsUpdate = true;
  }

  override update(u: TrainUpdate): void {
    super.update(u);
    const k = this.windowMat.emissiveIntensity;
    this.glassMat.emissiveIntensity = k * 0.5;
    this.interiorMat.emissiveIntensity = k * 0.45;
  }

  /** Stickers between the doors of every car, on the lower panel under the windows. */
  override putStickers(ids: readonly StickerId[]): void {
    ids.forEach((id, i) => {
      const car = this.cars[i];
      const mat = decalMaterial(id);
      if (!car || !mat) return;
      for (const z of [-1, 1]) {
        const m = new Mesh(DECAL_GEO, mat);
        m.position.set(this.stickerX, this.stickerY, z * (HALF + 0.012));
        m.rotation.y = z > 0 ? 0 : Math.PI;
        m.scale.setScalar(0.92);
        car.group.add(m);
      }
    });
  }
}

// ---------- shared pieces ----------

/** A profile (z, y) swept straight along x from x0 to x1, on both sides, with smooth normals across it. */
function loft(profile: readonly [number, number][], x0: number, x1: number, c: Color): BufferGeometry | null {
  if (x1 - x0 < 0.005) return null;
  const t = new Tris();
  const n = profile.length;
  // The profile runs up and round the side, so (dy, -dz) points out of it.
  const normal = (k: number, z: number) => {
    const a = profile[Math.max(0, k - 1)]!;
    const b = profile[Math.min(n - 1, k + 1)]!;
    return new Vector3(0, -(b[0] - a[0]), (b[1] - a[1]) * z).normalize();
  };
  for (const z of [-1, 1])
    for (let k = 0; k + 1 < n; k++) {
      const [za, ya] = profile[k]!;
      const [zb, yb] = profile[k + 1]!;
      const na = normal(k, z);
      const nb = normal(k + 1, z);
      t.quad(
        [
          new Vector3(x0, ya, za * z),
          new Vector3(x1, ya, za * z),
          new Vector3(x1, yb, zb * z),
          new Vector3(x0, yb, zb * z),
        ],
        [na, na, nb, nb],
        c,
      );
    }
  return t.geometry();
}

/** The flat end wall of a car (between cars): the whole cross-section. */
function endWall(x: number, c: Color): BufferGeometry | null {
  const t = new Tris();
  const n = new Vector3(Math.sign(x), 0, 0);
  const ctr = new Vector3(x, 1.9, 0);
  const pts = [new Vector3(x, 0.64, 0), ...SECTION.map(([z, y]) => new Vector3(x, y, z))];
  for (const z of [-1, 1])
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k]!.clone();
      const b = pts[k + 1]!.clone();
      a.z *= z;
      b.z *= z;
      t.tri(ctr, a, b, n, n, n, c);
    }
  return t.geometry();
}

/** Half the rubber bellows between two cars, at the end `end` (-1 back, 1 front). */
function bellows(b: GeoBuilder, end: number): void {
  const x0 = end * L;
  for (let k = 0; k < 5; k++) {
    const x = x0 + end * (0.025 + k * 0.042);
    const c = k % 2 ? 0x3a3f47 : 0x23272e;
    const w = 1.42 + (k % 2) * 0.04;
    const h = 2.16 + (k % 2) * 0.04;
    const yc = FLOOR + 0.1 + h / 2;
    b.box(0.036, 0.09, w, c, { x, y: yc + h / 2 - 0.045 });
    b.box(0.036, 0.09, w, c, { x, y: yc - h / 2 + 0.045 });
    for (const z of [-1, 1]) b.box(0.036, h, 0.09, c, { x, y: yc, z: z * (w / 2 - 0.045) });
  }
}

/** Air conditioning on the roof: a rounded housing with a grille and two fans. */
function airCon(b: GeoBuilder, xc: number, len: number, color: number): void {
  const s = new Shape();
  roundRect(s, -0.7, 0, 0.7, 0.27, 0.09);
  const g = new ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 3 });
  g.translate(0, 0, -len / 2);
  // Shape (z across, y up) extruded along x.
  g.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2));
  g.translate(xc, 3.09, 0);
  b.add(g, color);
  const top = 3.36;
  b.box(len - 0.2, 0.012, 1.1, 0x5d646d, { x: xc, y: top + 0.002 });
  for (let k = 0; k < 6; k++)
    b.box(0.05, 0.012, 1.05, shade(color, 0.92), {
      x: xc - len / 2 + 0.2 + (k * (len - 0.4)) / 5,
      y: top + 0.008,
    });
  for (const fx of [-len * 0.25, len * 0.25]) {
    b.cyl(0.25, 0.25, 0.03, 0x1f2329, { x: xc + fx, y: top + 0.012 }, 14);
    b.cyl(0.27, 0.27, 0.02, shade(color, 0.85), { x: xc + fx, y: top + 0.004 }, 14);
    for (let k = 0; k < 3; k++)
      b.box(0.48, 0.012, 0.035, 0x9aa3ad, { x: xc + fx, y: top + 0.03, ry: (k * Math.PI) / 3 });
    b.cyl(0.05, 0.05, 0.03, 0x9aa3ad, { x: xc + fx, y: top + 0.03 }, 10);
  }
  for (const z of [-1, 1])
    for (let k = 0; k < 7; k++)
      b.box(0.05, 0.12, 0.01, 0x3a3f47, {
        x: xc - len / 2 + 0.2 + (k * (len - 0.4)) / 6,
        y: 3.22,
        z: z * 0.705,
      });
}

/** A pane of glass (a gradient: the sky's reflection at the top), facing out on side `z`. */
function pane(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z: number,
  side: number,
): BufferGeometry | null {
  const t = new Tris();
  const n = new Vector3(0, 0, side);
  const low = col(0x1e3346);
  const high = col(0x7fa7c4);
  t.quad(
    [new Vector3(x0, y0, z), new Vector3(x1, y0, z), new Vector3(x1, y1, z), new Vector3(x0, y1, z)],
    [n, n, n, n],
    [low, low, high, high],
  );
  return t.geometry();
}

/** A door leaf for far away: the leaf and its dark window, no glass. */
function farLeaf(color: number): BufferGeometry {
  const b = new GeoBuilder();
  b.box(LEAF_W, LEAF_H, LEAF_T, color, { z: -LEAF_T / 2 });
  b.box(0.38, 1.0, 0.004, 0x1e3346, { y: 0.305, z: 0.002 });
  return b.build()!;
}

/** A pane of glass across the car (facing along it) at `x`. */
function paneAcross(x: number, z0: number, z1: number, y0: number, y1: number): BufferGeometry | null {
  const t = new Tris();
  const n = new Vector3(-1, 0, 0);
  const c = col(0x8fb0c6);
  t.quad(
    [new Vector3(x, y0, z0), new Vector3(x, y0, z1), new Vector3(x, y1, z1), new Vector3(x, y1, z0)],
    [n, n, n, n],
    c,
  );
  return t.geometry();
}

/** A bogie: side frames outside the wheels with axle boxes, coil springs, dampers and a bolster. */
function bogieGeometry(skirt: number, simple = false): BufferGeometry {
  const b = new GeoBuilder();
  const frame = shade(skirt, 0.9);
  if (simple) {
    for (const z of [-1, 1]) {
      b.box(2.0, 0.24, 0.12, frame, { y: 0.5, z: z * 0.9 });
      for (const x of [-AXLE_X, AXLE_X]) b.box(0.26, 0.2, 0.16, 0x30353d, { x, y: WHEEL_R, z: z * 0.9 });
    }
    b.box(0.3, 0.14, 1.75, frame, { y: 0.5 });
    return b.build()!;
  }
  for (const z of [-1, 1]) {
    const zf = z * 0.9;
    // Side frame: a beam over the springs, dipping in the middle.
    b.box(2.0, 0.12, 0.12, frame, { y: 0.56, z: zf });
    b.box(0.7, 0.16, 0.12, frame, { y: 0.44, z: zf });
    for (const x of [-AXLE_X, AXLE_X]) {
      // Axle box with its cover, and the coil spring above it.
      b.box(0.26, 0.2, 0.14, 0x30353d, { x, y: WHEEL_R, z: zf });
      b.cyl(0.075, 0.075, 0.05, 0xb8c0c8, { x, y: WHEEL_R, z: z * 0.985, rx: Math.PI / 2 }, 12);
      for (let k = 0; k < 3; k++)
        b.torus(0.06, 0.017, 0x8b939c, { x, y: 0.425 + k * 0.04, z: zf, rx: Math.PI / 2 }, Math.PI * 2, 3, 8);
      // Brake unit beside the wheel.
      b.box(0.14, 0.16, 0.1, 0x262a30, { x: x * 0.55, y: 0.3, z: z * 0.78 });
    }
    // Yellow damper between the frame and the body, and the air spring.
    b.rod(new Vector3(-0.2, 0.4, z * 1.0), new Vector3(0.16, 0.55, z * 1.0), 0.05, 0xf2b52a);
    b.cyl(0.15, 0.17, 0.09, 0x1c1e22, { y: 0.585, z: z * 0.78 }, 14);
  }
  b.box(0.3, 0.14, 1.75, frame, { y: 0.5 });
  b.box(1.2, 0.06, 0.08, frame, { y: 0.48, z: 0 });
  return b.build()!;
}

/** A wheelset: the axle and two disc wheels with flanges and hubs, turning about z. */
function wheelsetGeometry(simple = false): BufferGeometry {
  const b = new GeoBuilder();
  if (simple) {
    for (const z of [-1, 1]) b.cyl(WHEEL_R, WHEEL_R, 0.12, 0x5a616b, { z: z * GAUGE_Z, rx: Math.PI / 2 }, 10);
    return b.build()!;
  }
  b.cyl(0.06, 0.06, 1.7, 0x5a616b, { rx: Math.PI / 2 }, 10);
  for (const z of [-1, 1]) {
    const zw = z * GAUGE_Z;
    // Tread (open: the disc fills it), flange, the dark disc and the hub.
    b.addAt(new CylinderGeometry(WHEEL_R, WHEEL_R, 0.1, 16, 1, true), 0x8b9199, { z: zw, rx: Math.PI / 2 });
    b.cyl(WHEEL_R + 0.03, WHEEL_R + 0.03, 0.025, 0x6b7179, { z: zw - z * 0.06, rx: Math.PI / 2 }, 16);
    b.cyl(WHEEL_R - 0.003, WHEEL_R - 0.003, 0.098, 0x8b9199, { z: zw, rx: Math.PI / 2 }, 16);
    b.cyl(WHEEL_R * 0.78, WHEEL_R * 0.78, 0.106, 0x3b4048, { z: zw, rx: Math.PI / 2 }, 14);
    b.cyl(0.08, 0.08, 0.14, 0xaab2bb, { z: zw, rx: Math.PI / 2 }, 8);
    // Bolts round the hub show the wheel turning.
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      b.box(0.04, 0.04, 0.13, 0xc6cdd4, { x: Math.cos(a) * 0.15, y: Math.sin(a) * 0.15, z: zw, rz: a });
    }
  }
  return b.build()!;
}

/** The detailed design is used for the green metro when the preview flag is on (`?vlak=novy`). */
export const NEW_TRAIN = { on: false };
export const usesNewModel = (set: MetroSet): boolean => NEW_TRAIN.on && set.id === 'green';
