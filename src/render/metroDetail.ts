/*
 * The detailed electric trains (a design proposal, shown only with
 * `?vlak=novy`): the same trains the game knows, with the same doors,
 * pantographs, lights, paint and stickers, modelled like fine model trains.
 * Every one keeps its own face: the round metro, the wedge, the long bullet
 * nose, the flat front, the old tram with its clerestory roof and one big
 * lamp, the snowplough with its blade and beacon, the night train with its
 * stars and the rainbow train. Recessed windows with glass and gaskets, plug
 * doors with windows, seats and poles behind the glass, bogies with springs
 * and turning wheels that follow the curves, couplers, bellows, roof
 * equipment and a single-arm pantograph on insulators. Our own designs,
 * inspired by city metros and trams; no real vehicle, livery or logo.
 *
 * Kept cheap: one mesh for a car's body, one for its inside (hidden far away),
 * one for its glass; the pantograph's moving parts are one mesh; doors, bogies
 * and wheelsets of the whole train are instanced; a plain prism casts each
 * car's shadow.
 */
import type { BufferGeometry } from 'three';
import {
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Path,
  Quaternion,
  Shape,
  ShapeGeometry,
  Sphere,
  Vector3,
} from 'three';
import type { StickerId } from '../core/album';
import { DECAL_GEO, decalMaterial } from './decals';
import {
  col,
  indexed,
  LodInstances,
  mirrored,
  MovingParts,
  pane,
  paneAcross,
  roundRect,
  shadowProxy,
  simpleLook,
  smooth,
  Tris,
  turned,
} from './detailKit';
import { GeoBuilder } from './kit';
import { NEW_TRAIN } from './trainLook';
import { shade } from './materials';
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
import { stickerSlots, type MetroSet, type NoseShape } from './trainSets';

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
/** Wheels. */
const WHEEL_R = 0.3;
const AXLE_X = 0.65;
const GAUGE_Z = 0.72;
/** Pantograph base above the rail, and its arms. */
const PANTO_Y = 3.13;
const PANTO_FOLDED = 0.52;
const PANTO_RATE = 2.2;
/** The inside of a car is drawn only this close to the camera (metres; back in under the second). */
const INSIDE_OUT = 34;
const INSIDE_IN = 30;
/** A car's bogie springs, door windows and so on only this close to the camera. */
const FAR_OUT = 32;
const FAR_IN = 28;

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
/** The shadow's cross-section: a few points are plenty. */
const SHADOW_SECTION: readonly [number, number][] = [
  [0, 0.62],
  [1.1, 0.62],
  [1.25, 0.84],
  [1.25, 2.7],
  [1.1, 3.0],
  [0.6, 3.13],
  [0, 3.15],
];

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

// ---------- the faces ----------

interface Box {
  th: number;
  y0: number;
  y1: number;
}

/** A train's face: the shape of its nose and where its windscreen, mask, display and lamps are. */
interface NoseSpec {
  /** How far the nose reaches ahead of NOSE_X0 at a height (a chin, then the windscreen). */
  depth: readonly [number, number][];
  /** Squareness seen from above (2 = round, higher = square with rounded corners). */
  exp: readonly [number, number][];
  windscreen: Box;
  mask: Box;
  sideWindow: { th0: number; th1: number; y0: number; y1: number };
  display: Box | null;
  /** Thin bars across the windscreen (the old tram's three panes), at these angles. */
  mullions?: readonly number[];
}

const NOSES: Record<NoseShape | 'tram', NoseSpec> = {
  // The friendly metro face: a flat-ish front with rounded corners, raked windscreen in a dark mask.
  round: {
    depth: [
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
    ],
    exp: [
      [0.64, 4.4],
      [1.6, 4.2],
      [2.6, 3.6],
      [3.155, 2.5],
    ],
    windscreen: { th: 0.8, y0: 1.62, y1: 2.6 },
    mask: { th: 0.9, y0: 1.52, y1: 2.88 },
    sideWindow: { th0: 1.02, th1: 1.42, y0: 1.62, y1: 2.4 },
    display: { th: 0.4, y0: 2.66, y1: 2.8 },
  },
  // The wedge: a strong chin and a steeply raked windscreen, pointed a little seen from above.
  wedge: {
    depth: [
      [0.64, 1.36],
      [0.84, 1.5],
      [1.1, 1.56],
      [1.4, 1.5],
      [1.62, 1.36],
      [2.1, 0.98],
      [2.6, 0.6],
      [2.88, 0.44],
      [3.06, 0.3],
      [3.155, 0.16],
    ],
    exp: [
      [0.64, 3.0],
      [1.6, 2.8],
      [2.6, 2.7],
      [3.155, 2.2],
    ],
    windscreen: { th: 0.82, y0: 1.62, y1: 2.62 },
    mask: { th: 0.94, y0: 1.52, y1: 2.88 },
    sideWindow: { th0: 1.06, th1: 1.44, y0: 1.62, y1: 2.4 },
    display: { th: 0.36, y0: 2.68, y1: 2.8 },
  },
  // The bullet: a long rounded nose sweeping up to the roof.
  bullet: {
    depth: [
      [0.64, 1.52],
      [0.84, 1.76],
      [1.1, 1.86],
      [1.35, 1.8],
      [1.62, 1.62],
      [2.0, 1.3],
      [2.4, 0.95],
      [2.75, 0.6],
      [3.0, 0.34],
      [3.155, 0.14],
    ],
    exp: [
      [0.64, 2.6],
      [1.6, 2.4],
      [2.6, 2.3],
      [3.155, 2.0],
    ],
    windscreen: { th: 0.74, y0: 1.72, y1: 2.62 },
    mask: { th: 0.86, y0: 1.62, y1: 2.8 },
    sideWindow: { th0: 1.0, th1: 1.4, y0: 1.72, y1: 2.4 },
    display: null,
  },
  // The flat front: nearly upright, square with small rounded corners, a big windscreen.
  flat: {
    depth: [
      [0.64, 0.86],
      [0.84, 0.92],
      [1.6, 0.92],
      [2.5, 0.86],
      [2.8, 0.76],
      [3.0, 0.6],
      [3.155, 0.34],
    ],
    exp: [
      [0.64, 6],
      [2.5, 5.5],
      [3.155, 3],
    ],
    windscreen: { th: 0.86, y0: 1.62, y1: 2.62 },
    mask: { th: 0.96, y0: 1.5, y1: 2.86 },
    sideWindow: { th0: 1.1, th1: 1.44, y0: 1.62, y1: 2.4 },
    display: { th: 0.42, y0: 2.68, y1: 2.8 },
  },
  // The old tram: an upright rounded front with a windscreen of three panes and no dark mask.
  tram: {
    depth: [
      [0.64, 0.84],
      [1.4, 0.9],
      [2.4, 0.86],
      [2.8, 0.72],
      [3.0, 0.54],
      [3.155, 0.3],
    ],
    exp: [
      [0.64, 2.9],
      [2.4, 2.8],
      [3.155, 2.4],
    ],
    windscreen: { th: 0.95, y0: 1.66, y1: 2.5 },
    mask: { th: 0, y0: 0, y1: 0 },
    sideWindow: { th0: 1.14, th1: 1.44, y0: 1.66, y1: 2.4 },
    display: { th: 0.3, y0: 2.6, y1: 2.74 },
    mullions: [-0.32, 0.32],
  },
};

const spow = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;

/** A nose surface: points `at(th, y)` with `th` round the front (-pi/2 left side .. pi/2 right side). */
class Nose {
  readonly depth: (y: number) => number;
  readonly exp: (y: number) => number;

  constructor(readonly spec: NoseSpec) {
    this.depth = smooth(spec.depth);
    this.exp = smooth(spec.exp);
  }

  at(th: number, y: number, out = new Vector3()): Vector3 {
    const w = halfWidthAt(y);
    const d = this.depth(y);
    const p = 2 / this.exp(y);
    return out.set(NOSE_X0 + d * spow(Math.cos(th), p), y, w * spow(Math.sin(th), p));
  }

  normal(th: number, y: number, out = new Vector3()): Vector3 {
    const e = 0.004;
    const t0 = Math.max(-Math.PI / 2, th - e);
    const t1 = Math.min(Math.PI / 2, th + e);
    const y0 = Math.max(0.64, y - e);
    const y1 = Math.min(3.155, y + e);
    const pu = this.at(t1, y, tC).sub(this.at(t0, y, tD));
    const pv = this.at(th, y1, tA).sub(this.at(th, y0, tB));
    out.crossVectors(pv, pu);
    if (out.lengthSq() < 1e-10) return out.set(0, 1, 0);
    return out.normalize();
  }

  /** A frame on the surface: x along it round the front, y up it, z out of it. */
  frame(th: number, y: number): Matrix4 {
    const p = this.at(th, y);
    const n = this.normal(th, y);
    const u = this.at(Math.min(Math.PI / 2, th + 0.01), y)
      .sub(this.at(Math.max(-Math.PI / 2, th - 0.01), y))
      .normalize();
    const v = new Vector3().crossVectors(n, u);
    return new Matrix4().makeBasis(u, v, n).setPosition(p);
  }
}

/** A lamp on the nose: where (angle round the front, height), how big, and whether it is a tail lamp. */
interface Lamp {
  th: number;
  y: number;
  r: number;
  tail: boolean;
}

/** Everything that makes one electric train look like itself. */
interface Look {
  nose: Nose;
  /** Band under the windows and round the front. */
  band: readonly [number, number];
  /** The front's band in more colours (the rainbow), bottom to top; otherwise the accent. */
  bandColors?: readonly number[];
  /** The mask round the windscreen (none on the tram: the body colour). */
  mask: number | null;
  lamps: readonly Lamp[];
  /** Lamp housings: two clusters at these angles, or none (the tram's lamps stand alone). */
  clusters: readonly number[];
  roof: 'ac' | 'clerestory';
  seat: number;
  seatBack: number;
  pole: number;
}

/** The lamps of a cluster at angle `th`: a small marker, the big head lamp and the tail lamp outside. */
function clusterLamps(nose: Nose, th: number, y: number): Lamp[] {
  // Metres along the surface per radian round the front, where the cluster sits.
  const perRad = nose.at(th + 0.01, y).distanceTo(nose.at(th - 0.01, y)) / 0.02;
  const out: Lamp[] = [];
  for (const s of [-1, 1])
    for (const [dx, r, tail] of [
      [-0.19, 0.045, false],
      [-0.06, 0.08, false],
      [0.15, 0.076, true],
    ] as const)
      out.push({ th: s * (th + dx / perRad), y, r, tail });
  return out;
}

function lookOf(set: MetroSet): Look {
  const seat = shade(set.stripe, 0.78);
  const seatBack = shade(set.stripe, 0.9);
  const shape: NoseShape | 'tram' =
    set.style === 'tram' ? 'tram' : set.style === 'plough' ? 'flat' : set.nose;
  const nose = new Nose(NOSES[shape]);
  const th = { flat: 0.52, bullet: 0.5, wedge: 0.45, round: 0.42, tram: 0.42 }[shape];
  const y = shape === 'bullet' ? 1.14 : 1.12;
  const base: Look = {
    nose,
    band: [0.98, 1.26],
    mask: DARK,
    lamps: clusterLamps(nose, th, y),
    clusters: [-th, th],
    roof: 'ac',
    seat,
    seatBack,
    pole: 0xf2c230,
  };
  switch (set.style) {
    case 'tram':
      return {
        ...base,
        band: [0.84, 1.4],
        mask: null,
        lamps: [
          { th: 0, y: 1.14, r: 0.13, tail: false },
          { th: -0.62, y: 1.02, r: 0.06, tail: true },
          { th: 0.62, y: 1.02, r: 0.06, tail: true },
        ],
        clusters: [],
        roof: 'clerestory',
        seat: 0x8a5a36,
        seatBack: 0x9c6a42,
        pole: 0xc9a14a,
      };
    case 'rainbow':
      return { ...base, bandColors: [0xf39c12, 0xf6c218, 0x2ea84f, 0x2e86de] };
    default:
      return base;
  }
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

/**
 * Single-arm pantograph: lower arm from a pivot at the back, knee forward,
 * upper arm back to the head. The moving parts are one mesh (see MovingParts).
 */
class DetailPantograph implements PantographLike {
  readonly group = new Group();
  private readonly parts: MovingParts;
  private static readonly P = new Vector3(-0.75, 0.38, 0);
  private static readonly L1 = 1.85;
  private static readonly L2 = 1.3;
  /** Lower arm angle when raised to the open line's wire (rad). */
  private static readonly RAISED_A = (13 * Math.PI) / 180;
  private static readonly RAISED_H = 1.95;
  height = 1.9;
  private shownAt = -1;
  /** Where the head is along the pantograph now (its contact with the wire). */
  headX = 0.2;

  constructor(
    readonly localX: number,
    mat: MeshPhongMaterial,
    owned: { dispose(): void }[],
  ) {
    this.group.position.set(localX, PANTO_Y, 0);
    const { L1, L2 } = DetailPantograph;

    // Lower arm along +x from the pivot: a tapered tube with a yoke to the bearings and the knee joint.
    const lo = new GeoBuilder();
    lo.cyl(0.042, 0.06, L1 - 0.25, SILVER, { x: 0.2 + (L1 - 0.25) / 2, rz: Math.PI / 2 }, 8);
    for (const z of [-1, 1]) lo.rod(new Vector3(0.45, 0, 0), new Vector3(0.02, 0, z * 0.32), 0.05, SILVER);
    lo.box(0.16, 0.1, 0.18, GREY, { x: 0.38 });
    lo.cyl(0.055, 0.055, 0.2, GREY, { x: L1, rx: Math.PI / 2 }, 8);

    // Upper arm along +x from the knee: an A-frame narrow at the knee, wide at the head.
    const up = new GeoBuilder();
    for (const z of [-1, 1]) {
      up.rod(new Vector3(0.05, 0, z * 0.05), new Vector3(L2, 0, z * 0.36), 0.04, SILVER);
      up.box(0.06, 0.06, 0.08, GREY, { x: L2, z: z * 0.36 });
    }
    for (const t of [0.42, 0.78])
      up.rod(
        new Vector3(L2 * t, 0, -0.05 - 0.31 * t),
        new Vector3(L2 * t, 0, 0.05 + 0.31 * t),
        0.025,
        SILVER,
      );
    up.rod(new Vector3(0, 0, 0), new Vector3(-0.22, -0.05, 0), 0.06, GREY);

    // The guide rod that keeps the head level: a unit rod, stretched each time it moves.
    const gd = new GeoBuilder();
    gd.box(0.03, 1, 0.03, STEEL, { y: 0.5 });

    // Head: frame, two carbon strips on their carriers, springs and the horns bent down at the ends.
    const hd = new GeoBuilder();
    hd.box(0.05, 0.05, 0.82, GREY);
    for (const z of [-1, 1]) {
      hd.box(0.44, 0.035, 0.05, GREY, { y: 0.06, z: z * 0.42 });
      for (const x of [-0.16, 0.16]) hd.box(0.05, 0.07, 0.044, 0x5a616b, { x, y: 0.1, z: z * 0.42 });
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
    this.parts = new MovingParts(
      [lo.build()!, up.build()!, gd.build()!, hd.build()!],
      new Sphere(new Vector3(0.2, 1.2, 0), 2.6),
    );
    owned.push(this.parts.geometry);
    this.group.add(Object.assign(new Mesh(this.parts.geometry, mat), { userData: { part: 'panto' } }));
    this.setHeight(this.height);
  }

  /** The base on its insulators, built into the car's own mesh (it never moves). */
  static base(b: GeoBuilder, insulator: number): void {
    for (const x of [-0.62, 0.62])
      for (const z of [-0.42, 0.42]) {
        b.cyl(0.04, 0.05, 0.22, insulator, { x, y: 0.11, z }, 6);
        for (const y of [0.07, 0.15]) b.cyl(0.09, 0.09, 0.022, insulator, { x, y, z }, 7);
      }
    for (const z of [-0.42, 0.42]) b.box(1.9, 0.07, 0.07, GREY, { y: 0.27, z });
    for (const x of [-0.62, 0.62, -0.75]) b.box(0.07, 0.07, 0.84, GREY, { x, y: 0.27 });
    for (const z of [-0.36, 0.36]) b.box(0.13, 0.13, 0.09, 0x2b3038, { x: -0.75, y: 0.34, z });
    b.cyl(0.035, 0.035, 0.8, STEEL, { x: -0.75, y: 0.38, rx: Math.PI / 2 }, 6);
    // Lifting device: an air bellows and its rod.
    b.cyl(0.075, 0.075, 0.42, 0x2b3038, { x: -0.3, y: 0.34, rz: Math.PI / 2 }, 8);
    b.box(0.3, 0.03, 0.03, STEEL, { x: -0.6, y: 0.35 });
    // The cable from the pantograph down to the roof.
    const c = [new Vector3(0.95, 0.27, 0.42), new Vector3(1.12, 0.2, 0.5), new Vector3(1.3, 0.03, 0.55)];
    for (let k = 0; k < 2; k++) b.rod(c[k]!, c[k + 1]!, 0.045, 0x1c1e22);
  }

  /** Put the top of the carbon strips at `h` above the pantograph base. */
  setHeight(h: number): void {
    this.height = h;
    if (Math.abs(h - this.shownAt) < 0.0005) return;
    this.shownAt = h;
    const { P, L1, L2, RAISED_A, RAISED_H } = DetailPantograph;
    // The lower arm rises with the head; the upper arm reaches back from the knee to it.
    const k = (h - (P.y + 0.16)) / (RAISED_H - (P.y + 0.16));
    const a = Math.max(0, k) * RAISED_A;
    const K = tA.set(P.x + Math.cos(a) * L1, P.y + Math.sin(a) * L1, 0);
    const hy = h - 0.16;
    const dy = Math.min(L2 * 0.999, Math.max(-L2 * 0.999, hy - K.y));
    const hx = K.x - Math.sqrt(L2 * L2 - dy * dy);
    this.headX = hx;
    this.parts.set(0, tM.makeRotationZ(a).setPosition(P.x, P.y, 0));
    const b = Math.atan2(hy - K.y, hx - K.x);
    this.parts.set(1, tM.makeRotationZ(b).setPosition(K.x, K.y, 0));
    // Guide rod: from below the pivot to the stub behind the knee.
    const g0 = tB.set(P.x - 0.1, P.y - 0.08, 0);
    const g1 = tC.set(
      K.x - Math.cos(b) * 0.22 + Math.sin(b) * 0.05,
      K.y - Math.sin(b) * 0.22 - Math.cos(b) * 0.05,
      0,
    );
    tD.subVectors(g1, g0);
    const len = tD.length();
    tQ.setFromUnitVectors(UP, tD.normalize());
    this.parts.set(2, tM.compose(g0, tQ, tA.set(1, len, 1)));
    this.parts.set(3, tM.makeTranslation(hx, hy, 0));
    this.parts.commit();
  }
}

// ---------- the train ----------

interface CarParts {
  inside: Mesh | null;
  insideShown: boolean;
  /** Close enough for the small parts (springs, door windows). */
  near: boolean;
}

/** A detailed electric train: the metros and the special electric trains. */
export class DetailedMetro extends TrainBase {
  readonly electric = true;
  private readonly look: Look;
  /** Paint and parts (vertex colours): smooth, with a little sheen. */
  private readonly bodyMat: MeshPhongMaterial;
  private readonly interiorMat: MeshLambertMaterial;
  private readonly glassMat: MeshPhongMaterial;
  /** The snowplough's amber beacon on the roof, which blinks while it rides. */
  private readonly beacon: MeshBasicMaterial | null = null;
  /** The night train: warm windows lit day and night, and big golden stars that shine after dark. */
  private readonly warm = (this.set as MetroSet).style === 'night';
  private readonly starMat: MeshPhongMaterial | null = null;
  /**
   * Door leaves, bogies and wheelsets of the whole train: instanced, placed in
   * world space each frame, in their near or far look by each car's distance.
   */
  private readonly leaves: LodInstances;
  private readonly leafGlass: InstancedMesh;
  private readonly bogies: LodInstances;
  private readonly wheelsets: LodInstances;
  private travelled = 0;
  private pantoFresh = true;
  private readonly cam = new Vector3(Infinity, 0, 0);
  private readonly carParts: CarParts[] = [];

  constructor(set: MetroSet, look: TrainLook = {}) {
    super(set, look);
    this.look = lookOf(set);
    this.bodyMat = new MeshPhongMaterial({ vertexColors: true, specular: 0x2a2a2a, shininess: 28 });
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
    if (set.style === 'night') {
      this.windowGlow = 0.45;
      this.glassMat.opacity = 0.72;
      this.starMat = new MeshPhongMaterial({
        color: 0xf6c84a,
        specular: 0xfff2c0,
        shininess: 70,
        emissive: 0xffc23a,
        emissiveIntensity: 0.3,
      });
      this.owned.push(this.starMat);
    }
    if (set.style === 'plough') {
      this.beacon = new MeshBasicMaterial({ color: 0xffa51f });
      this.owned.push(this.beacon);
    }
    this.doorSpec = { leafW: LEAF_W, leafH: LEAF_H, bottom: 0.62, halfWidth: HALF };
    this.stickerX = 0;
    this.stickerY = 1.23;

    const watch = (_r: unknown, _s: unknown, cam: { isPerspectiveCamera?: boolean; position: Vector3 }) => {
      // The game's camera (not the sun's shadow camera): how far each car is, for the simpler look.
      if (cam.isPerspectiveCamera) this.cam.copy(cam.position);
    };
    for (let i = 0; i < set.cars; i++) {
      const first = i === 0;
      const last = i === set.cars - 1;
      const g = new Group();
      const plan = carPlan(first, last);
      const color = set.carBodies?.[i] ?? set.body;
      const body = new GeoBuilder();
      const interior = new GeoBuilder();
      const glass = new GeoBuilder();
      this.buildShell(body, glass, plan, color);
      this.buildUnder(body, plan);
      this.buildRoof(body, g, plan, first, last, set.cars);
      this.buildInterior(interior, plan);
      if (plan.noseFront) this.buildNose(body, glass, interior, color, 1, true);
      if (plan.noseBack) this.buildNose(body, glass, interior, color, -1, false);
      const shell = new Mesh(indexed(body.build()!), this.bodyMat);
      shell.userData.part = 'body';
      shell.onBeforeRender = watch as unknown as Mesh['onBeforeRender'];
      g.add(shell);
      // The shadow comes from a plain prism, not from the detailed body.
      const tip = (front: boolean) => (front ? this.look.nose.depth(1.1) * 0.6 : 0);
      g.add(shadowProxy(SHADOW_SECTION, plan.xa - tip(plan.noseBack), plan.xb + tip(plan.noseFront)));
      const gl0 = glass.build();
      const gl = gl0 && indexed(gl0);
      if (gl) g.add(Object.assign(new Mesh(gl, this.glassMat), { userData: { part: 'glass' } }));
      const inner0 = interior.build();
      const inner = inner0 && indexed(inner0);
      const inside = inner ? new Mesh(inner, this.interiorMat) : null;
      if (inside) g.add(Object.assign(inside, { userData: { part: 'inside' } }));
      this.carParts.push({ inside, insideShown: true, near: true });
      const lit = this.buildLamps(g, plan);
      if (lit) g.add(lit);
      // The night train's golden stars: a big one under every window, on both sides (like the
      // diamonds on today's night train), in their own material so they shine after dark.
      if (this.starMat) {
        const st = new GeoBuilder();
        for (const [w0, w1] of plan.windows)
          for (const z of [-1, 1]) {
            const geo = starGeometry(0.15, 0.055);
            geo.applyMatrix4(
              new Matrix4()
                .makeRotationY(z > 0 ? 0 : Math.PI)
                .setPosition((w0 + w1) / 2, (this.look.band[1] + SILL) / 2, z * (HALF + 0.006)),
            );
            st.add(geo, 0xffffff);
          }
        const sg = st.build();
        if (sg) g.add(Object.assign(new Mesh(indexed(sg), this.starMat), { userData: { part: 'stars' } }));
      }

      const pantograph =
        first || (last && set.cars > 2)
          ? new DetailPantograph(first ? -1.35 : 1.35, this.bodyMat, this.owned)
          : null;
      if (pantograph) g.add(pantograph.group);
      this.group.add(g);
      this.cars.push({ group: g, doors: null, doorX: DOOR_X, pantograph });
    }

    // Door leaves (with their windows), bogies and wheelsets: a few draw calls for the whole train.
    const leaf = this.leafGeometry(set.doors);
    const lod = (near: BufferGeometry, far: BufferGeometry, n: number) => {
      const l = new LodInstances(near, far, this.bodyMat, n);
      l.near.userData.part = l.far.userData.part = 'gear';
      this.owned.push(near, far);
      this.group.add(l.near, l.far);
      return l;
    };
    this.leaves = lod(leaf.body, farLeaf(set.doors), set.cars * 8);
    this.leafGlass = new InstancedMesh(leaf.glass, this.glassMat, set.cars * 8);
    this.leafGlass.frustumCulled = false;
    this.leafGlass.raycast = () => undefined;
    this.group.add(this.leafGlass);
    this.bogies = lod(bogieGeometry(set.skirt), bogieGeometry(set.skirt, true), set.cars * 2);
    this.wheelsets = lod(wheelsetGeometry(), wheelsetGeometry(true), set.cars * 4);
    for (const c of this.cars) c.doors = this.leaves.near;

    const frontLamp = this.look.lamps.find((l) => !l.tail)!;
    this.mountHeadlight(L + 0.75, frontLamp.y);
  }

  // ----- body shell -----

  private buildShell(b: GeoBuilder, glass: GeoBuilder, plan: CarPlan, color: number): void {
    const { xa, xb } = plan;
    const set = this.set as MetroSet;
    const look = this.look;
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
    const lowerC = look.band[0] < 0.85 ? col(set.accent) : bodyC;
    for (const [x0, x1] of solid) b.addPainted(loft(LOWER, x0, x1, lowerC));
    b.addPainted(loft(ROOF_EDGE, xa, xb, bodyC));
    b.addPainted(loft(ROOF_TOP, xa, xb, roofC));
    // Rain gutters along the roof edge.
    for (const z of [-1, 1])
      b.box(xb - xa - 0.004, 0.035, 0.035, shade(color, 0.86), { x: (xa + xb) / 2, y: 2.72, z: z * 1.252 });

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
      roundRect(h, w0, SILL, w1, HEAD, 0.08);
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
        roundRect(hole, w0 + 0.035, SILL + 0.035, w1 - 0.035, HEAD - 0.035, 0.05);
        ring.holes.push(hole);
        const rg = new ShapeGeometry(ring, 3);
        rg.translate(0, 0, HALF - 0.03);
        b.add(z > 0 ? rg : mirrored(rg, 'z'), GASKET);
        const zz = z * (HALF - 0.045);
        b.box(w1 - w0 - 0.04, 0.035, 0.02, GASKET, { x: (w0 + w1) / 2, y: 2.25, z: zz });
        if (w1 - w0 > 1)
          b.box(0.035, HEAD - SILL - 0.04, 0.02, GASKET, { x: (w0 + w1) / 2, y: (SILL + HEAD) / 2, z: zz });
        glass.addPainted(
          pane(w0 + 0.02, w1 - 0.02, SILL + 0.02, HEAD - 0.02, z * (HALF - 0.046), z, ...this.paneTint()),
        );
      }

    // The band under the windows (the doors in the same colour), proud of the side by a hair.
    const [b0, b1] = look.band;
    for (const [x0, x1] of solid)
      for (const z of [-1, 1]) {
        b.box(x1 - x0, b1 - b0, 0.008, look.band[0] < 0.85 ? set.accent : set.stripe, {
          x: (x0 + x1) / 2,
          y: (b0 + b1) / 2,
          z: z * (HALF + 0.004),
        });
        // The tram's thin red line over its cream panel.
        if (set.style === 'tram')
          b.box(x1 - x0 - 0.004, 0.04, 0.01, set.body, {
            x: (x0 + x1) / 2,
            y: b1 - 0.06,
            z: z * (HALF + 0.006),
          });
      }
    // Door sills and the dark portal behind the plug doors.
    for (const [d0, d1] of doorways)
      for (const z of [-1, 1]) {
        // (Its ends tucked into the door frames, clear of their faces.)
        b.box(d1 - d0 - 0.012, 0.03, 0.2, 0xaab2ba, {
          x: (d0 + d1) / 2,
          y: FLOOR - 0.005,
          z: z * (HALF - 0.1),
        });
        for (const x of [d0 + 0.016, d1 - 0.016])
          b.box(0.028, LEAF_H, WALL, GASKET, { x, y: FLOOR + LEAF_H / 2, z: z * (HALF - WALL / 2 - 0.004) });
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
    // Equipment boxes between the bogies, different on each side, with louvres.
    const boxes: [number, number, number, number, number][] = [
      // x0, x1, depth (from the side inwards), bottom, shade
      [-0.95, 0.05, 0.5, 0.24, 1],
      [0.15, 0.95, 0.42, 0.33, 0.85],
    ];
    for (const z of [-1, 1])
      for (const [x0, x1, d, y0, f] of boxes) {
        const xs = z > 0 ? [x0, x1] : [-x1, -x0];
        const xc = (xs[0]! + xs[1]!) / 2;
        b.box(x1 - x0, FLOOR - 0.04 - y0, d, shade(sk, f * 1.15), {
          x: xc,
          y: (y0 + FLOOR - 0.04) / 2,
          z: z * (1.02 - d / 2),
        });
        for (let k = 0; k < 3; k++)
          b.box(x1 - x0 - 0.16, 0.022, 0.012, shade(sk, 0.6), {
            x: xc,
            y: y0 + 0.08 + k * 0.07,
            z: z * 1.022,
          });
      }
    // An air reservoir along one side.
    b.cyl(0.11, 0.11, 0.95, 0x4a515b, { x: 0.4, y: 0.42, z: -0.3, rz: Math.PI / 2 }, 8);
    // Its straps up to the underframe.
    for (const x of [0.08, 0.72]) b.box(0.04, 0.1, 0.236, 0x30353d, { x, y: 0.56, z: -0.3 });
    // Bar couplers to the neighbours (the front's automatic coupler is part of the nose).
    for (const end of [-1, 1])
      if (end < 0 ? !plan.noseBack : !plan.noseFront) {
        b.box(0.5, 0.12, 0.16, 0x30353d, { x: end * (L - 0.05), y: 0.5 });
        b.box(0.08, 0.2, 0.22, 0x4a515b, { x: end * (L + 0.2), y: 0.5 });
      }
  }

  // ----- roof -----

  private buildRoof(
    b: GeoBuilder,
    g: Group,
    plan: CarPlan,
    first: boolean,
    last: boolean,
    cars: number,
  ): void {
    const set = this.set as MetroSet;
    const hasPanto = first || (last && cars > 2);
    const px = first ? -1.35 : 1.35;
    if (hasPanto) {
      b.base = new Matrix4().makeTranslation(px, PANTO_Y, 0);
      DetailPantograph.base(b, 0xa8452c);
      b.base = null;
      // Main switch box with its insulator, where the cable comes down.
      b.box(0.42, 0.2, 0.38, shade(set.roof, 0.8), { x: px + 1.45, y: 3.2, z: 0.45 });
      b.cyl(0.035, 0.045, 0.14, 0xa8452c, { x: px + 1.45, y: 3.37, z: 0.45 }, 6);
      for (const z of [-0.78, 0.78]) b.box(1.8, 0.015, 0.22, 0x5d646d, { x: px, y: 3.118, z });
    }
    if (this.look.roof === 'clerestory') {
      // The old tram's raised middle roof with its little windows and vents (a gap for the pantograph).
      const spans: [number, number][] = hasPanto
        ? ([
            [plan.xa + 0.45, px - 1.05],
            [px + 1.75, plan.xb - 0.45],
          ] as [number, number][])
        : [[plan.xa + 0.45, plan.xb - 0.45]];
      for (const [x0, x1] of spans) {
        if (x1 - x0 < 0.4) continue;
        const xc = (x0 + x1) / 2;
        b.box(x1 - x0, 0.3, 1.16, set.roof, { x: xc, y: 3.24 });
        b.box(x1 - x0 + 0.12, 0.05, 1.3, shade(set.roof, 0.8), { x: xc, y: 3.415 });
        for (let wx = x0 + 0.25; wx < x1 - 0.15; wx += 0.42)
          for (const z of [-1, 1]) b.box(0.28, 0.14, 0.01, 0x1f2a36, { x: wx, y: 3.25, z: z * 0.585 });
        for (let vx = x0 + 0.5; vx < x1 - 0.3; vx += 1.1)
          b.cyl(0.07, 0.09, 0.12, 0x4a3b2e, { x: vx, y: 3.5 }, 6);
      }
    } else {
      const ac = (xc: number, len: number) => airCon(b, xc, len, shade(set.roof, 1.04));
      if (hasPanto) ac((first ? 1 : -1) * 1.25, 1.45);
      else {
        ac(0, 1.7);
        for (const x of [-2.25, 2.25]) {
          b.box(0.5, 0.06, 0.5, shade(set.roof, 0.85), { x, y: 3.17 });
          b.box(0.4, 0.02, 0.4, 0x4a515b, { x, y: 3.205 });
        }
      }
    }
    // The snowplough's amber beacon on the cab roof (it blinks).
    if (this.beacon && plan.noseFront) {
      const lamp = new GeoBuilder();
      lamp.cyl(0.15, 0.18, 0.26, 0xffffff, { x: NOSE_X0 - 0.15, y: 3.28 }, 10);
      lamp.sphere(0.15, 0xffffff, { x: NOSE_X0 - 0.15, y: 3.41, sy: 0.6 }, 10, 5);
      g.add(new Mesh(lamp.build()!, this.beacon));
      b.cyl(0.2, 0.22, 0.08, 0x26282e, { x: NOSE_X0 - 0.15, y: 3.16 }, 10);
    }
  }

  // ----- inside -----

  private buildInterior(b: GeoBuilder, plan: CarPlan): void {
    const look = this.look;
    const { xa, xb } = plan;
    const frame = 0x9aa3ad;
    const x0 = xa + (plan.noseBack ? 0 : 0.08);
    const x1 = xb - (plan.noseFront ? 0 : 0.08);
    b.box(x1 - x0, 0.04, 2.36, 0x55606c, { x: (x0 + x1) / 2, y: FLOOR - 0.02 });
    b.box(x1 - x0 - 0.004, 0.005, 0.7, 0x6d7885, { x: (x0 + x1) / 2, y: FLOOR + 0.003 });
    b.box(x1 - x0, 0.04, 2.36, 0xe9ecef, { x: (x0 + x1) / 2, y: 2.64 });
    // The lights in the ceiling (they glow at night with the rest of the inside).
    for (const z of [-0.55, 0.55])
      b.box(x1 - x0 - 0.4, 0.012, 0.16, 0xfff8e6, { x: (x0 + x1) / 2, y: 2.615, z });
    // Handrails under the ceiling and poles by the doors.
    for (const z of [-0.45, 0.45]) {
      b.box(x1 - x0 - 0.3, 0.03, 0.03, frame, { x: (x0 + x1) / 2, y: 2.3, z });
      // Hangers up to the ceiling.
      const n = Math.max(2, Math.round((x1 - x0 - 0.5) / 1.2) + 1);
      for (let k = 0; k < n; k++)
        b.box(0.02, 0.34, 0.02, frame, { x: x0 + 0.4 + ((x1 - x0 - 0.8) * k) / (n - 1), y: 2.46, z });
    }
    for (const dx of DOOR_X) {
      for (const sx of [-0.68, 0.68])
        for (const z of [-0.98, 0.98])
          b.cyl(0.024, 0.024, 1.98, look.pole, { x: dx + sx, y: FLOOR + 0.99, z }, 6);
      b.cyl(0.024, 0.024, 1.98, look.pole, { x: dx, y: FLOOR + 0.99 }, 6);
    }
    // Seats: pairs facing each other in the middle, a row at each end looking in.
    const row = (x: number, facing: 1 | -1) => {
      for (const z of [-1, 1]) {
        const zc = z * 0.76;
        b.box(0.44, 0.1, 0.8, look.seat, { x, y: FLOOR + 0.42, z: zc });
        b.box(0.08, 0.66, 0.78, look.seatBack, {
          x: x - facing * 0.22,
          y: FLOOR + 0.78,
          z: zc,
          rz: facing * 0.1,
        });
        b.box(0.05, 0.36, 0.06, frame, { x, y: FLOOR + 0.18, z: zc });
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
    color: number,
    dir: 1 | -1,
    front: boolean,
  ): void {
    const set = this.set as MetroSet;
    const look = this.look;
    const nose = look.nose;
    const spec = nose.spec;
    const shell = new Tris();
    const lining = new Tris();
    const paneT = new Tris();
    const glowT = new Tris();
    const WS = spec.windscreen;
    const MASK = spec.mask;
    const SIDE = spec.sideWindow;
    const DISP = spec.display;
    const [B0, B1] = look.band;
    const ths = new Set<number>();
    for (let k = 0; k <= 16; k++) ths.add(-Math.PI / 2 + (k / 16) * Math.PI);
    for (const t of [WS.th, MASK.th, SIDE.th0, SIDE.th1, DISP?.th ?? 0.4]) {
      ths.add(t);
      ths.add(-t);
    }
    const thList = [...ths].filter((t) => Math.abs(t) <= Math.PI / 2).sort((p, q) => p - q);
    const ys = new Set<number>([
      0.64,
      0.66,
      0.71,
      0.77,
      0.84,
      B0,
      B1,
      1.4,
      1.92,
      2.24,
      2.95,
      3.01,
      3.06,
      3.1,
      3.143,
      3.155,
    ]);
    for (const v of [WS.y0, WS.y1, MASK.y0, MASK.y1, SIDE.y0, SIDE.y1, DISP?.y0, DISP?.y1])
      if (v && v > 0.64 && v < 3.155) ys.add(v);
    if (look.bandColors)
      for (let k = 1; k < look.bandColors.length; k++) ys.add(B0 + ((B1 - B0) * k) / look.bandColors.length);
    const yList = [...ys].sort((p, q) => p - q);
    const P = (th: number, y: number) => nose.at(th, y);
    const N = (th: number, y: number) => nose.normal(th, y);
    const bodyC = col(color);
    const mask = look.mask === null ? bodyC : col(look.mask);
    const bandC = col(set.accent);
    const display = col(0x0b0f14);
    const liningC = col(0xd9dde2);
    type Cell = 'ws' | 'side' | Color;
    const bandAt = (y: number): Color => {
      if (look.bandColors) {
        const k = Math.min(
          look.bandColors.length - 1,
          Math.floor(((y - B0) / (B1 - B0)) * look.bandColors.length),
        );
        return col(look.bandColors[k]!);
      }
      // The snowplough's front band is yellow (black hazard stripes go over it, see below).
      if (set.style === 'plough') return col(set.stripe);
      return bandC;
    };
    const cell = (th: number, y: number): Cell => {
      const a = Math.abs(th);
      if (a < WS.th && y > WS.y0 && y < WS.y1) return 'ws';
      if (a > SIDE.th0 && a < SIDE.th1 && y > SIDE.y0 && y < SIDE.y1) return 'side';
      if (DISP && a < DISP.th && y > DISP.y0 && y < DISP.y1) return display;
      if (a < MASK.th && y > MASK.y0 && y < MASK.y1) return mask;
      if (y > B0 && y < B1) return bandAt(y);
      return y < B0 && B0 < 0.85 ? bandC : bodyC;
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
          paneT.quad(
            corners.map(([t, y]) => inset(t, y, d)),
            corners.map(([t, y]) => N(t, y)),
            corners.map(([, y]) => sky(y)),
          );
          const mid = P((t0 + t1) / 2, (y0 + y1) / 2);
          const nb: [number, number, [number, number], [number, number]][] = [
            [j - 1, i, [t0, y0], [t1, y0]],
            [j + 1, i, [t0, y1], [t1, y1]],
            [j, i - 1, [t0, y0], [t0, y1]],
            [j, i + 1, [t1, y0], [t1, y1]],
          ];
          for (const [jj, ii, a, c] of nb) {
            if (kinds[jj]?.[ii] === k) continue;
            // The reveal faces into the opening.
            const e = P((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
            const n = mid.clone().sub(e).normalize();
            shell.quad(
              [P(a[0], a[1]), P(c[0], c[1]), inset(c[0], c[1], d), inset(a[0], a[1], d)],
              [n, n, n, n],
              col(GASKET),
            );
          }
          continue;
        }
        const ns = corners.map(([t, y]) => N(t, y));
        shell.quad(
          corners.map(([t, y]) => P(t, y)),
          ns,
          k,
        );
        // Inside the cab its walls are lined (seen through the windows).
        // (Below the desk nobody sees it.)
        if (y0 >= 1.3 && y1 <= 2.62)
          lining.quad(
            corners.map(([t, y]) => inset(t, y, 0.04)),
            ns.map((n) => n.clone().negate()),
            liningC,
          );
      }
    // The display above the windscreen: a badge and a bar of light in the line's colour, no letters.
    if (DISP) {
      const bar = col(set.style === 'tram' ? 0xfff2c4 : set.accent).multiplyScalar(1.15);
      const dot = col(0xfff6dc);
      const seg = (t0: number, t1: number, y0: number, y1: number, c: Color, lift = 0.004) => {
        const k = Math.max(1, Math.round((t1 - t0) / 0.05));
        for (let i = 0; i < k; i++) {
          const a = t0 + ((t1 - t0) * i) / k;
          const bb = t0 + ((t1 - t0) * (i + 1)) / k;
          const q: [number, number][] = [
            [a, y0],
            [bb, y0],
            [bb, y1],
            [a, y1],
          ];
          glowT.quad(
            q.map(([t, y]) => P(t, y).addScaledVector(N(t, y), lift)),
            q.map(([t, y]) => N(t, y)),
            c,
          );
        }
      };
      const w = DISP.th - 0.06;
      const y0 = DISP.y0 + 0.03;
      const y1 = DISP.y1 - 0.03;
      if (set.style === 'tram') seg(-w, w, y0, y1, bar);
      else {
        seg(-w, -w + 0.08, y0, y1, bar);
        seg(-w + 0.12, w, (y0 * 2 + y1) / 3, (y0 + y1 * 2) / 3, bar);
        // The dot sits on the first bar, a hair above it.
        seg(-w + 0.03, -w + 0.05, (y0 * 2 + y1) / 3, (y0 + y1 * 2) / 3, dot, 0.0065);
      }
    }
    // Front apron under the nose with a gap for the coupler.
    {
      const ap = col(0x3a4049);
      const ays = [0.64, 0.5, 0.36, 0.26];
      const tl = thList.filter((t) => Math.abs(t) <= 1.25);
      for (let j = 0; j + 1 < ays.length; j++)
        for (let i = 0; i + 1 < tl.length; i++) {
          const tm = (tl[i]! + tl[i + 1]!) / 2;
          if (Math.abs(tm) < 0.24 && ays[j + 1]! < 0.6) continue;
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
            [
              pt(tl[i]!, ays[j]!),
              pt(tl[i + 1]!, ays[j]!),
              pt(tl[i + 1]!, ays[j + 1]!),
              pt(tl[i]!, ays[j + 1]!),
            ],
            [nn(tl[i]!), nn(tl[i + 1]!), nn(tl[i + 1]!), nn(tl[i]!)],
            ap,
          );
        }
    }
    const place = (g: BufferGeometry | null) => (g && dir < 0 ? mirrored(g, 'x') : g);
    b.addPainted(place(shell.geometry()));
    interior.addPainted(place(lining.geometry()));
    glass.addPainted(place(paneT.geometry()));
    interior.addPainted(place(glowT.geometry()));

    const put = (g: GeoBuilder, f: Matrix4 | null, to: GeoBuilder = b) => {
      const geo = g.build();
      if (!geo) return;
      if (f) geo.applyMatrix4(f);
      to.addPainted(dir < 0 ? mirrored(geo, 'x') : geo);
    };
    // Lamp housings, chrome rings and the lenses (lit ones glow, see buildLamps).
    for (const th of look.clusters) {
      const h = new GeoBuilder();
      const housing = new Shape();
      roundRect(housing, -0.25, -0.12, 0.25, 0.12, 0.07);
      const hg = new ExtrudeGeometry(housing, { depth: 0.05, bevelEnabled: false, curveSegments: 3 });
      hg.translate(0, 0, -0.02);
      h.add(hg, DARK);
      put(h, nose.frame(th, look.lamps[0]!.y));
    }
    for (const lamp of look.lamps) {
      const h = new GeoBuilder();
      h.cyl(lamp.r + 0.016, lamp.r + 0.016, 0.04, 0xd5dbe1, { z: 0.03, rx: Math.PI / 2 }, 10);
      h.cyl(lamp.r, lamp.r, 0.045, lamp.tail ? 0x5a1d18 : 0xc9d0d6, { z: 0.035, rx: Math.PI / 2 }, 10);
      put(h, nose.frame(lamp.th, lamp.y));
    }
    // Bars across the old tram's windscreen, and a wiper on every windscreen.
    {
      const w = new GeoBuilder();
      for (const m of spec.mullions ?? [])
        w.rod(
          P(m, WS.y0).addScaledVector(N(m, WS.y0), -0.01),
          P(m, WS.y1).addScaledVector(N(m, WS.y1), -0.01),
          0.06,
          color,
        );
      const a = P(0.3, WS.y0 + 0.08).addScaledVector(N(0.3, WS.y0 + 0.08), 0.012);
      const c = P(0.02, WS.y0 + 0.62).addScaledVector(N(0.02, WS.y0 + 0.62), 0.012);
      w.rod(a, c, 0.025, 0x15171a);
      put(w, null);
    }
    // The snowplough's hazard stripes across its yellow front band: even, whole, leaning bars that
    // keep clear of the lamp housings. They are cut out of the very triangles of the front (so they
    // lie on it everywhere) and lifted a hair off it.
    if (set.style === 'plough') {
      const t = new Tris();
      const black = col(0x26282e);
      const yellow = col(set.stripe);
      // Metres along the front's surface from its middle, at each column, on the row at `y`.
      const mid0 = thList.reduce((bi, th, i) => (Math.abs(th) < Math.abs(thList[bi]!) ? i : bi), 0);
      const rowD = (y: number) => {
        const pts = thList.map((th) => P(th, y));
        const d = [0];
        for (let i = 1; i < pts.length; i++) d.push(d[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
        const off = d[mid0]!;
        return d.map((v) => v - off);
      };
      const w = 0.075;
      const lean = 0.16;
      const period = 0.19;
      const clear = 0.25 + 0.06;
      const lampY = look.lamps[0]!.y;
      const lampD = rowD(lampY);
      const thC = Math.abs(look.clusters[0]!);
      // The cluster's centre along the front (between the columns either side of it).
      const kC = thList.findIndex((th) => th >= thC);
      const fC = (thC - thList[kC - 1]!) / (thList[kC]! - thList[kC - 1]!);
      const dC = lampD[kC - 1]! + (lampD[kC]! - lampD[kC - 1]!) * fC;
      const end = Math.min(rowD(B0)[thList.length - 1]!, rowD(B1)[thList.length - 1]!) - 0.08;
      const centres: number[] = [];
      for (const [z0, z1] of [
        [-(dC - clear), dC - clear],
        [dC + clear, end],
        [-end, -(dC + clear)],
      ] as const) {
        const room = z1 - z0 - lean - w;
        if (room < 0) continue;
        const n = Math.floor(room / period) + 1;
        for (let k = 0; k < n; k++) centres.push((z0 + z1) / 2 + (k - (n - 1) / 2) * period);
      }
      // A point of a triangle: where it is across the stripes, and its weights on the three corners.
      type V = { u: number; w: [number, number, number] };
      const clip = (poly: V[], keep: (u: number) => number): V[] => {
        const out: V[] = [];
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i]!;
          const c = poly[(i + 1) % poly.length]!;
          const fa = keep(a.u);
          const fc = keep(c.u);
          if (fa >= 0) out.push(a);
          if (fa >= 0 !== fc >= 0) {
            const k = fa / (fa - fc);
            out.push({
              u: a.u + (c.u - a.u) * k,
              w: [0, 1, 2].map((q) => a.w[q]! + (c.w[q]! - a.w[q]!) * k) as [number, number, number],
            });
          }
        }
        return out;
      };
      const band = yList
        .map((_, j) => j)
        .filter((j) => j + 1 < yList.length && yList[j]! >= B0 - 1e-6 && yList[j + 1]! <= B1 + 1e-6);
      for (const j of band) {
        const y0 = yList[j]!;
        const y1 = yList[j + 1]!;
        const d0 = rowD(y0);
        const d1 = rowD(y1);
        const across = (d: number, y: number) => d - lean * ((y - B0) / (B1 - B0) - 0.5);
        for (let i = 0; i + 1 < thList.length; i++) {
          const kind = kinds[j]![i]!;
          if (!(kind instanceof Color) || !kind.equals(yellow)) continue;
          const corner = [
            { th: thList[i]!, y: y0, d: d0[i]! },
            { th: thList[i + 1]!, y: y0, d: d0[i + 1]! },
            { th: thList[i + 1]!, y: y1, d: d1[i + 1]! },
            { th: thList[i]!, y: y1, d: d1[i]! },
          ];
          // The same two triangles as the front's own quad.
          for (const tri of [
            [corner[0]!, corner[1]!, corner[2]!],
            [corner[0]!, corner[2]!, corner[3]!],
          ]) {
            const us = tri.map((c) => across(c.d, c.y));
            const lo = Math.min(...us);
            const hi = Math.max(...us);
            const ps = tri.map((c) => P(c.th, c.y));
            const ns = tri.map((c) => N(c.th, c.y));
            for (const c of centres) {
              if (hi < c - w / 2 || lo > c + w / 2) continue;
              let poly: V[] = [
                { u: us[0]!, w: [1, 0, 0] },
                { u: us[1]!, w: [0, 1, 0] },
                { u: us[2]!, w: [0, 0, 1] },
              ];
              poly = clip(poly, (u) => u - (c - w / 2));
              poly = clip(poly, (u) => c + w / 2 - u);
              if (poly.length < 3) continue;
              const at = (v: V) => {
                const n = new Vector3();
                const q = new Vector3();
                for (let k = 0; k < 3; k++) {
                  n.addScaledVector(ns[k]!, v.w[k]!);
                  q.addScaledVector(ps[k]!, v.w[k]!);
                }
                n.normalize();
                return { q: q.addScaledVector(n, 0.003), n };
              };
              const vs = poly.map(at);
              for (let k = 1; k + 1 < vs.length; k++)
                t.tri(vs[0]!.q, vs[k]!.q, vs[k + 1]!.q, vs[0]!.n, vs[k]!.n, vs[k + 1]!.n, black);
            }
          }
        }
      }
      const g = t.geometry();
      if (g) b.addPainted(dir < 0 ? mirrored(g, 'x') : g);
    }
    // Night train: a golden moon and star by the windscreen, like its picture in the depot.
    if (set.style === 'night') {
      // A hair off the curved front, so they never share its plane.
      const m = moonGeometry(0.145).translate(0, 0, 0.006);
      const f = nose.frame(-0.55, 1.42);
      const mg = new GeoBuilder();
      mg.add(m, set.accent);
      put(mg, f);
      const sg = new GeoBuilder();
      sg.add(starGeometry(0.12, 0.045).translate(0, 0, 0.006), set.accent);
      put(sg, nose.frame(0.55, 1.42));
    }
    // The nose's underside: a dark plate along its bottom edge (the coupler hangs from it).
    {
      const t = new Tris();
      const down = new Vector3(0, -1, 0);
      const ctr = new Vector3(NOSE_X0, 0.638, 0);
      const dc = col(DARK);
      const at = (th: number) => P(th, 0.64).setY(0.638);
      for (let i = 0; i + 1 < thList.length; i++)
        t.tri(ctr, at(thList[i]!), at(thList[i + 1]!), down, down, down, dc);
      const g = t.geometry()!;
      b.addPainted(dir < 0 ? mirrored(g, 'x') : g);
    }
    // Automatic coupler under the nose: draw bar, head with its cone and funnel.
    {
      const c = new GeoBuilder();
      const tip = NOSE_X0 + nose.depth(0.64);
      c.box(0.9, 0.12, 0.16, 0x30353d, { x: tip - 0.35, y: 0.48 });
      c.box(0.26, 0.26, 0.36, 0x5a616b, { x: tip + 0.16, y: 0.48 });
      c.box(0.03, 0.22, 0.32, 0x7c848e, { x: tip + 0.3, y: 0.48 });
      // The mounting plate, up to the nose's underside.
      c.box(0.04, 0.37, 0.72, 0x23272e, { x: tip - 0.2, y: 0.4575 });
      c.cone(0.06, 0.12, 0x9aa3ad, { x: tip + 0.36, y: 0.5, z: 0.08, rz: -Math.PI / 2 }, 6);
      c.box(0.02, 0.1, 0.1, 0x15171a, { x: tip + 0.315, y: 0.5, z: -0.08 });
      // The snowplough's blade: a yellow V low in front, its two halves meeting in a point, with
      // even black bars painted on them, and a frame that carries it from under the nose.
      if (set.style === 'plough' && front) {
        const ax = tip + 0.62;
        const dx = 0.5;
        const hw = 1.05;
        const th = 0.06;
        const y0 = 0.12;
        const h = 0.6;
        const lh = Math.hypot(dx, hw);
        const v = new Shape();
        const bx = th * (hw / lh);
        const bz = th * (dx / lh);
        v.moveTo(ax - dx, -hw);
        v.lineTo(ax, 0);
        v.lineTo(ax - dx, hw);
        v.lineTo(ax - dx - bx, hw - bz);
        v.lineTo(ax - th * (lh / hw), 0);
        v.lineTo(ax - dx - bx, -(hw - bz));
        v.closePath();
        const vg = new ExtrudeGeometry(v, { depth: h, bevelEnabled: false });
        // Shape (x, z) extruded up: (x, y, z) -> (x, -z, y), then lifted.
        vg.applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, y0 + h, 0));
        c.add(vg, 0xffd23f);
        const t = new Tris();
        const black = col(0x26282e);
        const w = 0.13;
        const lean = 0.26;
        const period = 0.28;
        const room = lh - 0.14 - lean - w;
        const n = Math.floor(room / period) + 1;
        for (const z of [-1, 1]) {
          const d = new Vector3(-dx / lh, 0, (z * hw) / lh);
          const nn = new Vector3(hw / lh, 0, (z * dx) / lh);
          const at = (u: number, vv: number) =>
            new Vector3(ax, y0 + vv, 0).addScaledVector(d, u).addScaledVector(nn, 0.005);
          const mid = 0.08 + (lh - 0.14) / 2;
          for (let k = 0; k < n; k++) {
            const cu = mid + (k - (n - 1) / 2) * period;
            t.quad(
              [
                at(cu - w / 2 - lean / 2, 0.004),
                at(cu + w / 2 - lean / 2, 0.004),
                at(cu + w / 2 + lean / 2, h - 0.004),
                at(cu - w / 2 + lean / 2, h - 0.004),
              ],
              [nn, nn, nn, nn],
              black,
            );
          }
        }
        c.addPainted(t.geometry()!);
        // The frame: a beam under the nose and two ribs out to the back of the V (clear of the coupler).
        c.box(0.55, 0.21, 1.7, 0x26282e, { x: tip - 0.12, y: 0.5 });
        for (const z of [-0.45, 0.45]) {
          const back = ax - th * (lh / hw) - (dx / hw) * Math.abs(z);
          c.box(back - tip - 0.13, 0.12, 0.12, 0x26282e, { x: (tip + 0.13 + back) / 2 + 0.01, y: 0.45, z });
        }
      }
      put(c, null);
    }

    // The cab: floor, ceiling, back wall with a window, desk, seat and the driver at the front.
    {
      const c = new GeoBuilder();
      const fan = (y: number, shrink: number, color: number, up: boolean) => {
        const t = new Tris();
        const n = new Vector3(0, up ? 1 : -1, 0);
        const ctr = new Vector3(NOSE_X0, y, 0);
        const cc = col(color);
        let prev: Vector3 | null = null;
        for (let k = 0; k <= 12; k++) {
          const p = P(-Math.PI / 2 + (k / 12) * Math.PI, y);
          p.x = NOSE_X0 + (p.x - NOSE_X0) * shrink;
          p.z *= shrink;
          if (prev) t.tri(ctr, prev, p, n, n, n, cc);
          prev = p;
        }
        c.addPainted(t.geometry());
      };
      fan(FLOOR + 0.009, 0.95, 0x55606c, true);
      fan(2.62, 0.93, 0xe9ecef, false);
      c.box(0.05, 0.9, 2.3, 0xdfe3e7, { x: NOSE_X0 - 0.02, y: FLOOR + 0.45 });
      for (const z of [-1, 1]) c.box(0.05, 1.06, 0.2, 0xdfe3e7, { x: NOSE_X0 - 0.02, y: 2.07, z: z * 1.05 });
      c.box(0.05, 0.1, 2.3, 0xdfe3e7, { x: NOSE_X0 - 0.02, y: 2.57 });
      c.box(0.06, 0.04, 1.9, GASKET, { x: NOSE_X0 - 0.02, y: FLOOR + 0.92 });
      // Desk under the windscreen with a few lit buttons.
      const deskX = NOSE_X0 + Math.min(0.78, nose.depth(1.3) - 0.5);
      c.box(0.5, 0.75, 1.7, 0x3a414b, { x: deskX, y: FLOOR + 0.6 });
      // Its foot down to the floor (kept inside the nose, which is shallower down there).
      const footX = NOSE_X0 + Math.max(0.1, Math.min(deskX - NOSE_X0 - 0.1, nose.depth(0.7) - 0.2));
      c.box(0.2, 0.235, 1.2, 0x30363f, { x: footX, y: FLOOR + 0.1125 });
      c.box(0.42, 0.05, 1.6, 0x4d5560, { x: deskX + 0.02, y: 1.38, rz: -0.35 });
      for (const [z, h] of [
        [-0.4, 0x34c759],
        [-0.25, 0xffd23f],
        [0.3, 0xff3b30],
        [0.45, 0x32ade6],
      ] as const)
        c.box(0.06, 0.03, 0.06, h, { x: deskX, y: 1.41, z, rz: -0.35 });
      // Driver's seat.
      c.box(0.42, 0.1, 0.46, 0x2b2f36, { x: NOSE_X0 + 0.35, y: 1.08 });
      c.box(0.1, 0.4, 0.1, 0x30363f, { x: NOSE_X0 + 0.35, y: FLOOR + 0.2 });
      c.box(0.08, 0.6, 0.46, 0x2b2f36, { x: NOSE_X0 + 0.12, y: 1.42, rz: 0.12 });
      if (front) {
        // The driver in a dark blue jacket and cap, hands on the controls.
        c.box(0.3, 0.46, 0.4, 0x2a3f6a, { x: NOSE_X0 + 0.3, y: 1.38 });
        c.box(0.36, 0.14, 0.42, 0x2a3f6a, { x: NOSE_X0 + 0.42, y: 1.16 });
        for (const z of [-0.17, 0.17])
          c.rod(
            new Vector3(NOSE_X0 + 0.32, 1.52, z * 1.3),
            new Vector3(deskX - 0.1, 1.42, z),
            0.08,
            0x2a3f6a,
          );
        c.sphere(0.125, 0xf2c7a5, { x: NOSE_X0 + 0.32, y: 1.74 }, 10, 7);
        c.cyl(0.135, 0.14, 0.09, 0x1d2c4f, { x: NOSE_X0 + 0.31, y: 1.86 }, 12);
        c.box(0.14, 0.02, 0.22, 0x15203a, { x: NOSE_X0 + 0.44, y: 1.82 });
        c.box(0.03, 0.03, 0.24, 0xd4a537, { x: NOSE_X0 + 0.43, y: 1.87 });
      }
      // The cab's light in the ceiling.
      c.box(0.5, 0.01, 0.6, 0xfff8e6, { x: NOSE_X0 + 0.4, y: 2.61 });
      put(c, null, interior);
      // The window in the cab's back wall: part of the inside (it goes with it when far away).
      const part = paneAcross(NOSE_X0 - 0.02, -0.95, 0.95, FLOOR + 0.94, 2.52, 1);
      interior.addPainted(part && dir < 0 ? mirrored(part, 'x') : part);
    }
  }

  /** Lit lenses: head lamps on the front of the train, tail lamps on its back. */
  private buildLamps(g: Group, plan: CarPlan): Mesh | null {
    if (!plan.noseFront && !plan.noseBack) return null;
    const front = plan.noseFront;
    const dir = front ? 1 : -1;
    const nose = this.look.nose;
    const lit = new GeoBuilder();
    for (const lamp of this.look.lamps) {
      if (lamp.tail === front) continue;
      const f = nose.frame(lamp.th, lamp.y);
      const one = new GeoBuilder();
      one.cyl(lamp.r, lamp.r, 0.05, 0xffffff, { z: 0.04, rx: Math.PI / 2 }, 12);
      const geo = one.build()!;
      geo.applyMatrix4(f);
      lit.add(dir < 0 ? mirrored(geo, 'x') : geo, 0xffffff);
      if (front) {
        const at = new Vector3(0, 0, 0.3).applyMatrix4(f);
        this.addHalo(g, at.x, at.y, at.z);
      }
    }
    const geo = lit.build();
    return geo ? new Mesh(geo, front ? this.headMat : this.tailMat) : null;
  }

  /** A door leaf with its window (two geometries: the leaf and its glass), outer face at z = 0. */
  /** Side and door windows: blue-grey glass, or warm lit glass on the night train. */
  private paneTint(): [number, number] {
    return this.warm ? [0xc0792c, 0xffd98e] : [0x1e3346, 0x7fa7c4];
  }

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
    roundRect(hole, win.x0, win.y0, win.x1, win.y1, 0.07);
    s.holes.push(hole);
    const b = new GeoBuilder();
    const leaf = new ExtrudeGeometry(s, { depth: LEAF_T, bevelEnabled: false, curveSegments: 3 });
    leaf.translate(0, 0, -LEAF_T);
    b.add(leaf, color);
    const ring = new Shape();
    roundRect(ring, win.x0, win.y0, win.x1, win.y1, 0.07);
    const inner = new Path();
    roundRect(inner, win.x0 + 0.03, win.y0 + 0.03, win.x1 - 0.03, win.y1 - 0.03, 0.045);
    ring.holes.push(inner);
    const rg = new ShapeGeometry(ring, 3);
    rg.translate(0, 0, 0.001);
    b.add(rg, GASKET);
    // Rubber edges where the leaves meet and a kick plate at the bottom.
    // (A hair longer and wider than the leaf, so their faces never share a plane.)
    for (const x of [-w + 0.013, w - 0.013])
      b.box(0.028, LEAF_H + 0.003, LEAF_T + 0.008, RUBBER, { x, z: -LEAF_T / 2 + 0.002 });
    b.box(LEAF_W - 0.06, 0.18, 0.006, shade(color, 0.8), { y: -h + 0.12, z: 0.003 });
    const g = new GeoBuilder();
    g.addPainted(
      pane(win.x0 + 0.02, win.x1 - 0.02, win.y0 + 0.02, win.y1 - 0.02, -0.03, 1, ...this.paneTint()),
    );
    const body = indexed(b.build()!);
    const glass = indexed(g.build()!);
    this.owned.push(body, glass);
    return { body, glass };
  }

  // ----- every frame -----

  /** Every car in its simpler look far away (tests and the preview page). */
  get isFar(): boolean {
    return this.carParts.every((c) => !c.near);
  }

  protected override animate(u: TrainUpdate): void {
    // Each car's inside and its small parts only near the camera.
    for (let i = 0; i < this.cars.length; i++) {
      const d = this.cam.distanceTo(this.cars[i]!.group.position);
      const cp = this.carParts[i]!;
      const simple = simpleLook();
      const show = !simple && (cp.insideShown ? d < INSIDE_OUT : d < INSIDE_IN);
      if (cp.inside && show !== cp.insideShown) cp.inside.visible = show;
      cp.insideShown = show;
      // Until the camera has been seen, everything near.
      cp.near = !simple && (!isFinite(d) || (cp.near ? d < FAR_OUT : d < FAR_IN));
    }
    if (this.beacon) this.beacon.color.set(Math.sin(u.time * 9) > 0 ? 0xffc43d : 0x8a4a10);
    this.travelled += u.speed * u.dt;
    this.bogies.begin();
    this.wheelsets.begin();
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i]!;
      const sc = u.sFront - L - i * (CAR_LENGTH + CAR_GAP);
      this.placeBogies(car, u.track, sc, this.carParts[i]!.near);
      const p = car.pantograph as DetailPantograph | null;
      if (p) this.updatePantograph(car, p, u.track, sc, u.dt);
    }
    this.pantoFresh = false;
    this.bogies.end();
    this.wheelsets.end();
  }

  /** Bogies turn under the car to follow the track; their wheels roll with the distance travelled. */
  private placeBogies(car: CarView, track: TrainTrack, sc: number, near: boolean): void {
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
      this.bogies.put(bogie, near);
      for (let a = 0; a < 2; a++) {
        tM3.makeRotationZ(spin).setPosition(a === 0 ? AXLE_X : -AXLE_X, WHEEL_R, 0);
        this.wheelsets.put(tM3.premultiply(bogie), near);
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
    this.leaves.begin();
    this.cars.forEach((car, ci) => {
      const near = this.carParts[ci]?.near ?? true;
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
            this.leaves.put(m, near);
            // Near leaves have their windows.
            if (near) this.leafGlass.setMatrixAt(k++, m);
          }
    });
    this.leaves.end();
    this.leafGlass.count = k;
    this.leafGlass.visible = k > 0;
    this.leafGlass.instanceMatrix.needsUpdate = true;
  }

  override update(u: TrainUpdate): void {
    super.update(u);
    const k = this.windowMat.emissiveIntensity;
    this.glassMat.emissiveIntensity = k * (this.warm ? 0.95 : 0.5);
    this.interiorMat.emissiveIntensity = k * (this.warm ? 0.85 : 0.45);
    if (this.starMat) this.starMat.emissiveIntensity = 0.3 + 0.6 * Math.max(u.night, u.tunnel);
  }

  /** Stickers between the doors of every car, on the lower panel under the windows. */
  override putStickers(ids: readonly StickerId[]): void {
    // Where the workshop's picture shows them (see stickerSlots).
    const slots = stickerSlots(this.set, ids.length);
    ids.forEach((id, i) => {
      const slot = slots[i];
      const car = slot && this.cars[slot.car];
      const mat = decalMaterial(id);
      if (!car || !mat) return;
      for (const z of [-1, 1]) {
        const m = new Mesh(DECAL_GEO, mat);
        m.position.set(slot.x, this.stickerY, z * (HALF + 0.012));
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
  // The sleeve inside the folds, from the end wall out to the last fold.
  {
    const w = 1.33;
    const h = 2.08;
    const yc = FLOOR + 0.1 + 2.16 / 2;
    const len = 0.03 + 3 * 0.05 + 0.01;
    const xc = x0 + (end * len) / 2;
    b.box(len, 0.03, w, 0x1d2126, { x: xc, y: yc + h / 2 - 0.015 });
    b.box(len, 0.03, w, 0x1d2126, { x: xc, y: yc - h / 2 + 0.015 });
    for (const z of [-1, 1]) b.box(len, h - 0.06, 0.03, 0x1d2126, { x: xc, y: yc, z: z * (w / 2 - 0.015) });
  }
  for (let k = 0; k < 4; k++) {
    const x = x0 + end * (0.03 + k * 0.05);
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
  // Layers on the top, each at its own height (grille 3.370, slats 3.378, fan rings 3.384, fans
  // 3.391, blades 3.399), so no two faces share a plane.
  const top = 3.36;
  b.box(len - 0.2, 0.012, 1.1, 0x5d646d, { x: xc, y: top + 0.004 });
  for (let k = 0; k < 6; k++)
    b.box(0.05, 0.012, 1.05, shade(color, 0.92), {
      x: xc - len / 2 + 0.2 + (k * (len - 0.4)) / 5,
      y: top + 0.012,
    });
  for (const fx of [-len * 0.25, len * 0.25]) {
    b.cyl(0.25, 0.25, 0.03, 0x1f2329, { x: xc + fx, y: top + 0.016 }, 10);
    b.cyl(0.27, 0.27, 0.02, shade(color, 0.85), { x: xc + fx, y: top + 0.014 }, 10);
    for (let k = 0; k < 3; k++)
      b.box(0.48, 0.012, 0.035, 0x9aa3ad, { x: xc + fx, y: top + 0.033, ry: (k * Math.PI) / 3 });
  }
  for (const z of [-1, 1])
    for (let k = 0; k < 7; k++)
      b.box(0.05, 0.12, 0.01, 0x3a3f47, {
        x: xc - len / 2 + 0.2 + (k * (len - 0.4)) / 6,
        y: 3.22,
        z: z * 0.705,
      });
}

/** A flat four-pointed star facing +z (the night train). */
function starGeometry(r: number, inner: number): BufferGeometry {
  const s = new Shape();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 2;
    const rr = k % 2 ? inner : r;
    if (k === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  s.closePath();
  return new ShapeGeometry(s);
}

/** A flat crescent moon facing +z. */
function moonGeometry(r: number): BufferGeometry {
  const s = new Shape();
  s.absarc(0, 0, r, Math.PI * 0.25, Math.PI * 1.75, false);
  s.absarc(r * 0.45, 0, r * 0.82, Math.PI * 1.62, Math.PI * 0.38, true);
  s.closePath();
  return new ShapeGeometry(s, 10);
}

/** A door leaf for far away: the leaf and its dark window, no glass. */
function farLeaf(color: number): BufferGeometry {
  const b = new GeoBuilder();
  b.box(LEAF_W, LEAF_H, LEAF_T, color, { z: -LEAF_T / 2 });
  b.box(0.38, 1.0, 0.004, 0x1e3346, { y: 0.305, z: 0.002 });
  return indexed(b.build()!);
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
    return indexed(b.build()!);
  }
  for (const z of [-1, 1]) {
    const zf = z * 0.9;
    // Side frame: a beam over the springs, dipping in the middle.
    b.box(2.0, 0.12, 0.12, frame, { y: 0.56, z: zf });
    b.box(0.7, 0.16, 0.12, frame, { y: 0.44, z: zf });
    for (const x of [-AXLE_X, AXLE_X]) {
      // Axle box with its cover, and the coil spring above it.
      b.box(0.26, 0.2, 0.14, 0x30353d, { x, y: WHEEL_R, z: zf });
      b.cyl(0.075, 0.075, 0.05, 0xb8c0c8, { x, y: WHEEL_R, z: z * 0.985, rx: Math.PI / 2 }, 10);
      // Three coils touching each other, the axle box under them and the frame over them.
      for (let k = 0; k < 3; k++)
        b.torus(0.06, 0.024, 0x8b939c, { x, y: 0.42 + k * 0.04, z: zf, rx: Math.PI / 2 }, Math.PI * 2, 3, 6);
      // Brake unit beside the wheel.
      b.box(0.14, 0.16, 0.1, 0x262a30, { x: x * 0.55, y: 0.3, z: z * 0.78 });
    }
    // Yellow damper between the frame and the body, and the air spring.
    b.rod(new Vector3(-0.2, 0.4, z * 1.0), new Vector3(0.16, 0.55, z * 1.0), 0.05, 0xf2b52a);
    b.cyl(0.15, 0.17, 0.09, 0x1c1e22, { y: 0.585, z: z * 0.78 }, 10);
  }
  b.box(0.3, 0.14, 1.75, frame, { y: 0.5 });
  return indexed(b.build()!);
}

/** A wheelset: the axle and two disc wheels with flanges and hubs, turning about z. */
function wheelsetGeometry(simple = false): BufferGeometry {
  const b = new GeoBuilder();
  if (simple) {
    for (const z of [-1, 1]) b.cyl(WHEEL_R, WHEEL_R, 0.12, 0x5a616b, { z: z * GAUGE_Z, rx: Math.PI / 2 }, 8);
    // The axle on into the axle boxes.
    b.cyl(0.05, 0.05, 1.84, 0x5a616b, { rx: Math.PI / 2 }, 5);
    return indexed(b.build()!);
  }
  // The axle runs on into the axle boxes outside the wheels.
  b.cyl(0.06, 0.06, 1.84, 0x5a616b, { rx: Math.PI / 2 }, 6);
  const R = WHEEL_R;
  // One wheel at the origin, its flange towards -z (the inside of the track): steel tyre and dark disc.
  const one = new GeoBuilder();
  one.add(
    turned(
      [
        [R - 0.06, -0.072],
        [R + 0.03, -0.072],
        [R + 0.03, -0.048],
        [R, -0.048],
        [R, 0.052],
        [R - 0.065, 0.052],
      ],
      14,
    ),
    0x8b9199,
  );
  one.add(
    turned(
      [
        [R - 0.064, 0.054],
        [0.08, 0.06],
      ],
      12,
    ),
    0x3b4048,
  );
  // The inner face too (seen across the track from the other side).
  one.add(
    turned(
      [
        [0.08, -0.064],
        [R - 0.06, -0.072],
      ],
      10,
    ),
    0x3b4048,
  );
  one.cyl(0.08, 0.08, 0.14, 0xaab2bb, { rx: Math.PI / 2 }, 6);
  // Bolts round the hub show the wheel turning.
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    one.box(0.04, 0.04, 0.13, 0xc6cdd4, { x: Math.cos(a) * 0.15, y: Math.sin(a) * 0.15, rz: a });
  }
  const g = one.build()!;
  for (const z of [-1, 1]) {
    const w = g.clone();
    if (z < 0) b.addPainted(mirrored(w, 'z'), new Matrix4().makeTranslation(0, 0, -GAUGE_Z));
    else b.addPainted(w, new Matrix4().makeTranslation(0, 0, GAUGE_Z));
  }
  g.dispose();
  return indexed(b.build()!);
}

export { NEW_TRAIN };
/** Every electric train has its detailed design. */
export const usesNewModel = (set: MetroSet): boolean => NEW_TRAIN.on && set.kind === 'metro';
