/*
 * The detailed steam train (a design proposal, shown only with `?vlak=novy`):
 * the pattern for every steam train of the game, made first for the green
 * one. Everything a steam train does stays as it is (smoke on every beat,
 * the whistle's steam, hissing cylinders, the doors of the coaches); the
 * model is new: a boiler with brass bands and rivets, a smokebox with its
 * round door, a flared chimney, brass dome and whistle, handrails, a cab
 * with round front windows, the driver and a glowing firebox, cylinders and
 * slide bars, spoked driving wheels with counterweights and the rods and
 * valve gear moving with them, a tender heaped with coal, and coaches with
 * panelled sides, a clerestory roof, benches inside and bogies that follow
 * the curves. Our own design: no real engine, livery or lettering.
 */
import type { Group, Object3D } from 'three';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  LatheGeometry,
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
  Vector2,
  Vector3,
} from 'three';
import {
  indexed,
  LodInstances,
  mirrored,
  MovingParts,
  pane,
  paneAcross,
  roundRect,
  shadowProxy,
  simpleLook,
  turned,
} from './detailKit';
import { GeoBuilder } from './kit';
import type { StickerId } from '../core/album';
import { DECAL_GEO, decalMaterial } from './decals';
import { MAT, shade } from './materials';
import { BOILER_R, COACH_DOOR_X, COACH_DOORS, SteamTrain, WHEEL_Z } from './steamTrain';
import { RAIL_TOP } from './trackView';
import { BOGIE, CAR_GAP, CAR_LENGTH, type CarView, type TrainLook, type TrainUpdate } from './train';
import { stickerSlots, type SteamSet } from './trainSets';

const L = CAR_LENGTH / 2;
const DARK = 0x24262b;
const IRON = 0x34373e;
const STEEL = 0xaab2bb;
const BRASS = 0xd9a93c;
const BEAM = 0xb8322a;
const GASKET = 0x15181d;

/** Coaches: floor (door sill), side, roof and how wide. */
const C_FLOOR = COACH_DOORS.bottom;
const C_HALF = COACH_DOORS.halfWidth;
const C_WAIST = 1.8;
const C_EAVE = 2.86;
const C_WIN = [1.95, 2.64] as const;
const C_WIN_X = [-1.35, -0.45, 0.45, 1.35] as const;
const C_WIN_W = 0.62;
const C_WHEEL_R = 0.36;
const C_AXLE_X = 0.58;
const T_WHEEL_R = 0.45;
const T_AXLES = [-1.9, 0, 1.9] as const;
const INSIDE_OUT = 34;
const INSIDE_IN = 30;
/** Each car's plain look beyond this far (back to the detailed one inside FAR_IN). */
const FAR_OUT = 32;
const FAR_IN = 28;

const tA = new Vector3();
const tB = new Vector3();
const tC = new Vector3();
const tM = new Matrix4();
const tM2 = new Matrix4();
const tM3 = new Matrix4();
const tQ = new Quaternion();
const tS = new Vector3();
const tE = new Vector3();
const tF = new Vector3();
const tG = new Vector3();
const tH = new Vector3();
const Z = new Vector3(0, 0, 1);
/** Marks a coach's doors until the train's instanced leaves exist (it is never drawn). */
const DOORS_MARK = new InstancedMesh(new BufferGeometry(), new MeshBasicMaterial(), 0);

/** Materials and parts the build sets up (made while the base class builds, so no field initialisers). */
interface Kit {
  body: MeshPhongMaterial;
  glass: MeshPhongMaterial;
  inside: MeshLambertMaterial;
  fire: MeshBasicMaterial;
}

/** One side's valve gear and rods, recomputed every frame. */
interface Gear {
  parts: MovingParts;
  drivers: InstancedMesh;
  small: InstancedMesh;
  tender: InstancedMesh | null;
  /** Their plain stand-ins far away (sharing their placements), and the rods' mesh. */
  far: InstancedMesh[];
  rods: Mesh;
  /** Main rod length, crank radius, the main (driven) wheel and where the expansion link pivots. */
  rodLen: number;
  crank: number;
  main: number;
  link: Vector2;
  ecc: number;
  /** Where the crosshead, slide bars and main rod run across (z). */
  zRod: number;
}

/**
 * A spoked wheel lying in the x-y plane, its outer face towards +z: steel
 * tyre and flange, the rim, tapered spokes, hub, a crescent counterweight
 * and (on a driving wheel) the crank boss with its pin at angle 0.
 */
function spokedWheel(
  r: number,
  color: number,
  spokes: number,
  crank: number | null,
  seg = 18,
): BufferGeometry {
  const b = new GeoBuilder();
  // Tyre with its flange towards the inside (-z), and the rim inside it.
  b.add(
    turned(
      [
        [r - 0.06, -0.06],
        [r + 0.04, -0.06],
        [r + 0.04, -0.035],
        [r, -0.035],
        [r, 0.06],
        [r - 0.06, 0.06],
      ],
      seg,
    ),
    0x7d838c,
  );
  b.add(
    turned(
      [
        [r * 0.8, -0.05],
        [r - 0.06, -0.05],
        [r - 0.06, 0.05],
        [r * 0.8, 0.05],
        [r * 0.8, -0.05],
      ],
      seg,
    ),
    color,
  );
  for (let k = 0; k < spokes; k++) {
    const a = ((k + 0.5) / spokes) * Math.PI * 2;
    b.box(r * 0.62, 0.045, 0.06, color, { x: Math.cos(a) * r * 0.5, y: Math.sin(a) * r * 0.5, rz: a });
  }
  b.cyl(r * 0.22, r * 0.24, 0.12, color, { rx: Math.PI / 2 }, 10);
  b.cyl(0.05, 0.05, 0.15, STEEL, { rx: Math.PI / 2 }, 6);
  if (crank !== null) {
    // Counterweight opposite the crank: a crescent between the spokes.
    const s = new Shape();
    s.absarc(0, 0, r * 0.8, Math.PI - 0.75, Math.PI + 0.75, false);
    s.absarc(0, 0, r * 0.32, Math.PI + 0.75, Math.PI - 0.75, true);
    const cw = new ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false, curveSegments: 5 });
    cw.translate(0, 0, -0.04);
    b.add(cw, color);
    b.cyl(0.1, 0.12, 0.07, color, { x: crank, z: 0.07, rx: Math.PI / 2 }, 8);
    b.cyl(0.05, 0.05, 0.3, STEEL, { x: crank, z: 0.14, rx: Math.PI / 2 }, 6);
  }
  return indexed(b.build()!);
}

/** A coach bogie of the old style: plate frames, axle boxes, leaf springs, end beams and brakes. */
function coachBogie(): BufferGeometry {
  const b = new GeoBuilder();
  for (const z of [-1, 1]) {
    const zf = z * 0.98;
    b.box(2.0, 0.16, 0.09, IRON, { y: 0.62, z: zf });
    b.box(1.0, 0.14, 0.09, IRON, { y: 0.45, z: zf });
    for (const sx of [-1, 1])
      b.rod(new Vector3(sx * 0.5, 0.4, zf), new Vector3(sx * 0.95, 0.6, zf), 0.07, IRON);
    for (const x of [-C_AXLE_X, C_AXLE_X]) {
      b.box(0.26, 0.28, 0.17, DARK, { x, y: C_WHEEL_R, z: zf });
      b.cyl(0.07, 0.07, 0.05, STEEL, { x, y: C_WHEEL_R, z: z * 1.08, rx: Math.PI / 2 }, 8);
      // Leaf spring over the axle box.
      for (let k = 0; k < 4; k++)
        b.box(0.66 - k * 0.12, 0.028, 0.1, 0x55595f, { x, y: 0.54 + k * 0.032, z: zf });
      // Brake block on the wheel.
      b.box(0.08, 0.2, 0.08, 0x2a2b30, { x: x + (x > 0 ? 0.36 : -0.36), y: 0.3, z: z * 0.72 });
    }
  }
  // End beams and the bolster across.
  for (const sx of [-1, 1]) b.box(0.1, 0.16, 2.06, IRON, { x: sx * 1.0, y: 0.6 });
  b.box(0.3, 0.18, 1.9, IRON, { y: 0.6 });
  return indexed(b.build()!);
}

/** A coach's bogie far away: side frames, bolster, axles and plain wheels in one. */
function farCoachBogie(): BufferGeometry {
  const b = new GeoBuilder();
  for (const z of [-1, 1]) {
    b.box(2.0, 0.24, 0.1, IRON, { y: 0.56, z: z * 0.98 });
    for (const x of [-C_AXLE_X, C_AXLE_X])
      b.cyl(C_WHEEL_R, C_WHEEL_R, 0.1, 0x4a4e55, { x, y: C_WHEEL_R, z: z * WHEEL_Z, rx: Math.PI / 2 }, 8);
  }
  for (const x of [-C_AXLE_X, C_AXLE_X]) {
    b.cyl(0.06, 0.06, 2.0, IRON, { x, y: C_WHEEL_R, rx: Math.PI / 2 }, 5);
    for (const z of [-1, 1]) b.box(0.26, 0.28, 0.17, DARK, { x, y: C_WHEEL_R, z: z * 0.98 });
  }
  b.box(0.3, 0.18, 1.9, IRON, { y: 0.6 });
  // The pivot up to the coach's underframe.
  b.box(0.4, 0.3, 0.6, IRON, { y: 0.8 });
  return indexed(b.build()!);
}

/** A wheel far away: its steel tyre and a plain disc in the wheel colour (outer face +z). */
function farWheel(r: number, color: number): BufferGeometry {
  const b = new GeoBuilder();
  b.cyl(r, r, 0.12, STEEL, { z: -0.01, rx: Math.PI / 2 }, 12);
  b.cyl(r - 0.07, r - 0.07, 0.124, color, { z: -0.01, rx: Math.PI / 2 }, 12);
  return indexed(b.build()!);
}

/** A coach's wheelset: two small disc wheels with flanges on their axle. */
function coachWheels(): BufferGeometry {
  const b = new GeoBuilder();
  const r = C_WHEEL_R;
  b.cyl(0.06, 0.06, 1.5, IRON, { rx: Math.PI / 2 }, 6);
  for (const z of [-1, 1]) {
    const w = new GeoBuilder();
    w.add(
      turned(
        [
          [r - 0.05, -0.07],
          [r + 0.035, -0.07],
          [r + 0.035, -0.045],
          [r, -0.045],
          [r, 0.05],
          [r - 0.05, 0.05],
          [0.07, 0.055],
        ],
        12,
      ),
      0x4a4e55,
    );
    w.cyl(0.07, 0.07, 0.12, STEEL, { rx: Math.PI / 2 }, 6);
    const g = w.build()!;
    if (z < 0) b.addPainted(mirrored(g, 'z'), new Matrix4().makeTranslation(0, 0, -WHEEL_Z));
    else b.addPainted(g, new Matrix4().makeTranslation(0, 0, WHEEL_Z));
  }
  return indexed(b.build()!);
}

/** A lathe-turned part (chimney, dome, whistle): profile points (radius, height). */
function lathe(pts: readonly [number, number][], seg = 18): BufferGeometry {
  return new LatheGeometry(
    pts.map(([r, y]) => new Vector2(r, y)),
    seg,
  );
}

/** A pane of glass across a coach's end at `x`, facing along the train (`facing`). */
function paneEnd(
  x: number,
  z0: number,
  z1: number,
  y0: number,
  y1: number,
  facing: number,
): BufferGeometry | null {
  const g = pane(z0, z1, y0, y1, 0, 1, 0x1e3346, 0x7fa7c4);
  if (!g) return null;
  // The pane is drawn in the x-y plane facing +z; turned to face along x.
  g.applyMatrix4(new Matrix4().makeRotationY((facing * Math.PI) / 2).setPosition(x, 0, 0));
  if (facing < 0) {
    // Turning by -90 degrees puts z0..z1 the other way round: mirror it back across the car.
    return mirrored(g, 'z');
  }
  return g;
}

/** The detailed steam train. */
export class DetailedSteam extends SteamTrain {
  declare private kit: Kit;
  declare private gear: Gear;
  /**
   * Coach door leaves in pairs: the left leaf of each pair, the right one (mirrored), their glass;
   * each in its near or far look by its coach's distance.
   */
  declare private leaves: LodInstances;
  declare private leavesR: LodInstances;
  declare private leafGlass: InstancedMesh;
  declare private bogies: LodInstances;
  declare private bogieWheels: LodInstances;
  declare private insides: { mesh: Mesh; car: number; shown: boolean }[];
  /** Each car's detailed parts and their plain stand-ins far away (or on a weak device). */
  declare private lods: { car: number; near: Object3D[]; far: Object3D[] }[];
  /** Whether each car is drawn in its near look now. */
  declare private carNear: boolean[];
  declare private cam: Vector3;

  constructor(set: SteamSet, look: TrainLook = {}) {
    super(set, look);
    const kit = this.mats();
    // Today's wheels and rods give way to the new running gear.
    for (const m of [this.wheels, this.rods]) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    this.buildGear(kit);
    // Coach doors with windows, bogies and their wheels: instanced for the whole train.
    const coaches = this.cars.filter((c) => c.doors !== null).length;
    // Two leaves to a doorway (like today's coaches), handles where they meet.
    const leaf = this.leafGeometry();
    const right = indexed(mirrored(leaf.body.clone(), 'x'));
    this.owned.push(right);
    const farLeaf = this.farLeafGeometry();
    this.leaves = this.lodInstanced(leaf.body, farLeaf, kit.body, coaches * 4);
    this.leavesR = this.lodInstanced(right, farLeaf, kit.body, coaches * 4);
    this.leafGlass = this.instanced(leaf.glass, kit.glass, coaches * 8);
    for (const c of this.cars) if (c.doors) c.doors = this.leaves.near;
    const bg = coachBogie();
    const bw = coachWheels();
    const bf = farCoachBogie();
    this.owned.push(bg, bw, bf);
    this.bogies = this.lodInstanced(bg, bf, kit.body, coaches * 2);
    this.bogieWheels = this.lodInstanced(bw, null, kit.body, coaches * 4);
    this.cam = new Vector3(Infinity, 0, 0);
    this.animateWheels();
    this.setDoors(0, 0);
  }

  /** The materials, made the first time the build needs them. */
  private mats(): Kit {
    if (this.kit) return this.kit;
    const kit: Kit = {
      body: new MeshPhongMaterial({ vertexColors: true, specular: 0x2a2a2a, shininess: 30 }),
      glass: new MeshPhongMaterial({
        vertexColors: true,
        side: DoubleSide,
        transparent: true,
        opacity: this.steam.express ? 0.72 : 0.42,
        depthWrite: false,
        specular: 0xdfefff,
        shininess: 90,
        emissive: 0xffd98a,
        emissiveIntensity: 0,
      }),
      inside: new MeshLambertMaterial({ vertexColors: true, emissive: 0x8c7a5c, emissiveIntensity: 0 }),
      fire: new MeshBasicMaterial({ color: 0xff8a2a }),
    };
    this.owned.push(kit.body, kit.glass, kit.inside, kit.fire);
    this.kit = kit;
    this.insides = [];
    this.lods = [];
    this.carNear = [];
    return kit;
  }

  private lodInstanced(
    near: BufferGeometry,
    far: BufferGeometry | null,
    mat: MeshPhongMaterial,
    n: number,
  ): LodInstances {
    const l = new LodInstances(near, far, mat, n);
    this.group.add(l.near, l.far);
    return l;
  }

  /**
   * A car's plain look for far away: its body in simple shapes (`far`) and its windows (`win`, lit
   * at night like today's); shown instead of the detailed `near` parts (see animate).
   */
  private addFar(g: Group, near: Object3D[], far: GeoBuilder, win: GeoBuilder | null): void {
    const show: Object3D[] = [];
    const fb = new Mesh(indexed(far.build()!), this.mats().body);
    this.watch(fb);
    show.push(fb);
    const wg = win?.build();
    if (wg) show.push(new Mesh(wg, this.windowMat));
    for (const m of show) {
      m.visible = false;
      g.add(m);
    }
    this.lods.push({ car: this.cars.length, near, far: show });
  }

  /** A coach door leaf far away: a plain leaf with its dark window, a hair proud of the body. */
  private farLeafGeometry(): BufferGeometry {
    const w = COACH_DOORS.leafW;
    const h = COACH_DOORS.leafH;
    const b = new GeoBuilder();
    b.box(w - 0.004, h - 0.004, 0.05, this.steam.coachLower, { z: -0.019 });
    b.box(w - 0.16, 0.6, 0.003, 0x1e3346, { y: h / 2 - 0.42, z: 0.0075 });
    const g = indexed(b.build()!);
    this.owned.push(g);
    return g;
  }

  /** Coach windows: blue-grey glass, or warm lit glass on the Christmas express. */
  private paneTint(): [number, number] {
    return this.steam.express ? [0xc0792c, 0xffd98e] : [0x1e3346, 0x7fa7c4];
  }

  private instanced(geo: BufferGeometry, mat: MeshPhongMaterial, n: number): InstancedMesh {
    const m = new InstancedMesh(geo, mat, Math.max(1, n));
    m.count = n;
    m.frustumCulled = false;
    m.raycast = () => undefined;
    this.group.add(m);
    return m;
  }

  private addInside(g: Group, geo: BufferGeometry | null): void {
    if (!geo) return;
    const m = new Mesh(geo, this.mats().inside);
    g.add(m);
    this.insides.push({ mesh: m, car: this.cars.length, shown: true });
  }

  private watch(mesh: Mesh): void {
    mesh.onBeforeRender = ((
      _r: unknown,
      _s: unknown,
      cam: { isPerspectiveCamera?: boolean; position: Vector3 },
    ) => {
      if (cam.isPerspectiveCamera && this.cam) this.cam.copy(cam.position);
    }) as unknown as Mesh['onBeforeRender'];
  }

  // ---------- the engine ----------

  protected override buildLoco(g: Group): CarView {
    const kit = this.mats();
    const s = this.steam;
    const lo = this.loco;
    const R = lo.driverR;
    const deck = lo.deck;
    const by = lo.boilerY;
    const top = by + BOILER_R;
    const b = new GeoBuilder();
    const glass = new GeoBuilder();
    const inside = new GeoBuilder();
    const fire = new GeoBuilder();
    const cabFront = -1.28;
    // A tank engine (no tender) carries its coal in a bunker behind a shorter cab.
    const tank = !s.tender;
    const cabBack = tank ? -L + 0.74 : -L + 0.12;
    const smokeX0 = 1.86;
    const smokeX1 = L - 0.28;

    // Frames, the running board with its valance and the buffer beam with buffers and coupling.
    for (const z of [-1, 1])
      b.box(CAR_LENGTH - 0.5, deck - 0.55, 0.08, DARK, { x: 0.05, y: (deck + 0.45) / 2 + 0.05, z: z * 0.55 });
    b.box(L - 0.05 - cabFront, 0.06, 2.3, DARK, { x: (L - 0.05 + cabFront) / 2, y: deck - 0.03 });
    for (const z of [-1, 1]) {
      b.box(L - 0.05 - cabFront, 0.16, 0.04, DARK, {
        x: (L - 0.05 + cabFront) / 2,
        y: deck - 0.12,
        z: z * 1.15,
      });
      b.box(L - 0.05 - cabFront - 0.006, 0.025, 0.045, s.trim, {
        x: (L - 0.05 + cabFront) / 2,
        y: deck - 0.14,
        z: z * 1.155,
      });
    }
    b.box(0.18, 0.44, 2.36, BEAM, { x: L - 0.12, y: deck - 0.3 });
    for (const z of [-0.8, 0.8]) {
      b.cyl(0.075, 0.075, 0.32, IRON, { x: L + 0.1, y: deck - 0.32, z, rz: Math.PI / 2 }, 8);
      b.cyl(0.18, 0.18, 0.05, STEEL, { x: L + 0.28, y: deck - 0.32, z, rz: Math.PI / 2 }, 14);
    }
    b.box(0.16, 0.08, 0.08, IRON, { x: L + 0.02, y: deck - 0.34 });
    b.torus(0.07, 0.018, IRON, { x: L + 0.1, y: deck - 0.38, ry: Math.PI / 2 }, Math.PI * 2, 4, 10);
    // Front steps and the smokebox saddle.
    for (const z of [-1, 1]) {
      b.box(0.3, 0.03, 0.24, IRON, { x: L - 0.35, y: deck - 0.62, z: z * 1.0 });
      b.box(0.03, 0.58, 0.2, IRON, { x: L - 0.36, y: deck - 0.33, z: z * 1.0 });
    }
    b.box(0.8, 0.5, 1.0, DARK, { x: (smokeX0 + smokeX1) / 2, y: by - 0.75 });

    // Cylinders in their lagging with brass bands, the valve chests above, slide bars behind.
    const cx = lo.crossheadX - 0.2;
    const zc = 1.12;
    for (const z of [-1, 1]) {
      b.cyl(0.3, 0.3, 0.84, s.boiler, { x: cx, y: lo.cylinderY, z: z * zc, rz: Math.PI / 2 }, 18);
      for (const dx of [-0.43, 0.43])
        b.cyl(0.32, 0.32, 0.05, STEEL, { x: cx + dx, y: lo.cylinderY, z: z * zc, rz: Math.PI / 2 }, 18);
      b.cyl(0.31, 0.31, 0.04, s.trim, { x: cx, y: lo.cylinderY, z: z * zc, rz: Math.PI / 2 }, 18);
      b.cyl(
        0.17,
        0.17,
        0.7,
        s.boiler,
        { x: cx + 0.05, y: lo.cylinderY + 0.42, z: z * (zc - 0.12), rz: Math.PI / 2 },
        12,
      );
      b.cyl(0.06, 0.06, 0.2, STEEL, { x: cx + 0.47, y: lo.cylinderY, z: z * zc, rz: Math.PI / 2 }, 8);
      // Slide bars from the cylinder back to the motion plate.
      const bx0 = cx - 0.42;
      const bx1 = bx0 - R * 0.96 - 0.3;
      for (const dy of [-0.11, 0.11])
        b.box(bx0 - bx1, 0.035, 0.05, STEEL, { x: (bx0 + bx1) / 2, y: lo.cylinderY + dy, z: z * zc });
      // The motion plate: from the slide bars up to the running board, between the coupling rod
      // (z 0.98) and the main rod (z 1.12).
      const mp0 = lo.cylinderY - 0.13;
      const mp1 = deck - 0.055;
      b.box(0.08, mp1 - mp0, 0.065, DARK, { x: bx1, y: (mp0 + mp1) / 2, z: z * 1.0625 });
      // Drain cocks.
      b.box(0.05, 0.12, 0.05, BRASS, { x: cx + 0.3, y: lo.cylinderY - 0.33, z: z * zc });
    }

    // The firebox behind the barrel: a round top that carries the boiler on, straight sides down to
    // the running board, a brass flange where the barrel meets it, rivets and the lining of the cab.
    const fireX1 = -0.3;
    const FR = BOILER_R + 0.03;
    {
      const sec = (r: number) => {
        const sh = new Shape();
        sh.moveTo(-r, deck);
        sh.lineTo(-r, by);
        sh.absarc(0, by, r, Math.PI, 0, true);
        sh.lineTo(r, deck);
        sh.closePath();
        return sh;
      };
      const along = (g: ExtrudeGeometry, x0: number) =>
        g.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2).setPosition(x0, 0, 0));
      const fb = new ExtrudeGeometry(sec(FR), {
        depth: fireX1 - cabFront,
        bevelEnabled: false,
        curveSegments: 14,
      });
      b.add(along(fb, cabFront), s.boiler);
      // The flange is only a narrow brass lip round the edge (the front wall under the barrel stays
      // green), a hair proud of the firebox's front so the two never share a plane.
      const lip = (ro: number, ri: number) => {
        const sh = new Shape();
        const y0 = deck + 0.003;
        sh.moveTo(-ro, y0);
        sh.lineTo(-ro, by);
        sh.absarc(0, by, ro, Math.PI, 0, true);
        sh.lineTo(ro, y0);
        sh.lineTo(ri, y0);
        sh.lineTo(ri, by);
        sh.absarc(0, by, ri, 0, Math.PI, false);
        sh.lineTo(-ri, y0);
        sh.closePath();
        return sh;
      };
      const fl = new ExtrudeGeometry(lip(FR + 0.03, FR - 0.012), {
        depth: 0.075,
        bevelEnabled: false,
        curveSegments: 14,
      });
      b.add(along(fl, fireX1 - 0.07), s.trim);
      // Rivets along the flange and the bottom edges, washout plugs on the shoulders.
      for (let k = 0; k <= 16; k++) {
        const a = (k / 16) * Math.PI;
        b.box(0.03, 0.03, 0.03, shade(s.boiler, 1.5), {
          x: fireX1 - 0.12,
          y: by + Math.sin(a) * (FR + 0.01),
          z: Math.cos(a) * (FR + 0.01),
        });
      }
      for (const z of [-1, 1]) {
        for (let x = cabFront + 0.1; x < fireX1 - 0.1; x += 0.13)
          b.box(0.03, 0.03, 0.03, shade(s.boiler, 1.5), { x, y: deck + 0.08, z: z * (FR + 0.01) });
        for (let k = 0; k < 3; k++)
          b.cyl(
            0.035,
            0.035,
            0.04,
            BRASS,
            {
              x: cabFront + 0.22 + k * 0.26,
              y: by + Math.sin(0.85) * (FR + 0.01),
              z: z * Math.cos(0.85) * (FR + 0.01),
              rx: (z * Math.PI) / 2 - z * 0.85,
            },
            6,
          );
        // Lining: a gold panel on each side, like the cab's.
        const zz = z * (FR + 0.004);
        const lx0 = cabFront + 0.08;
        const lx1 = fireX1 - 0.16;
        b.box(lx1 - lx0, 0.025, 0.01, s.trim, { x: (lx0 + lx1) / 2, y: deck + 0.18, z: zz });
        b.box(lx1 - lx0, 0.025, 0.01, s.trim, { x: (lx0 + lx1) / 2, y: by - 0.05, z: zz });
        for (const x of [lx0, lx1])
          b.box(0.025, by - deck - 0.23, 0.01, s.trim, { x, y: (by + deck + 0.13) / 2, z: zz });
      }
    }
    // The barrel with brass bands and handrails; the smokebox with rivets and its round door.
    const boilerX0 = fireX1;
    b.cyl(
      BOILER_R,
      BOILER_R,
      smokeX0 - boilerX0,
      s.boiler,
      { x: (smokeX0 + boilerX0) / 2, y: by, rz: Math.PI / 2 },
      28,
    );
    for (const bx of [0.3, 1.25])
      b.cyl(BOILER_R + 0.022, BOILER_R + 0.022, 0.07, s.trim, { x: bx, y: by, rz: Math.PI / 2 }, 28);
    b.cyl(
      BOILER_R + 0.045,
      BOILER_R + 0.045,
      smokeX1 - smokeX0,
      s.smokebox,
      { x: (smokeX0 + smokeX1) / 2, y: by, rz: Math.PI / 2 },
      28,
    );
    b.cyl(
      BOILER_R + 0.07,
      BOILER_R + 0.07,
      0.06,
      shade(s.smokebox, 1.3),
      { x: smokeX1 - 0.02, y: by, rz: Math.PI / 2 },
      28,
    );
    for (const rx of [smokeX0 + 0.06, smokeX1 - 0.1])
      for (let k = 0; k < 22; k++) {
        const a = (k / 22) * Math.PI * 2;
        b.box(0.035, 0.035, 0.035, shade(s.smokebox, 1.6), {
          x: rx,
          y: by + Math.sin(a) * (BOILER_R + 0.05),
          z: Math.cos(a) * (BOILER_R + 0.05),
        });
      }
    {
      // The smokebox door: a shallow dome, its ring, two hinge straps and the dart handle.
      const door = new LatheGeometry(
        [
          new Vector2(0.72, 0),
          new Vector2(0.7, 0.05),
          new Vector2(0.58, 0.1),
          new Vector2(0.36, 0.14),
          new Vector2(0, 0.155),
        ],
        24,
      );
      door.applyMatrix4(new Matrix4().makeRotationZ(-Math.PI / 2).setPosition(smokeX1 + 0.01, by, 0));
      b.add(door, shade(s.smokebox, 1.15));
      for (const dy of [-0.28, 0.28]) b.box(0.03, 0.06, 0.9, 0x8b939c, { x: smokeX1 + 0.14, y: by + dy });
      b.cyl(0.06, 0.06, 0.1, STEEL, { x: smokeX1 + 0.2, y: by, rz: Math.PI / 2 }, 10);
      b.box(0.03, 0.04, 0.32, STEEL, { x: smokeX1 + 0.25, y: by, rx: 0.6 });
    }
    for (const z of [-1, 1]) {
      const hr = z * (BOILER_R + 0.1);
      b.box(smokeX1 - boilerX0 - 0.3, 0.025, 0.025, STEEL, {
        x: (smokeX1 + boilerX0) / 2,
        y: by + 0.36,
        z: hr,
      });
      for (let hx = boilerX0 + 0.25; hx < smokeX1 - 0.2; hx += 0.62)
        b.box(0.025, 0.025, 0.1, STEEL, { x: hx, y: by + 0.36, z: z * (BOILER_R + 0.05) });
      // Clack valve and its pipe.
      b.cyl(0.07, 0.07, 0.12, BRASS, { x: 0.95, y: by + 0.55, z: z * 0.5, rx: z * 0.6 }, 8);
    }

    // Chimney, dome, sand box, safety valves and the whistle in front of the cab.
    {
      // The chimney, each set's own shape; the express's is a mesh apart (it grows out of the boiler).
      const chim = s.express ? new GeoBuilder() : b;
      const base = s.express ? 0 : top - 0.08;
      const ox = s.express ? 0 : lo.chimney.x;
      const put = (pts: readonly [number, number][], y: number, color: number) => {
        const g = lathe(pts);
        g.translate(ox, base + y, 0);
        chim.add(g, color);
      };
      // [body, its rim or cap (from `at` up), the dark mouth: radius and height]
      const shapes: Record<
        SteamSet['chimney'],
        { body: [number, number][]; rim: [number, number][]; at: number; mouth: [number, number] }
      > = {
        stack: {
          body: [
            [0.42, 0],
            [0.33, 0.06],
            [0.26, 0.2],
            [0.24, 0.57],
            [0.27, 0.8],
            [0.27, 0.84],
          ],
          rim: [
            [0.27, 0],
            [0.36, 0.08],
            [0.37, 0.18],
            [0.33, 0.23],
            [0.24, 0.23],
            [0.22, 0.2],
          ],
          at: 0.84,
          mouth: [0.235, 1.05],
        },
        balloon: {
          body: [
            [0.42, 0],
            [0.31, 0.06],
            [0.22, 0.2],
            [0.22, 0.44],
            [0.3, 0.54],
            [0.58, 0.88],
            [0.62, 0.94],
          ],
          rim: [
            [0.62, 0],
            [0.66, 0.03],
            [0.66, 0.12],
            [0.6, 0.14],
            [0.55, 0.12],
          ],
          at: 0.94,
          mouth: [0.565, 1.065],
        },
        capped: {
          body: [
            [0.45, 0],
            [0.37, 0.06],
            [0.31, 0.16],
            [0.3, 0.44],
          ],
          rim: [
            [0.3, 0],
            [0.42, 0.04],
            [0.43, 0.13],
            [0.38, 0.17],
            [0.27, 0.17],
            [0.25, 0.15],
          ],
          at: 0.44,
          mouth: [0.263, 0.595],
        },
        bell: {
          body: [
            [0.43, 0],
            [0.32, 0.06],
            [0.26, 0.18],
            [0.27, 0.42],
            [0.34, 0.64],
            [0.43, 0.8],
          ],
          rim: [
            [0.43, 0],
            [0.47, 0.03],
            [0.47, 0.1],
            [0.42, 0.12],
            [0.38, 0.1],
          ],
          at: 0.8,
          mouth: [0.392, 0.905],
        },
      };
      const sh = shapes[s.chimney];
      put(sh.body, 0, s.smokebox);
      put(sh.rim, sh.at, s.trim);
      chim.cyl(sh.mouth[0], sh.mouth[0], 0.012, 0x111214, { x: ox, y: base + sh.mouth[1] }, 16);
      if (s.express) {
        const cm = new Mesh(indexed(chim.build()!), kit.body);
        cm.position.set(lo.chimney.x, top - 0.08, 0);
        this.chimneyMesh = cm;
        g.add(cm);
      }
      const dome = lathe([
        [0.45, 0],
        [0.36, 0.06],
        [0.33, 0.2],
        [0.32, 0.32],
        [0.28, 0.43],
        [0.17, 0.5],
        [0, 0.53],
      ]);
      dome.translate(0.75, top - 0.08, 0);
      b.add(dome, s.trim);
      const sand = lathe([
        [0.36, 0],
        [0.27, 0.06],
        [0.25, 0.22],
        [0.2, 0.3],
        [0, 0.32],
      ]);
      sand.translate(0.02, top - 0.06, 0);
      b.add(sand, s.boiler);
      for (const z of [-0.12, 0.12]) b.cyl(0.05, 0.06, 0.22, BRASS, { x: -0.72, y: top + 0.08, z }, 8);
      b.cyl(0.035, 0.035, 0.32, STEEL, { x: lo.whistle.x, y: top + 0.14 }, 6);
      const wh = lathe(
        [
          [0, 0],
          [0.07, 0],
          [0.09, 0.05],
          [0.09, 0.22],
          [0.11, 0.26],
          [0.03, 0.3],
          [0, 0.3],
        ],
        12,
      );
      wh.translate(lo.whistle.x, top + 0.28, 0);
      b.add(wh, BRASS);
    }

    // The cab: side sheets with their cut-outs, front plate with round windows, arched roof.
    const cabH = 1.95;
    const cabTop = deck + cabH;
    const cabLen = cabFront - cabBack;
    {
      const side = new Shape();
      side.moveTo(cabBack, deck);
      side.lineTo(cabFront, deck);
      side.lineTo(cabFront, cabTop);
      side.lineTo(cabBack + 0.25, cabTop);
      side.lineTo(cabBack + 0.25, deck + 1.0);
      side.quadraticCurveTo(cabBack + 0.25, deck + 0.85, cabBack + 0.1, deck + 0.85);
      side.lineTo(cabBack, deck + 0.85);
      side.closePath();
      const win = new Path();
      roundRect(win, cabFront - 0.72, deck + 1.05, cabFront - 0.12, deck + 1.7, 0.1);
      side.holes.push(win);
      const sg = new ExtrudeGeometry(side, { depth: 0.05, bevelEnabled: false, curveSegments: 4 });
      sg.translate(0, 0, 1.12);
      b.add(sg.clone(), s.cab);
      b.add(mirrored(sg, 'z'), s.cab);
      for (const z of [-1, 1]) {
        glass.addPainted(pane(cabFront - 0.7, cabFront - 0.14, deck + 1.07, deck + 1.68, z * 1.135, z));
        // Lining on the cab side and its handrail.
        b.box(cabLen - 0.32, 0.03, 0.01, s.trim, {
          x: (cabFront + cabBack + 0.25) / 2,
          y: deck + 0.72,
          z: z * 1.176,
        });
        b.box(0.03, 0.9, 0.03, STEEL, { x: cabBack + 0.18, y: deck + 0.45, z: z * 1.2 });
        for (const y of [deck + 0.1, deck + 0.8])
          b.box(0.02, 0.02, 0.05, STEEL, { x: cabBack + 0.18, y, z: z * 1.185 });
      }
      // Front plate: round windows either side of the boiler.
      const front = new Shape();
      front.moveTo(-1.15, deck + 0.008);
      front.lineTo(1.15, deck + 0.008);
      front.lineTo(1.15, cabTop);
      front.lineTo(-1.15, cabTop);
      front.closePath();
      const holes: Vector2[] = [];
      for (const z of [-0.72, 0.72]) {
        const h = new Path();
        h.absarc(z, deck + 1.45, 0.2, 0, Math.PI * 2, true);
        front.holes.push(h);
        holes.push(new Vector2(z, deck + 1.45));
      }
      const fg = new ExtrudeGeometry(front, { depth: 0.05, bevelEnabled: false, curveSegments: 12 });
      // Shape (z across, y up) facing forward.
      fg.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2).setPosition(cabFront - 0.025, 0, 0));
      b.add(fg, s.cab);
      for (const hc of holes) {
        b.torus(
          0.21,
          0.025,
          BRASS,
          { x: cabFront + 0.03, y: hc.y, z: hc.x, ry: Math.PI / 2 },
          Math.PI * 2,
          6,
          16,
        );
        const gl = new ShapeGeometry(
          (() => {
            const c = new Shape();
            c.absarc(0, 0, 0.2, 0, Math.PI * 2, false);
            return c;
          })(),
          12,
        );
        // (Inside the plate, behind the firebox's back face where they cross.)
        gl.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2).setPosition(cabFront - 0.012, hc.y, hc.x));
        const t = gl.toNonIndexed();
        gl.dispose();
        const cols = new Float32Array(t.attributes.position!.count * 3);
        const c = new Color(0x6f95b0);
        for (let i = 0; i < cols.length; i += 3) cols.set([c.r, c.g, c.b], i);
        t.setAttribute('color', new Float32BufferAttribute(cols, 3));
        glass.addPainted(t);
      }
      // Arched roof with overhangs and a vent.
      const roof = new Shape();
      const rw = 1.3;
      roof.moveTo(-rw, 0);
      roof.quadraticCurveTo(0, 0.42, rw, 0);
      roof.lineTo(rw, 0.06);
      roof.quadraticCurveTo(0, 0.48, -rw, 0.06);
      roof.closePath();
      const rg = new ExtrudeGeometry(roof, { depth: cabLen + 0.35, bevelEnabled: false, curveSegments: 10 });
      rg.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2).setPosition(cabBack - 0.15, cabTop - 0.05, 0));
      b.add(rg, s.roof);
      // The vent sits on the ridge of the roof (outer arch peaks 0.27 above the roof's base).
      b.box(0.5, 0.07, 0.4, shade(s.roof, 1.4), {
        x: (cabFront + cabBack) / 2,
        y: cabTop - 0.05 + 0.27 + 0.02,
      });
      // Cab floor and the back of the firebox with gauges; the fire glows through its door.
      inside.box(cabLen - 0.004, 0.04, 2.2, 0x5a4a3a, { x: (cabFront + cabBack) / 2, y: deck + 0.023 });
      inside.box(0.06, 1.3, 1.5, shade(s.boiler, 0.7), { x: cabFront - 0.05, y: deck + 0.652 });
      for (const z of [-0.35, 0, 0.35])
        inside.cyl(
          0.07,
          0.07,
          0.03,
          0xe8e2d0,
          { x: cabFront - 0.09, y: deck + 1.15, z, rz: Math.PI / 2 },
          10,
        );
      inside.cyl(0.03, 0.03, 0.5, BRASS, { x: cabFront - 0.15, y: deck + 0.95, z: 0.2, rz: 1.1 }, 6);
      fire.box(0.02, 0.32, 0.42, 0xffffff, { x: cabFront - 0.09, y: deck + 0.55 });
      // The driver in his cap, leaning out of the side window.
      inside.box(0.34, 0.5, 0.3, 0x2a3f6a, { x: cabFront - 0.45, y: deck + 0.95, z: 0.62 });
      // His legs, down to the cab floor.
      inside.box(0.26, 0.68, 0.24, 0x1f2d4d, { x: cabFront - 0.45, y: deck + 0.37, z: 0.62 });
      inside.sphere(0.12, 0xf2c7a5, { x: cabFront - 0.42, y: deck + 1.31, z: 0.72 }, 10, 7);
      inside.cyl(0.13, 0.135, 0.08, 0x1d2c4f, { x: cabFront - 0.42, y: deck + 1.45, z: 0.72 }, 12);
      inside.box(0.2, 0.02, 0.14, 0x15203a, { x: cabFront - 0.32, y: deck + 1.426, z: 0.72 });
      inside.box(0.03, 0.03, 0.22, BRASS, { x: cabFront - 0.33, y: deck + 1.46, z: 0.72 });
      inside.box(0.06, 0.06, 0.3, 0x2a3f6a, { x: cabFront - 0.3, y: deck + 1.05, z: 0.85, rx: 0.4 });
    }
    // Steps under the cab and brake blocks behind the driving wheels.
    for (const z of [-1, 1]) {
      for (const sy of [deck - 0.35, deck - 0.7])
        b.box(0.32, 0.03, 0.22, IRON, { x: cabBack + 0.25, y: sy, z: z * 1.08 });
      // The step's side plates, up to the cab.
      for (const dx of [-0.15, 0.15])
        b.box(0.02, 0.74, 0.22, IRON, { x: cabBack + 0.25 + dx, y: deck - 0.35, z: z * 1.08 });
      for (const dx of lo.driverX)
        b.box(0.08, 0.36, 0.09, DARK, { x: dx - R - 0.05, y: R * 0.75, z: z * WHEEL_Z });
      for (const sx of lo.smallX) {
        b.box(0.3, 0.22, 0.15, DARK, { x: sx, y: lo.smallR, z: z * 0.9 });
        // The horn block that holds the axle box in the frame.
        b.box(0.3, 0.2, 0.08, DARK, { x: sx, y: 0.5, z: z * 0.55 });
      }
    }
    // The driving axles across the frames, into the wheels.
    for (const dx of lo.driverX) b.cyl(0.08, 0.08, 1.5, IRON, { x: dx, y: R, rx: Math.PI / 2 }, 8);
    // The carrying axles across, through their boxes.
    for (const sx of lo.smallX) b.cyl(0.06, 0.06, 1.96, IRON, { x: sx, y: lo.smallR, rx: Math.PI / 2 }, 8);
    // Two big driving wheels: a leading bogie in front, its side frames and the bolster it turns on.
    const lead = lo.smallX.filter((x) => x > 0);
    if (lead.length > 1) {
      const x0 = Math.min(...lead);
      const x1 = Math.max(...lead);
      for (const z of [-1, 1])
        b.box(x1 - x0 + 0.5, 0.12, 0.1, DARK, { x: (x0 + x1) / 2, y: lo.smallR + 0.06, z: z * 0.9 });
      b.box(0.3, 0.12, 1.7, DARK, { x: (x0 + x1) / 2, y: 0.52 });
    }
    // The cow catcher: a grille of bars sloping from under the buffer beam down and forward to a
    // point low in front, on a frame bolted under the beam.
    if (s.cowcatcher) {
      const yt = deck - 0.53;
      const yb = 0.13;
      const topTip = new Vector3(L + 0.06, yt, 0);
      const botTip = new Vector3(L + 0.88, yb, 0);
      for (const z of [-1, 1]) {
        const topBack = new Vector3(L - 0.04, yt, z * 1.0);
        const botBack = new Vector3(L + 0.46, yb, z * 0.82);
        b.rod(topBack, topTip, 0.05, s.trim);
        b.rod(botBack, botTip, 0.045, s.trim);
        b.rod(topBack, botBack, 0.04, s.trim);
        for (let k = 1; k <= 5; k++) {
          const t = k / 6;
          b.rod(
            new Vector3().lerpVectors(topBack, topTip, t),
            new Vector3().lerpVectors(botBack, botTip, t),
            0.035,
            s.trim,
          );
        }
      }
      b.rod(topTip, botTip, 0.045, s.trim);
      // Its frame up to the beam.
      b.box(0.1, 0.06, 2.0, DARK, { x: L - 0.1, y: yt + 0.02 });
    }
    // A tank engine: water tanks along the boiler, a bunker of coal behind the cab, buffers at the back.
    if (tank) {
      const ytop = deck + 1.08;
      const x0 = cabFront + 0.03;
      const x1 = 1.5;
      const sec = new Shape();
      sec.moveTo(-0.86, deck + 0.003);
      sec.lineTo(-1.16, deck + 0.003);
      sec.lineTo(-1.16, ytop - 0.09);
      sec.quadraticCurveTo(-1.16, ytop, -1.07, ytop);
      sec.lineTo(-0.86, ytop);
      sec.closePath();
      const tk = new ExtrudeGeometry(sec, { depth: x1 - x0, bevelEnabled: false, curveSegments: 4 });
      // Shape (-z, y) extruded along x.
      tk.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2).setPosition(x0, 0, 0));
      b.add(tk.clone(), s.boiler);
      b.add(mirrored(tk, 'z'), s.boiler);
      for (const z of [-1, 1]) {
        const zz = z * 1.164;
        // A lined panel, rivets along the top and bottom, the filler cap.
        b.box(x1 - x0 - 0.3, 0.025, 0.008, s.trim, { x: (x0 + x1) / 2, y: deck + 0.16, z: zz });
        b.box(x1 - x0 - 0.3, 0.025, 0.008, s.trim, { x: (x0 + x1) / 2, y: ytop - 0.2, z: zz });
        for (const x of [x0 + 0.15, x1 - 0.15])
          b.box(0.025, ytop - deck - 0.385, 0.008, s.trim, { x, y: (deck + 0.16 + ytop - 0.2) / 2, z: zz });
        for (let x = x0 + 0.1; x < x1 - 0.05; x += 0.16) {
          b.box(0.03, 0.03, 0.02, shade(s.boiler, 1.4), { x, y: deck + 0.06, z: z * 1.167 });
          b.box(0.03, 0.02, 0.03, shade(s.boiler, 1.4), { x, y: ytop + 0.006, z: z * 1.0 });
        }
        b.cyl(0.1, 0.1, 0.07, s.trim, { x: x1 - 0.3, y: ytop + 0.03, z: z * 1.0 }, 12);
        b.cyl(0.07, 0.07, 0.03, shade(s.trim, 0.8), { x: x1 - 0.3, y: ytop + 0.075, z: z * 1.0 }, 10);
      }
      // The bunker behind the cab, heaped with coal.
      const bx0 = -L + 0.14;
      const bx1 = cabBack - 0.03;
      b.box(bx1 - bx0, 1.02, 2.2, s.boiler, { x: (bx0 + bx1) / 2, y: deck + 0.513 });
      for (const z of [-1, 1]) {
        b.box(bx1 - bx0 - 0.16, 0.025, 0.008, s.trim, { x: (bx0 + bx1) / 2, y: deck + 0.16, z: z * 1.104 });
        b.box(bx1 - bx0 - 0.16, 0.025, 0.008, s.trim, { x: (bx0 + bx1) / 2, y: deck + 0.84, z: z * 1.104 });
      }
      b.box(0.008, 0.025, 2.04, s.trim, { x: bx0 - 0.004, y: deck + 0.84 });
      for (let k = 0; k < 4; k++)
        b.dodeca(0.3, 0x17181b, {
          x: bx0 + 0.18 + (k % 2) * 0.24,
          y: deck + 1.04 + (k % 3) * 0.03,
          z: (k - 1.5) * 0.45,
          sy: 0.5,
          ry: k,
        });
      // The cab's back plate with two round windows.
      const backPlate = new Shape();
      backPlate.moveTo(-1.15, deck);
      backPlate.lineTo(1.15, deck);
      backPlate.lineTo(1.15, deck + cabH);
      backPlate.lineTo(-1.15, deck + cabH);
      backPlate.closePath();
      for (const z of [-0.55, 0.55]) {
        const h = new Path();
        h.absarc(z, deck + 1.45, 0.17, 0, Math.PI * 2, true);
        backPlate.holes.push(h);
        b.torus(
          0.18,
          0.022,
          BRASS,
          { x: cabBack - 0.03, y: deck + 1.45, z, ry: Math.PI / 2 },
          Math.PI * 2,
          6,
          14,
        );
        glass.addPainted(paneAcross(cabBack, z - 0.12, z + 0.12, deck + 1.33, deck + 1.57, -1));
      }
      const bp = new ExtrudeGeometry(backPlate, { depth: 0.05, bevelEnabled: false, curveSegments: 10 });
      bp.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2).setPosition(cabBack - 0.025, 0, 0));
      b.add(bp, s.cab);
      // Buffers and the coupling at the back.
      // (Deep enough to reach the frames' ends.)
      b.box(0.28, 0.44, 2.36, BEAM, { x: -L + 0.17, y: deck - 0.3 });
      for (const z of [-0.8, 0.8]) {
        b.cyl(0.075, 0.075, 0.32, IRON, { x: -L - 0.1, y: deck - 0.32, z, rz: Math.PI / 2 }, 8);
        b.cyl(0.18, 0.18, 0.05, STEEL, { x: -L - 0.28, y: deck - 0.32, z, rz: Math.PI / 2 }, 14);
      }
      b.box(0.16, 0.08, 0.08, IRON, { x: -L - 0.02, y: deck - 0.34 });
    }
    // The Christmas express: a bell on the boiler and a wreath with a red bow on the smokebox door.
    if (s.express) {
      for (const z of [-0.25, 0.25]) b.box(0.06, 0.51, 0.04, s.smokebox, { x: 1.45, y: top + 0.195, z });
      b.box(0.06, 0.06, 0.54, s.smokebox, { x: 1.45, y: top + 0.42 });
      b.add(
        lathe(
          [
            [0, 0],
            [0.21, 0],
            [0.2, 0.02],
            [0.15, 0.1],
            [0.12, 0.2],
            [0.1, 0.28],
            [0.06, 0.33],
            [0, 0.34],
          ],
          14,
        ).translate(1.45, top + 0.06, 0),
        0xd4a537,
      );
      b.torus(0.32, 0.09, 0x1d5e3a, { x: smokeX1 + 0.2, y: by, ry: Math.PI / 2 }, Math.PI * 2, 6, 16);
      for (const z of [-0.09, 0.09])
        b.sphere(0.08, 0xd8342b, { x: smokeX1 + 0.28, y: by - 0.33, z, sz: 1.4 }, 6, 4);
      // The firebox's glow fills the cab: its side windows shine orange and flicker.
      for (const z of [-1, 1])
        fire.box(0.58, 0.6, 0.02, 0xffffff, { x: cabFront - 0.42, y: deck + 1.375, z: z * 1.1 });
    }
    // Lamps: one on top of the smokebox front, two on the buffer beam (their lenses glow).
    const lit = new GeoBuilder();
    const lamp = (x: number, y: number, z: number) => {
      b.box(0.2, 0.22, 0.2, DARK, { x, y, z });
      b.box(0.24, 0.03, 0.24, DARK, { x, y: y + 0.12, z });
      lit.cyl(0.07, 0.07, 0.03, 0xffffff, { x: x + 0.11, y, z, rz: Math.PI / 2 }, 12);
      this.addHalo(g, x + 0.3, y, z);
    };
    if (s.express) {
      // The express's big round head lamp on the smokebox, its ring and visor.
      b.cyl(0.3, 0.34, 0.4, s.smokebox, { x: smokeX1 + 0.05, y: top + 0.36, rz: Math.PI / 2 }, 16);
      b.cyl(0.36, 0.36, 0.06, s.trim, { x: smokeX1 + 0.28, y: top + 0.36, rz: Math.PI / 2 }, 16);
      b.box(0.3, 0.05, 0.62, s.smokebox, { x: smokeX1 + 0.2, y: top + 0.745 });
      lit.cyl(0.29, 0.29, 0.03, 0xffffff, { x: smokeX1 + 0.325, y: top + 0.36, rz: Math.PI / 2 }, 16);
      this.addHalo(g, smokeX1 + 0.6, top + 0.36, 0);
    } else lamp(smokeX1 - 0.05, top + 0.12, 0);
    for (const z of [-0.6, 0.6]) lamp(L - 0.1, deck + 0.13, z);

    // The plain look far away: the same engine in simple shapes, its cab windows lit at night.
    const fb = new GeoBuilder();
    const fw = new GeoBuilder();
    {
      const rz = Math.PI / 2;
      fb.box(CAR_LENGTH - 0.5, deck - 0.55, 1.2, DARK, { x: 0.05, y: (deck + 0.45) / 2 + 0.05 });
      fb.box(L - 0.05 - cabFront, 0.1, 2.3, DARK, { x: (L - 0.05 + cabFront) / 2, y: deck - 0.05 });
      fb.box(0.18, 0.44, 2.36, BEAM, { x: L - 0.12, y: deck - 0.3 });
      for (const z of [-0.8, 0.8]) fb.cyl(0.18, 0.18, 0.36, STEEL, { x: L + 0.12, y: deck - 0.32, z, rz }, 6);
      for (const z of [-1, 1]) {
        fb.cyl(0.3, 0.3, 0.84, s.boiler, { x: cx, y: lo.cylinderY, z: z * zc, rz }, 8);
        // The valve chest up to the running board.
        fb.box(0.6, deck - 0.1 - lo.cylinderY, 0.3, s.boiler, {
          x: cx,
          y: (deck - 0.1 + lo.cylinderY) / 2,
          z: z * (zc - 0.12),
        });
      }
      for (const sx of lo.smallX) fb.box(0.3, 0.26, 1.1, DARK, { x: sx, y: 0.48 });
      if (lead.length > 1)
        fb.box(0.3, 0.12, 1.7, DARK, { x: (lead[0]! + lead[lead.length - 1]!) / 2, y: 0.52 });
      for (const dx of lo.driverX) fb.cyl(0.08, 0.08, 1.5, IRON, { x: dx, y: R, rx: rz }, 5);
      for (const sx of lo.smallX) fb.cyl(0.06, 0.06, 1.96, IRON, { x: sx, y: lo.smallR, rx: rz }, 5);
      fb.box(fireX1 - cabFront, by - deck, 2 * FR, s.boiler, {
        x: (fireX1 + cabFront) / 2,
        y: (deck + by) / 2,
      });
      fb.cyl(FR, FR, fireX1 - cabFront, s.boiler, { x: (fireX1 + cabFront) / 2, y: by, rz }, 12);
      fb.cyl(BOILER_R, BOILER_R, smokeX0 - fireX1, s.boiler, { x: (smokeX0 + fireX1) / 2, y: by, rz }, 12);
      for (const bx of [0.3, 1.25])
        fb.cyl(BOILER_R + 0.02, BOILER_R + 0.02, 0.07, s.trim, { x: bx, y: by, rz }, 12);
      fb.cyl(
        BOILER_R + 0.045,
        BOILER_R + 0.045,
        smokeX1 - smokeX0,
        s.smokebox,
        {
          x: (smokeX0 + smokeX1) / 2,
          y: by,
          rz,
        },
        12,
      );
      fb.cyl(0.6, 0.72, 0.12, shade(s.smokebox, 1.15), { x: smokeX1 + 0.06, y: by, rz }, 12);
      if (!s.express) {
        // [body radius at the bottom and top, its height, the rim's radius and height]
        const c: Record<SteamSet['chimney'], [number, number, number, number, number]> = {
          stack: [0.3, 0.26, 0.84, 0.37, 0.21],
          balloon: [0.3, 0.6, 0.94, 0.66, 0.12],
          capped: [0.36, 0.3, 0.44, 0.43, 0.17],
          bell: [0.3, 0.43, 0.8, 0.47, 0.12],
        };
        const [r0, r1, h, rr, hr] = c[s.chimney];
        const y0 = top - 0.08;
        fb.cyl(r1, r0, h, s.smokebox, { x: lo.chimney.x, y: y0 + h / 2 }, 10);
        fb.cyl(rr, rr, hr, s.trim, { x: lo.chimney.x, y: y0 + h + hr / 2 }, 10);
        fb.cyl(rr - 0.05, rr - 0.05, 0.01, 0x111214, { x: lo.chimney.x, y: y0 + h + hr + 0.004 }, 10);
      }
      fb.cyl(0.33, 0.4, 0.42, s.trim, { x: 0.75, y: top + 0.13 }, 10);
      fb.cyl(0.25, 0.32, 0.3, s.boiler, { x: 0.02, y: top + 0.07 }, 8);
      fb.box(cabLen, cabH, 2.3, s.cab, { x: (cabFront + cabBack) / 2, y: deck + cabH / 2 });
      fb.box(cabLen + 0.35, 0.12, 2.6, s.roof, { x: (cabFront + cabBack) / 2 + 0.025, y: cabTop + 0.06 });
      for (const z of [-1, 1]) {
        fw.box(0.6, 0.62, 0.01, 0xffffff, { x: cabFront - 0.42, y: deck + 1.375, z: z * 1.157 });
        fw.box(0.01, 0.36, 0.36, 0xffffff, { x: cabFront + 0.007, y: deck + 1.45, z: z * 0.72 });
        fb.box(L - 0.05 - cabFront, 0.04, 0.012, s.trim, {
          x: (L - 0.05 + cabFront) / 2,
          y: deck - 0.14,
          z: z * 1.156,
        });
      }
      if (tank) {
        const ytop = deck + 1.08;
        const x0 = cabFront + 0.03;
        for (const z of [-1, 1])
          fb.box(1.5 - x0, ytop - deck - 0.003, 0.3, s.boiler, {
            x: (1.5 + x0) / 2,
            y: (deck + ytop) / 2 + 0.0015,
            z: z * 1.01,
          });
        const bx0 = -L + 0.14;
        const bx1 = cabBack - 0.03;
        fb.box(bx1 - bx0, 1.02, 2.2, s.boiler, { x: (bx0 + bx1) / 2, y: deck + 0.513 });
        fb.box(bx1 - bx0 - 0.1, 0.12, 1.9, 0x17181b, { x: (bx0 + bx1) / 2, y: deck + 1.08 });
        fb.box(0.28, 0.44, 2.36, BEAM, { x: -L + 0.17, y: deck - 0.3 });
        for (const z of [-0.8, 0.8])
          fb.cyl(0.18, 0.18, 0.36, STEEL, { x: -L - 0.14, y: deck - 0.32, z, rz }, 6);
      }
      if (s.cowcatcher) {
        const yt = deck - 0.53;
        const topTip = new Vector3(L + 0.06, yt, 0);
        const botTip = new Vector3(L + 0.88, 0.13, 0);
        for (const z of [-1, 1]) {
          const topBack = new Vector3(L - 0.04, yt, z * 1.0);
          const botBack = new Vector3(L + 0.46, 0.13, z * 0.82);
          fb.rod(topBack, topTip, 0.05, s.trim);
          fb.rod(botBack, botTip, 0.045, s.trim);
          fb.rod(topBack, botBack, 0.04, s.trim);
          fb.rod(
            new Vector3().lerpVectors(topBack, topTip, 0.5),
            new Vector3().lerpVectors(botBack, botTip, 0.5),
            0.04,
            s.trim,
          );
        }
        fb.rod(topTip, botTip, 0.045, s.trim);
        fb.box(0.1, 0.06, 2.0, DARK, { x: L - 0.1, y: yt + 0.02 });
      }
      if (s.express) {
        fb.cyl(0.3, 0.34, 0.4, s.smokebox, { x: smokeX1 + 0.05, y: top + 0.36, rz }, 10);
        fb.cyl(0.36, 0.36, 0.06, s.trim, { x: smokeX1 + 0.28, y: top + 0.36, rz }, 10);
      } else fb.box(0.2, 0.22, 0.2, DARK, { x: smokeX1 - 0.05, y: top + 0.12 });
      for (const z of [-0.6, 0.6]) fb.box(0.2, 0.22, 0.2, DARK, { x: L - 0.1, y: deck + 0.13, z });
    }

    const body = new Mesh(indexed(b.build()!), kit.body);
    this.watch(body);
    g.add(body);
    g.add(
      shadowProxy(
        [
          [0, 0.3],
          [1.15, 0.3],
          [1.15, deck],
          [0.85, deck],
          [0.8, top - 0.1],
          [0, top],
        ],
        -L + 0.1,
        L - 0.1,
      ),
    );
    const glassMesh = new Mesh(indexed(glass.build()!), kit.glass);
    g.add(glassMesh);
    this.addFar(g, [body, glassMesh], fb, fw);
    const ins = inside.build();
    this.addInside(g, ins && indexed(ins));
    // The fire glows in the cab: it goes with the cab's inside when the engine is far away.
    const fireMesh = new Mesh(fire.build()!, kit.fire);
    const cabInside = this.insides[this.insides.length - 1];
    (cabInside && cabInside.car === this.cars.length ? cabInside.mesh : g).add(fireMesh);
    g.add(new Mesh(lit.build()!, this.headMat));
    return { group: g, doors: null, doorX: [], pantograph: null };
  }

  /** Spoked wheels that turn, and the rods and valve gear that move with them (one mesh for all the rods). */
  private buildGear(kit: Kit): void {
    const lo = this.loco;
    const R = lo.driverR;
    const crank = R * 0.48;
    const loco = this.cars[0]!.group;
    const dg = spokedWheel(R, this.steam.wheels, 12, crank);
    const drivers = new InstancedMesh(dg, kit.body, lo.driverX.length * 2);
    const sg = spokedWheel(lo.smallR, this.steam.wheels, 8, null, 14);
    const small = new InstancedMesh(sg, kit.body, lo.smallX.length * 2);
    for (const m of [drivers, small]) {
      m.frustumCulled = false;
      m.raycast = () => undefined;
      loco.add(m);
    }
    this.owned.push(dg, sg);
    let tender: InstancedMesh | null = null;
    if (this.steam.tender) {
      const tg = spokedWheel(T_WHEEL_R, this.steam.wheels, 9, null, 14);
      tender = new InstancedMesh(tg, kit.body, T_AXLES.length * 2);
      tender.frustumCulled = false;
      tender.raycast = () => undefined;
      this.cars[1]!.group.add(tender);
      this.owned.push(tg);
    }
    const main = lo.driverX.length === 3 ? 1 : 0;
    const xm = lo.driverX[main]!;
    // The crosshead's front end of travel stops just short of the cylinder's back cover.
    const rodLen = lo.crossheadX - 0.2 - 0.42 - 0.14 - crank - xm;
    const link = new Vector2(xm + rodLen * 0.55, R + 0.45);
    const ecc = Math.hypot(link.x - xm, link.y - 0.2 - R);
    const zRod = 1.12;

    // The parts, per side: coupling rod, main rod, crosshead with piston rod, return crank,
    // eccentric rod, expansion link, radius rod and combination lever.
    const geos: BufferGeometry[] = [];
    const xs = lo.driverX;
    const x0 = xs[xs.length - 1]!;
    const x1 = xs[0]!;
    for (let side = 0; side < 2; side++) {
      const cr = new GeoBuilder();
      cr.box(x1 - x0 + 0.12, 0.07, 0.04, STEEL, { x: (x0 + x1) / 2 });
      for (const x of xs) cr.cyl(0.08, 0.08, 0.05, STEEL, { x, rx: Math.PI / 2 }, 10);
      geos.push(cr.build()!);
      const mr = new GeoBuilder();
      mr.box(rodLen, 0.07, 0.04, STEEL, { x: rodLen / 2 });
      mr.cyl(0.1, 0.1, 0.05, STEEL, { x: rodLen, rx: Math.PI / 2 }, 10);
      mr.cyl(0.06, 0.06, 0.05, STEEL, { rx: Math.PI / 2 }, 8);
      geos.push(mr.build()!);
      const ch = new GeoBuilder();
      ch.box(0.24, 0.16, 0.1, 0x8b939c);
      ch.cyl(0.035, 0.035, 0.6, STEEL, { x: 0.38, rz: Math.PI / 2 }, 6);
      geos.push(ch.build()!);
      const rc = new GeoBuilder();
      rc.box(0.2, 0.05, 0.035, STEEL, { x: 0.09 });
      geos.push(rc.build()!);
      const er = new GeoBuilder();
      er.box(1, 0.045, 0.03, STEEL, { x: 0.5 });
      geos.push(er.build()!);
      const lk = new GeoBuilder();
      lk.box(0.06, 0.42, 0.04, DARK, { y: -0.02 });
      lk.cyl(0.04, 0.04, 0.08, STEEL, { rx: Math.PI / 2 }, 8);
      geos.push(lk.build()!);
      const rr = new GeoBuilder();
      rr.box(1, 0.04, 0.03, STEEL, { x: 0.5 });
      geos.push(rr.build()!);
      const cl = new GeoBuilder();
      cl.box(1, 0.045, 0.03, STEEL, { x: 0.5 });
      geos.push(cl.build()!);
    }
    const parts = new MovingParts(geos, new Sphere(new Vector3(0.8, 0.8, 0), 3.2));
    this.owned.push(parts.geometry);
    const rods = new Mesh(parts.geometry, kit.body);
    rods.raycast = () => undefined;
    loco.add(rods);
    // Far away the wheels are plain discs (placed with the detailed ones) and the rods are left out.
    const twin = (m: InstancedMesh, geo: BufferGeometry): InstancedMesh => {
      const t = new InstancedMesh(geo, kit.body, m.count);
      t.instanceMatrix = m.instanceMatrix;
      t.frustumCulled = false;
      t.raycast = () => undefined;
      t.visible = false;
      m.parent!.add(t);
      this.owned.push(geo);
      return t;
    };
    const far = [
      twin(drivers, farWheel(R, this.steam.wheels)),
      twin(small, farWheel(lo.smallR, this.steam.wheels)),
    ];
    if (tender) far.push(twin(tender, farWheel(T_WHEEL_R, this.steam.wheels)));
    this.gear = { parts, drivers, small, tender, far, rods, rodLen, crank, main, link, ecc, zRod };
    this.wheels = drivers;
  }

  protected override animateWheels(): void {
    const gear = this.gear;
    if (!gear) return;
    const lo = this.loco;
    const R = lo.driverR;
    const { parts, crank } = gear;
    let k = 0;
    let ks = 0;
    for (let side = 0; side < 2; side++) {
      const sz = side === 0 ? 1 : -1;
      // The two sides a quarter turn apart, like a real engine.
      const a = -this.travelled / R + (sz < 0 ? Math.PI / 2 : 0);
      // The right wheels face +z; the left ones are turned round (outer face -z), so their angle mirrors.
      const wheel = (x: number, r: number, angle: number, out: Matrix4): Matrix4 => {
        if (sz > 0) return out.makeRotationZ(angle).setPosition(x, r, WHEEL_Z);
        out.makeRotationZ(Math.PI - angle).premultiply(tM2.makeRotationY(Math.PI));
        return out.setPosition(x, r, -WHEEL_Z);
      };
      for (const x of lo.driverX) gear.drivers.setMatrixAt(k++, wheel(x, R, a, tM));
      const as = -this.travelled / lo.smallR;
      for (const x of lo.smallX) gear.small.setMatrixAt(ks++, wheel(x, lo.smallR, as, tM));
      const base = side * 8;
      const px = Math.cos(a) * crank;
      const py = Math.sin(a) * crank;
      // Coupling rod: through every crank pin, level.
      parts.set(base, tM.makeTranslation(px, R + py, sz * 0.98));
      // Main rod from the crosshead to the main crank pin; the crosshead slides on its bars.
      const pm = tA.set(lo.driverX[gear.main]! + px, R + py, 0);
      const dy = pm.y - lo.cylinderY;
      const cxh = pm.x + Math.sqrt(Math.max(0.01, gear.rodLen * gear.rodLen - dy * dy));
      const ang = Math.atan2(pm.y - lo.cylinderY, pm.x - cxh);
      parts.set(base + 1, tM.makeRotationZ(ang).setPosition(cxh, lo.cylinderY, sz * gear.zRod));
      parts.set(base + 2, tM.makeTranslation(cxh, lo.cylinderY, sz * gear.zRod));
      // Return crank a quarter turn on from the crank, and the eccentric rod to the link.
      const ra = a + Math.PI / 2;
      parts.set(base + 3, tM.makeRotationZ(ra).setPosition(pm.x, pm.y, sz * 1.2));
      const e = tB.set(pm.x + Math.cos(ra) * 0.18, pm.y + Math.sin(ra) * 0.18, 0);
      // The link's lower end swings on a circle round its pivot, as far from E as the rod is long.
      const lk = gear.link;
      const d = Math.hypot(lk.x - e.x, lk.y - e.y);
      const r0 = gear.ecc;
      const r1 = 0.2;
      const aa = (r0 * r0 - r1 * r1 + d * d) / (2 * d);
      const hh = Math.sqrt(Math.max(0, r0 * r0 - aa * aa));
      const ux = (lk.x - e.x) / d;
      const uy = (lk.y - e.y) / d;
      const lb = tC.set(e.x + ux * aa + uy * hh, e.y + uy * aa - ux * hh, 0);
      const ea = Math.atan2(lb.y - e.y, lb.x - e.x);
      parts.set(
        base + 4,
        tM.compose(tS.set(e.x, e.y, sz * 1.2), tQ.setFromAxisAngle(Z, ea), tE.set(r0, 1, 1)),
      );
      const phi = Math.atan2(lb.x - lk.x, -(lb.y - lk.y));
      parts.set(base + 5, tM.makeRotationZ(phi).setPosition(lk.x, lk.y, sz * 1.2));
      // Radius rod from the top of the link to the combination lever by the crosshead.
      const lt = tF.set(lk.x - Math.sin(phi) * 0.16, lk.y + Math.cos(phi) * 0.16, 0);
      const ctop = tG.set(cxh + 0.12, lo.cylinderY + 0.46, 0);
      const rl = lt.distanceTo(ctop);
      tQ.setFromAxisAngle(Z, Math.atan2(ctop.y - lt.y, ctop.x - lt.x));
      parts.set(base + 6, tM.compose(tS.set(lt.x, lt.y, sz * 1.16), tQ, tE.set(rl, 1, 1)));
      const cbot = tH.set(cxh + 0.02, lo.cylinderY - 0.16, 0);
      const cl = cbot.distanceTo(ctop);
      tQ.setFromAxisAngle(Z, Math.atan2(ctop.y - cbot.y, ctop.x - cbot.x));
      parts.set(base + 7, tM.compose(tS.set(cbot.x, cbot.y, sz * 1.18), tQ, tE.set(cl, 1, 1)));
      if (gear.tender) {
        const at = -this.travelled / T_WHEEL_R;
        T_AXLES.forEach((x, i) =>
          gear.tender!.setMatrixAt(side * T_AXLES.length + i, wheel(x, T_WHEEL_R, at, tM)),
        );
      }
    }
    parts.commit();
    gear.drivers.instanceMatrix.needsUpdate = true;
    gear.small.instanceMatrix.needsUpdate = true;
    if (gear.tender) gear.tender.instanceMatrix.needsUpdate = true;
  }

  // ---------- the tender ----------

  protected override buildTender(g: Group): CarView {
    const kit = this.mats();
    const s = this.steam;
    const b = new GeoBuilder();
    const x0 = -L + 0.45;
    const x1 = L - 0.35;
    const y0 = 0.98;
    const y1 = 2.42;
    // Outside frames with axle boxes and leaf springs, buffers at both ends.
    for (const z of [-1, 1]) {
      b.box(x1 - x0, 0.42, 0.08, DARK, { x: (x0 + x1) / 2, y: 0.72, z: z * 1.0 });
      for (const x of T_AXLES) {
        b.box(0.3, 0.3, 0.16, IRON, { x, y: T_WHEEL_R, z: z * 1.05 });
        b.cyl(0.08, 0.08, 0.05, STEEL, { x, y: T_WHEEL_R, z: z * 1.14, rx: Math.PI / 2 }, 8);
        for (let k = 0; k < 4; k++)
          b.box(0.7 - k * 0.14, 0.03, 0.1, 0x55595f, { x, y: 0.66 + k * 0.035, z: z * 1.05 });
      }
      for (const sx of [-1, 1]) {
        // The buffer beam from the frame's end out to the buffer stocks.
        const xe = sx > 0 ? x1 : -x0;
        if (z > 0) b.box(L - 0.27 - xe + 0.04, 0.3, 2.3, DARK, { x: (sx * (L - 0.27 + xe)) / 2, y: 0.9 });
        b.cyl(0.07, 0.07, 0.3, IRON, { x: sx * (L - 0.15), y: 0.95, z: z * 0.8, rz: Math.PI / 2 }, 8);
        b.cyl(0.17, 0.17, 0.05, STEEL, { x: sx * (L + 0.02), y: 0.95, z: z * 0.8, rz: Math.PI / 2 }, 12);
      }
    }
    b.box(x1 - x0, 0.1, 2.2, DARK, { x: (x0 + x1) / 2, y: y0 - 0.05 });
    // The tank: sides with lined panels and rivets, flared coal rails, rounded back corners.
    {
      const plan = new Shape();
      roundRect(plan, x0, -1.15, x1, 1.15, 0.22, 4);
      const tank = new ExtrudeGeometry(plan, { depth: y1 - y0, bevelEnabled: false, curveSegments: 4 });
      // Plan (x along, y across) extruded up.
      tank.applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, y1, 0));
      b.add(tank, s.boiler);
      for (const z of [-1, 1]) {
        const zz = z * 1.153;
        b.box(x1 - x0 - 0.6, 0.03, 0.01, s.trim, { x: (x0 + x1) / 2, y: y0 + 0.2, z: zz });
        b.box(x1 - x0 - 0.6, 0.03, 0.01, s.trim, { x: (x0 + x1) / 2, y: y1 - 0.22, z: zz });
        for (const x of [x0 + 0.3, x1 - 0.3])
          b.box(0.03, y1 - y0 - 0.42, 0.01, s.trim, { x, y: (y0 + y1) / 2, z: zz });
        for (let x = x0 + 0.25; x < x1 - 0.2; x += 0.22)
          b.box(0.03, 0.03, 0.02, shade(s.boiler, 1.4), { x, y: y0 + 0.07, z: zz });
        // The flared coal rail along the top.
        b.box(x1 - x0 - 1.2, 0.3, 0.05, s.boiler, {
          x: (x0 + x1) / 2 + 0.5,
          y: y1 + 0.13,
          z: z * 1.2,
          rx: z * -0.3,
        });
        b.box(x1 - x0 - 1.2, 0.035, 0.07, s.trim, { x: (x0 + x1) / 2 + 0.5, y: y1 + 0.28, z: z * 1.25 });
      }
    }
    // Coal heaped in the front two thirds, the water filler and tool box behind.
    for (let k = 0; k < 9; k++) {
      const x = x1 - 0.4 - (k % 5) * 0.62;
      const z = (k % 3) - 1;
      b.dodeca(0.42, 0x17181b, { x, y: y1 + 0.12 + (k % 2) * 0.1, z: z * 0.55, sy: 0.6, ry: k });
    }
    b.cyl(0.3, 0.3, 0.18, DARK, { x: x0 + 0.55, y: y1 + 0.09 }, 14);
    b.cyl(0.33, 0.33, 0.04, s.trim, { x: x0 + 0.55, y: y1 + 0.2 }, 14);
    b.box(0.5, 0.22, 0.8, DARK, { x: x0 + 1.25, y: y1 + 0.11 });
    // Ladder and handrails at the back, steps at the front.
    for (const z of [-0.3, 0.3]) b.box(0.03, 1.4, 0.03, STEEL, { x: x0 - 0.04, y: (y0 + y1) / 2 + 0.1, z });
    for (let k = 0; k < 5; k++) b.box(0.03, 0.03, 0.6, STEEL, { x: x0 - 0.04, y: y0 + 0.25 + k * 0.28 });
    // Its brackets on the tank.
    for (const z of [-0.3, 0.3])
      for (const k of [0, 4]) b.box(0.05, 0.025, 0.025, STEEL, { x: x0 - 0.02, y: y0 + 0.25 + k * 0.28, z });
    for (const z of [-1, 1]) b.box(0.3, 0.03, 0.24, IRON, { x: x1 - 0.1, y: 0.6, z: z * 1.05 });
    // The plain look far away.
    const fb = new GeoBuilder();
    {
      const xm = (x0 + x1) / 2;
      for (const z of [-1, 1]) {
        fb.box(x1 - x0, 0.42, 0.08, DARK, { x: xm, y: 0.72, z: z * 1.0 });
        fb.box(x1 - x0 - 0.6, 0.03, 0.012, s.trim, { x: xm, y: y0 + 0.2, z: z * 1.156 });
        fb.box(x1 - x0 - 0.6, 0.03, 0.012, s.trim, { x: xm, y: y1 - 0.22, z: z * 1.156 });
      }
      for (const x of T_AXLES) {
        fb.cyl(0.06, 0.06, 2.0, IRON, { x, y: T_WHEEL_R, rx: Math.PI / 2 }, 5);
        for (const z of [-1, 1]) fb.box(0.3, 0.3, 0.16, IRON, { x, y: T_WHEEL_R, z: z * 1.05 });
      }
      fb.box(x1 - x0, 0.1, 2.2, DARK, { x: xm, y: y0 - 0.05 });
      fb.box(x1 - x0, y1 - y0, 2.3, s.boiler, { x: xm, y: (y0 + y1) / 2 });
      fb.box(x1 - x0 - 1.0, 0.25, 1.8, 0x17181b, { x: xm + 0.3, y: y1 + 0.12 });
      for (const sx of [-1, 1]) {
        const xe = sx > 0 ? x1 : -x0;
        fb.box(L - 0.27 - xe + 0.04, 0.3, 2.28, DARK, { x: (sx * (L - 0.27 + xe)) / 2, y: 0.9 });
      }
    }
    const body = new Mesh(indexed(b.build()!), kit.body);
    this.watch(body);
    g.add(body);
    this.addFar(g, [body], fb, null);
    g.add(
      shadowProxy(
        [
          [0, 0.5],
          [1.15, 0.5],
          [1.15, y1 + 0.2],
          [0, y1 + 0.4],
        ],
        x0,
        x1,
      ),
    );
    return { group: g, doors: null, doorX: [], pantograph: null };
  }

  // ---------- the coaches ----------

  protected override buildCoach(g: Group, last: boolean): CarView {
    const kit = this.mats();
    const s = this.steam;
    this.doorSpec = COACH_DOORS;
    const b = new GeoBuilder();
    const glass = new GeoBuilder();
    const inside = new GeoBuilder();
    const x0 = -L + 0.15;
    const x1 = L - 0.15;
    const doorways = COACH_DOOR_X.map((d) => [d - COACH_DOORS.leafW, d + COACH_DOORS.leafW] as const);
    const firstCoach = this.cars.length === (s.tender ? 2 : 1);
    // Underframe: solebars, truss rods under the floor, battery box, steps under the doors.
    for (const z of [-1, 1]) {
      // (Shorter than the body: their ends must not meet the end walls' faces.)
      b.box(x1 - x0 - 0.1, 0.16, 0.06, DARK, { x: 0, y: C_FLOOR - 0.14, z: z * 1.12 });
      for (const sx of [-1, 1]) {
        const a = new Vector3(sx * 2.6, C_FLOOR - 0.2, z * 0.75);
        const p = new Vector3(sx * 0.9, 0.62, z * 0.75);
        b.rod(a, p, 0.04, IRON);
        b.box(0.05, C_FLOOR - 0.62, 0.05, IRON, { x: sx * 0.9, y: (C_FLOOR + 0.62) / 2 - 0.1, z: z * 0.75 });
      }
      b.rod(new Vector3(-0.9, 0.62, z * 0.75), new Vector3(0.9, 0.62, z * 0.75), 0.04, IRON);
      for (const dx of COACH_DOOR_X) b.box(0.5, 0.03, 0.22, IRON, { x: dx, y: C_FLOOR - 0.42, z: z * 1.1 });
    }
    b.box(0.8, 0.32, 0.7, DARK, { y: C_FLOOR - 0.38, z: 0.35 });
    // The battery box's hangers up to the floor.
    for (const x of [-0.3, 0.3]) b.box(0.04, 0.15, 0.6, IRON, { x, y: C_FLOOR - 0.16, z: 0.35 });
    b.box(x1 - x0 - 0.1, 0.08, 2.2, DARK, { y: C_FLOOR - 0.06 });
    // Buffers and the gangway bellows at the ends.
    for (const sx of [-1, 1]) {
      for (const z of [-0.8, 0.8]) {
        b.cyl(0.07, 0.07, 0.3, IRON, { x: sx * (L - 0.05), y: 0.95, z, rz: Math.PI / 2 }, 8);
        b.cyl(0.17, 0.17, 0.05, STEEL, { x: sx * (L + 0.1), y: 0.95, z, rz: Math.PI / 2 }, 12);
      }
      if (!(last && sx < 0) && !(firstCoach && sx > 0))
        for (let k = 0; k < 4; k++)
          b.box(0.05, 1.9 + (k % 2) * 0.04, 1.2 + (k % 2) * 0.04, k % 2 ? 0x3a3f47 : 0x23272e, {
            x: sx * (x1 + 0.03 + k * 0.05),
            y: C_FLOOR + 0.98,
          });
    }

    // The body: a wall with the doorways and the windows cut out, two colours with lining and beading.
    const side = new Shape();
    side.moveTo(x0, C_FLOOR - 0.08);
    for (const [d0, d1] of doorways) {
      side.lineTo(d0, C_FLOOR - 0.08);
      side.lineTo(d0, C_FLOOR + COACH_DOORS.leafH + 0.03);
      side.lineTo(d1, C_FLOOR + COACH_DOORS.leafH + 0.03);
      side.lineTo(d1, C_FLOOR - 0.08);
    }
    side.lineTo(x1, C_FLOOR - 0.08);
    side.lineTo(x1, C_EAVE);
    side.lineTo(x0, C_EAVE);
    side.closePath();
    for (const wx of C_WIN_X) {
      const h = new Path();
      roundRect(h, wx - C_WIN_W / 2, C_WIN[0], wx + C_WIN_W / 2, C_WIN[1], 0.1);
      side.holes.push(h);
    }
    const wall = new ExtrudeGeometry(side, { depth: 0.06, bevelEnabled: false, curveSegments: 3 });
    wall.translate(0, 0, C_HALF - 0.06);
    b.add(wall.clone(), s.coach);
    b.add(mirrored(wall, 'z'), s.coach);
    const solid: [number, number][] = [
      [x0, doorways[0]![0]],
      [doorways[0]![1], doorways[1]![0]],
      [doorways[1]![1], x1],
    ];
    // Layers on the side, each starting and ending at its own depth so no two faces share a plane:
    // the lower colour 1-8 mm out, the gold lines 2-14 mm, the beading 3-15 mm (the lines a hair
    // shorter than the panels).
    for (const z of [-1, 1]) {
      for (const [a, c] of solid) {
        b.box(c - a, C_WAIST - C_FLOOR + 0.08, 0.007, s.coachLower, {
          x: (a + c) / 2,
          y: (C_WAIST + C_FLOOR - 0.08) / 2,
          z: z * (C_HALF + 0.0045),
        });
        b.box(c - a - 0.004, 0.04, 0.012, s.trim, { x: (a + c) / 2, y: C_WAIST, z: z * (C_HALF + 0.008) });
        b.box(c - a - 0.004, 0.025, 0.012, s.trim, {
          x: (a + c) / 2,
          y: C_FLOOR + 0.04,
          z: z * (C_HALF + 0.008),
        });
        if (s.coachBand !== undefined)
          b.box(c - a - 0.004, 0.18, 0.011, s.coachBand, {
            x: (a + c) / 2,
            y: C_EAVE - 0.12,
            z: z * (C_HALF + 0.0065),
          });
      }
      // Beading: the lower panels framed by thin raised strips.
      for (const x of [-1.8, -0.9, 0, 0.9, 1.8])
        b.box(0.025, C_WAIST - C_FLOOR - 0.1, 0.012, shade(s.coachLower, 1.35), {
          x,
          y: (C_WAIST + C_FLOOR) / 2,
          z: z * (C_HALF + 0.009),
        });
      // Window frames, the drop-light bar and the glass.
      for (const wx of C_WIN_X) {
        const r = new Shape();
        roundRect(
          r,
          wx - C_WIN_W / 2 - 0.04,
          C_WIN[0] - 0.04,
          wx + C_WIN_W / 2 + 0.04,
          C_WIN[1] + 0.04,
          0.13,
        );
        const h = new Path();
        roundRect(h, wx - C_WIN_W / 2, C_WIN[0], wx + C_WIN_W / 2, C_WIN[1], 0.1);
        r.holes.push(h);
        const rg = new ShapeGeometry(r, 3);
        rg.translate(0, 0, C_HALF + 0.004);
        b.add(z > 0 ? rg : mirrored(rg, 'z'), s.coachLower);
        b.box(C_WIN_W, 0.035, 0.02, shade(s.coachLower, 0.8), {
          x: wx,
          y: C_WIN[1] - 0.2,
          z: z * (C_HALF - 0.04),
        });
        glass.addPainted(
          pane(
            wx - C_WIN_W / 2 + 0.01,
            wx + C_WIN_W / 2 - 0.01,
            C_WIN[0] + 0.01,
            C_WIN[1] - 0.01,
            z * (C_HALF - 0.045),
            z,
            ...this.paneTint(),
          ),
        );
      }
      // Door frames behind the leaves.
      for (const [d0, d1] of doorways)
        for (const x of [d0 + 0.015, d1 - 0.015])
          b.box(0.03, COACH_DOORS.leafH, 0.06, GASKET, {
            x,
            y: C_FLOOR + COACH_DOORS.leafH / 2,
            z: z * (C_HALF - 0.034),
          });
    }
    // End walls in the two colours, with the gangway door, two small windows and handrails.
    for (const sx of [-1, 1]) {
      const ex = sx * (x1 - 0.03);
      // Out from the end wall: the lower colour 1-9 mm, the gold line 3-15 mm (both wrapping round
      // onto the sides' layers), the door 4.5-24.5 mm, its window frame 8-28 mm, the glass at 31 mm.
      b.box(0.06, C_EAVE - C_FLOOR + 0.08, 2 * C_HALF, s.coach, { x: ex, y: (C_EAVE + C_FLOOR - 0.08) / 2 });
      b.box(0.008, C_WAIST - C_FLOOR + 0.08, 2 * (C_HALF + 0.008), s.coachLower, {
        x: sx * (x1 + 0.005),
        y: (C_WAIST + C_FLOOR - 0.08) / 2,
      });
      b.box(0.012, 0.04, 2 * (C_HALF + 0.014), s.trim, { x: sx * (x1 + 0.009), y: C_WAIST });
      b.box(0.02, 1.62, 0.66, shade(s.coachLower, 0.85), { x: sx * (x1 + 0.0145), y: C_FLOOR + 0.81 });
      b.box(0.02, 0.5, 0.4, GASKET, { x: sx * (x1 + 0.018), y: C_FLOOR + 1.22 });
      glass.addPainted(paneEnd(sx * (x1 + 0.031), -0.18, 0.18, C_FLOOR + 1.0, C_FLOOR + 1.44, sx));
      b.box(0.04, 0.16, 0.03, BRASS, { x: sx * (x1 + 0.034), y: C_FLOOR + 0.82, z: 0.24 });
      // Handrails only on a free end (between coaches the bellows cover it).
      const free = (last && sx < 0) || (firstCoach && sx > 0);
      for (const z of [-1, 1]) {
        b.box(0.024, 0.42, 0.34, GASKET, { x: sx * (x1 + 0.006), y: C_WIN[0] + 0.28, z: z * 0.78 });
        glass.addPainted(paneEnd(sx * (x1 + 0.02), z * 0.62, z * 0.94, C_WIN[0] + 0.1, C_WIN[0] + 0.46, sx));
        if (free) {
          b.box(0.03, 1.1, 0.03, STEEL, { x: sx * (x1 + 0.04), y: C_FLOOR + 0.6, z: z * 0.48 });
          for (const y of [C_FLOOR + 0.1, C_FLOOR + 1.1])
            b.box(0.04, 0.02, 0.02, STEEL, { x: sx * (x1 + 0.025), y, z: z * 0.48 });
        }
      }
      b.box(0.14, 0.24, 2.3, DARK, { x: sx * (x1 + 0.05), y: 0.95 });
      // The coupling hook with its screw link.
      b.box(0.16, 0.08, 0.08, IRON, { x: sx * (x1 + 0.17), y: 0.92 });
      b.torus(0.07, 0.018, IRON, { x: sx * (x1 + 0.26), y: 0.88, ry: Math.PI / 2 }, Math.PI * 2, 4, 10);
      b.box(0.36, 0.03, 0.6, IRON, { x: sx * (x1 + 0.15), y: C_FLOOR - 0.36 });
      // Its hangers from the buffer beam.
      for (const z of [-0.25, 0.25])
        b.box(0.03, 0.15, 0.03, IRON, { x: sx * (x1 + 0.06), y: C_FLOOR - 0.28, z });
    }
    // Arched roof with a clerestory, its little windows and the torpedo vents; gutters along the eaves.
    {
      const arch = new Shape();
      arch.moveTo(-C_HALF - 0.06, 0);
      arch.quadraticCurveTo(-C_HALF + 0.1, 0.2, -0.62, 0.27);
      arch.lineTo(0.62, 0.27);
      arch.quadraticCurveTo(C_HALF - 0.1, 0.2, C_HALF + 0.06, 0);
      arch.lineTo(C_HALF + 0.06, -0.05);
      arch.lineTo(-C_HALF - 0.06, -0.05);
      arch.closePath();
      const ag = new ExtrudeGeometry(arch, { depth: x1 - x0 + 0.12, bevelEnabled: false, curveSegments: 6 });
      ag.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2).setPosition(x0 - 0.06, C_EAVE + 0.04, 0));
      b.add(ag, s.coachRoof);
      const cy = C_EAVE + 0.31;
      b.box(x1 - x0 - 1.0, 0.24, 1.18, s.coachRoof, { y: cy + 0.1 });
      b.box(x1 - x0 - 0.9, 0.05, 1.34, shade(s.coachRoof, 0.85), { y: cy + 0.245 });
      for (let wx = x0 + 0.75; wx < x1 - 0.6; wx += 0.42)
        for (const z of [-1, 1]) b.box(0.26, 0.12, 0.01, 0x1f2a36, { x: wx, y: cy + 0.1, z: z * 0.595 });
      for (const vx of [-1.9, -0.6, 0.6, 1.9])
        for (const z of [-1, 1])
          b.cyl(
            0.07,
            0.07,
            0.18,
            shade(s.coachRoof, 0.7),
            { x: vx, y: C_EAVE + 0.27, z: z * 0.85, rz: Math.PI / 2 },
            8,
          );
    }
    // Inside: wooden floor, benches facing each other, luggage racks and lamps (they glow at night).
    inside.box(x1 - x0 - 0.106, 0.03, 2.3, 0x7a5a3a, { y: C_FLOOR - 0.01 });
    inside.box(x1 - x0 - 0.1, 0.03, 2.3, 0xe9e2cf, { y: C_EAVE - 0.02 });
    for (const wx of C_WIN_X)
      for (const facing of [-1, 1])
        for (const z of [-1, 1]) {
          const bx = wx + facing * 0.32;
          inside.box(0.36, 0.08, 0.85, shade(s.coachLower, 0.85), { x: bx, y: C_FLOOR + 0.42, z: z * 0.72 });
          inside.box(0.07, 0.6, 0.83, shade(s.coachLower, 0.95), {
            x: bx + facing * 0.17,
            y: C_FLOOR + 0.75,
            z: z * 0.72,
          });
        }
    for (const z of [-1, 1]) {
      inside.box(x1 - x0 - 1.2, 0.03, 0.3, 0x6b4a2a, { y: C_WIN[1] + 0.05, z: z * 0.95 });
      // The racks' brackets on the wall.
      for (const x of [-1.8, -0.9, 0.9, 1.8])
        inside.box(0.03, 0.14, 0.08, 0x4a3420, { x, y: C_WIN[1] - 0.01, z: z * 1.11 });
    }
    for (const wx of C_WIN_X) inside.sphere(0.07, 0xfff4d8, { x: wx, y: C_EAVE - 0.1 }, 8, 5);
    // The Christmas express: passengers and elves at the lit windows (some wave, see SteamTrain.wave)
    // and a string of coloured lights along the eaves.
    if (s.express) {
      const car = this.cars.length;
      const SHADE = 0x3a2a26;
      let k = car * 7;
      for (const z of [-1, 1])
        for (const wx of C_WIN_X) {
          k++;
          if (k % 4 === 0) continue;
          const elf = k % 3 === 0;
          const facing = k % 2 ? 1 : -1;
          const px = wx + facing * 0.3;
          const zz = z * 1.04;
          inside.box(0.3, 0.75, 0.2, SHADE, { x: px, y: C_FLOOR + 0.795, z: zz });
          inside.sphere(0.11, SHADE, { x: px, y: C_FLOOR + 1.27, z: zz }, 8, 6);
          if (elf) inside.cone(0.1, 0.24, SHADE, { x: px - 0.03, y: C_FLOOR + 1.47, z: zz, rz: 0.3 }, 5);
          else inside.cyl(0.11, 0.12, 0.08, SHADE, { x: px, y: C_FLOOR + 1.39, z: zz }, 8);
          if (k % 2)
            this.wavers.push({
              car,
              at: new Vector3(px + 0.17, C_FLOOR + 0.98, z * 1.1),
              side: z,
              phase: k * 1.7,
            });
        }
      const lights = new GeoBuilder();
      const BULBS = [0xff3b30, 0x34c759, 0xffd23f, 0x32ade6];
      for (const z of [-1, 1])
        for (let i = 0; i < 9; i++)
          lights.sphere(
            0.06,
            BULBS[(i + (z > 0 ? 2 : 0)) % BULBS.length]!,
            { x: x0 + 0.3 + (i * (x1 - x0 - 0.6)) / 8, y: C_EAVE, z: z * (C_HALF + 0.1) },
            6,
            4,
          );
      g.add(new Mesh(lights.build()!, MAT.glow));
    }
    // Tail lamps on the back of the last coach (they glow red).
    let tail: Mesh | null = null;
    if (last) {
      const t = new GeoBuilder();
      for (const z of [-0.7, 0.7]) {
        b.box(0.14, 0.24, 0.2, DARK, { x: x0 - 0.1, y: 1.55, z });
        b.box(0.18, 0.03, 0.24, DARK, { x: x0 - 0.1, y: 1.68, z });
        t.cyl(0.075, 0.075, 0.03, 0xffffff, { x: x0 - 0.18, y: 1.55, z, rz: Math.PI / 2 }, 12);
      }
      tail = new Mesh(t.build()!, this.tailMat);
    }
    const body = new Mesh(indexed(b.build()!), kit.body);
    this.watch(body);
    g.add(body);
    g.add(
      shadowProxy(
        [
          [0, C_FLOOR - 0.2],
          [C_HALF, C_FLOOR - 0.2],
          [C_HALF, C_EAVE],
          [0.6, C_EAVE + 0.55],
          [0, C_EAVE + 0.58],
        ],
        x0,
        x1,
      ),
    );
    const glassMesh = new Mesh(indexed(glass.build()!), kit.glass);
    g.add(glassMesh);
    // The plain look far away: two-tone boxes, gold lines, roof, windows lit at night.
    const fb = new GeoBuilder();
    const fw = new GeoBuilder();
    {
      const segs: [number, number][] = [
        [x0, doorways[0]![0]],
        [doorways[0]![1], doorways[1]![0]],
        [doorways[1]![1], x1],
      ];
      fb.box(x1 - x0 - 0.1, 0.16, 2.24, DARK, { y: C_FLOOR - 0.14 });
      fb.box(x1 - x0, C_WAIST - C_FLOOR + 0.08, 2 * C_HALF, s.coachLower, {
        y: (C_WAIST + C_FLOOR - 0.08) / 2,
      });
      fb.box(x1 - x0, C_EAVE - C_WAIST, 2 * C_HALF, s.coach, { y: (C_EAVE + C_WAIST) / 2 });
      for (const z of [-1, 1]) {
        for (const [a, c] of segs) {
          fb.box(c - a - 0.004, 0.04, 0.012, s.trim, { x: (a + c) / 2, y: C_WAIST, z: z * (C_HALF + 0.006) });
          if (s.coachBand !== undefined)
            fb.box(c - a - 0.004, 0.18, 0.011, s.coachBand, {
              x: (a + c) / 2,
              y: C_EAVE - 0.12,
              z: z * (C_HALF + 0.0055),
            });
        }
        for (const wx of C_WIN_X)
          fw.box(C_WIN_W, C_WIN[1] - C_WIN[0], 0.006, 0xffffff, {
            x: wx,
            y: (C_WIN[0] + C_WIN[1]) / 2,
            z: z * (C_HALF + 0.004),
          });
      }
      fb.box(x1 - x0 + 0.12, 0.2, 2 * C_HALF + 0.12, s.coachRoof, { y: C_EAVE + 0.1 });
      fb.box(x1 - x0 - 1.0, 0.24, 1.18, s.coachRoof, { y: C_EAVE + 0.31 });
      if (last)
        for (const z of [-0.7, 0.7]) {
          fb.box(0.14, 0.24, 0.2, DARK, { x: x0 - 0.1, y: 1.55, z });
          fb.box(0.18, 0.03, 0.24, DARK, { x: x0 - 0.1, y: 1.68, z });
        }
      for (const sx of [-1, 1]) {
        fb.box(0.14, 0.24, 2.3, DARK, { x: sx * (x1 + 0.05), y: 0.95 });
        for (const z of [-0.8, 0.8])
          fb.cyl(0.17, 0.17, 0.36, STEEL, { x: sx * (L - 0.04), y: 0.95, z, rz: Math.PI / 2 }, 6);
        if (!(last && sx < 0) && !(firstCoach && sx > 0))
          fb.box(0.2, 1.9, 1.2, 0x2a2e35, { x: sx * (x1 + 0.1), y: C_FLOOR + 0.98 });
      }
    }
    this.addFar(g, [body, glassMesh], fb, fw);
    const ins = inside.build();
    this.addInside(g, ins && indexed(ins));
    if (tail) g.add(tail);
    // Doors: one leaf per doorway and side, all of them instanced for the train (see setDoors).
    return { group: g, doors: DOORS_MARK, doorX: COACH_DOOR_X, pantograph: null };
  }

  /** A coach door leaf with its drop light and brass handle, outer face at z = 0. */
  private leafGeometry(): { body: BufferGeometry; glass: BufferGeometry } {
    const s = this.steam;
    const w = COACH_DOORS.leafW;
    const h = COACH_DOORS.leafH;
    const sh = new Shape();
    sh.moveTo(-w / 2, -h / 2);
    sh.lineTo(w / 2, -h / 2);
    sh.lineTo(w / 2, h / 2);
    sh.lineTo(-w / 2, h / 2);
    sh.closePath();
    const win = { x0: -w / 2 + 0.08, x1: w / 2 - 0.08, y0: h / 2 - 0.72, y1: h / 2 - 0.12 };
    const hole = new Path();
    roundRect(hole, win.x0, win.y0, win.x1, win.y1, 0.06);
    sh.holes.push(hole);
    const b = new GeoBuilder();
    const leaf = new ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 3 });
    leaf.translate(0, 0, -0.05);
    b.add(leaf, s.coachLower);
    b.box(w - 0.08, 0.025, 0.01, s.trim, { y: win.y0 - 0.12, z: 0.004 });
    b.box(0.03, 0.18, 0.04, BRASS, { x: w / 2 - 0.08, y: -0.05, z: 0.02 });
    b.box(w - 0.06, 0.4, 0.008, shade(s.coachLower, 1.25), { y: -h / 2 + 0.45, z: 0.003 });
    const gl = new GeoBuilder();
    gl.addPainted(
      pane(win.x0 + 0.01, win.x1 - 0.01, win.y0 + 0.01, win.y1 - 0.01, -0.03, 1, ...this.paneTint()),
    );
    const body = indexed(b.build()!);
    const glass = indexed(gl.build()!);
    this.owned.push(body, glass);
    return { body, glass };
  }

  /** Stickers on the coaches' lower panels, where the workshop's picture shows them (see stickerSlots). */
  override putStickers(ids: readonly StickerId[]): void {
    const coaches = this.cars.filter((c) => c.doors);
    const slots = stickerSlots(this.steam, ids.length);
    ids.forEach((id, i) => {
      const slot = slots[i];
      const car = slot && coaches[slot.car];
      const mat = decalMaterial(id);
      if (!car || !mat) return;
      for (const z of [-1, 1]) {
        const m = new Mesh(DECAL_GEO, mat);
        // In front of the beading and the gold lines.
        m.position.set(slot.x, (C_FLOOR + C_WAIST) / 2, z * (C_HALF + 0.018));
        m.rotation.y = z > 0 ? 0 : Math.PI;
        m.scale.setScalar(0.85);
        car.group.add(m);
      }
    });
  }

  // ---------- every frame ----------

  protected override setDoors(open: number, side: number): void {
    if (!this.leaves) return;
    const o = Math.max(0, Math.min(1, open));
    const slide = o * COACH_DOORS.leafW * 0.92;
    let k = 0;
    this.leaves.begin();
    this.leavesR.begin();
    for (let ci = 0; ci < this.cars.length; ci++) {
      const car = this.cars[ci]!;
      if (!car.doors) continue;
      const near = this.carNear[ci] ?? true;
      for (const dx of COACH_DOOR_X)
        for (const z of [-1, 1])
          for (const lr of [-1, 1]) {
            // Two leaves per doorway, sliding apart.
            const opens = z === side;
            tM.makeRotationY(z > 0 ? 0 : Math.PI).setPosition(
              dx + lr * (COACH_DOORS.leafW / 2 + (opens ? slide : 0)),
              C_FLOOR + COACH_DOORS.leafH / 2,
              // Closed, the leaves sit flush; opening, they step out onto their runners first.
              z * (C_HALF + (opens ? 0.06 * Math.min(1, o * 5) : 0)),
            );
            const m = tM2.multiplyMatrices(car.group.matrixWorld, tM);
            // The leaf's handle (at its +x edge) goes where the two leaves meet.
            (lr * z < 0 ? this.leaves : this.leavesR).put(m, near);
            if (near) this.leafGlass.setMatrixAt(k++, m);
          }
    }
    this.leaves.end();
    this.leavesR.end();
    this.leafGlass.count = k;
    this.leafGlass.visible = k > 0;
    this.leafGlass.instanceMatrix.needsUpdate = true;
  }

  protected override animate(u: TrainUpdate): void {
    super.animate(u);
    const kit = this.kit;
    const f = 0.75 + 0.25 * Math.sin(u.time * 13) * Math.sin(u.time * 7.3);
    kit.fire.color.setRGB(1 * f, 0.55 * f, 0.18 * f);
    // The insides of the coaches only near the camera.
    for (const it of this.insides) {
      const d = this.cam.distanceTo(this.cars[it.car]!.group.position);
      const show = !simpleLook() && (it.shown ? d < INSIDE_OUT : d < INSIDE_IN);
      if (show !== it.shown) it.mesh.visible = show;
      it.shown = show;
    }
    // Each car in its detailed look near the camera, in plain shapes far away or on a weak device.
    const simple = simpleLook();
    for (let i = 0; i < this.cars.length; i++) {
      const d = this.cam.distanceTo(this.cars[i]!.group.position);
      const was = this.carNear[i] ?? true;
      this.carNear[i] = !simple && (!isFinite(d) || (was ? d < FAR_OUT : d < FAR_IN));
    }
    for (const l of this.lods) {
      const near = this.carNear[l.car]!;
      if (l.near[0]!.visible === near) continue;
      for (const m of l.near) m.visible = near;
      for (const m of l.far) m.visible = !near;
    }
    {
      const gear = this.gear;
      const locoNear = this.carNear[0]!;
      const tenderNear = this.carNear[1] ?? true;
      gear.drivers.visible = gear.small.visible = gear.rods.visible = locoNear;
      gear.far[0]!.visible = gear.far[1]!.visible = !locoNear;
      if (gear.tender) {
        gear.tender.visible = tenderNear;
        gear.far[2]!.visible = !tenderNear;
      }
    }
    // Coach bogies turn under the coaches; their wheels roll.
    const spin = -this.travelled / C_WHEEL_R;
    this.bogies.begin();
    this.bogieWheels.begin();
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i]!;
      if (!car.doors) continue;
      const near = this.carNear[i]!;
      const sc = u.sFront - L - i * (CAR_LENGTH + CAR_GAP);
      const inv = tQ.copy(car.group.quaternion).invert();
      for (const bx of [BOGIE, -BOGIE]) {
        const centre = u.track.pointAt(sc + bx, tA);
        const ahead = u.track
          .pointAt(sc + bx + 0.6, tB)
          .sub(u.track.pointAt(sc + bx - 0.6, tC))
          .normalize()
          .applyQuaternion(inv);
        const local = car.group.worldToLocal(centre.setY(centre.y + RAIL_TOP));
        tM.makeRotationY(Math.atan2(-ahead.z, ahead.x));
        tM2.makeRotationZ(Math.asin(Math.max(-1, Math.min(1, ahead.y))));
        tM.multiply(tM2).setPosition(local.x, local.y, local.z);
        const bogie = tM2.multiplyMatrices(car.group.matrixWorld, tM);
        this.bogies.put(bogie, near);
        // (Far away the bogie's own plain wheels stand in for these.)
        if (near)
          for (let a = 0; a < 2; a++) {
            tM3.makeRotationZ(spin).setPosition(a === 0 ? C_AXLE_X : -C_AXLE_X, C_WHEEL_R, 0);
            this.bogieWheels.put(tM3.premultiply(bogie), true);
          }
      }
    }
    this.bogies.end();
    this.bogieWheels.end();
  }

  override update(u: TrainUpdate): void {
    super.update(u);
    const k = this.windowMat.emissiveIntensity;
    const warm = this.steam.express;
    this.kit.glass.emissiveIntensity = k * (warm ? 0.95 : 0.5);
    this.kit.inside.emissiveIntensity = k * (warm ? 0.85 : 0.45);
  }
}
