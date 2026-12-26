import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { GeoBuilder } from './kit';
import { MAT } from './materials';
import { Smoke } from './smoke';
import { GAUGE_HALF } from './trackView';
import {
  BOGIE,
  CAR_GAP,
  CAR_LENGTH,
  TrainBase,
  type CarView,
  type DoorSpec,
  type TrainLook,
  type TrainUpdate,
} from './train';
import type { SteamSet } from './trainSets';

const L = CAR_LENGTH / 2;
export const BOILER_R = 0.8;
export const WHEEL_Z = GAUGE_HALF + 0.07;
const DARK = 0x2a2b30;
const STEEL = 0x9aa1aa;
/** Coach doors: an old-fashioned narrow doorway at each end of the coach. */
export const COACH_DOORS: DoorSpec = { leafW: 0.42, leafH: 1.72, bottom: 1.08, halfWidth: 1.2 };
export const COACH_DOOR_X = [-2.2, 2.2];
/** Exhaust beats per turn of the driving wheels (a gentle "ch-ch" for small ears). */
const BEATS_PER_TURN = 2;

const tM = new Matrix4();
const tQ = new Quaternion();
const tP = new Vector3();
const tS = new Vector3();
const tV = new Vector3();
const tF = new Vector3();
const Z = new Vector3(0, 0, 1);

/** Layout of a locomotive: where its wheels, boiler and chimney are. */
export interface LocoLayout {
  driverR: number;
  driverX: number[];
  /** Small carrying wheels (static). */
  smallX: number[];
  smallR: number;
  /** Top of the running board above the wheels. */
  deck: number;
  boilerY: number;
  /** Top of the chimney, where the smoke comes out (car space). */
  chimney: Vector3;
  /** The whistle in front of the cab. */
  whistle: Vector3;
  /** Front of the piston cylinders, where the main rod slides, and their height. */
  crossheadX: number;
  cylinderY: number;
}

function layout(set: SteamSet): LocoLayout {
  const three = set.drivers === 3;
  const driverR = three ? 0.58 : 0.72;
  const deck = driverR * 2 + 0.14;
  const boilerY = deck + BOILER_R + 0.06;
  const top = boilerY + BOILER_R;
  const chimneyH: Record<SteamSet['chimney'], number> = {
    stack: 1.05,
    balloon: 1.0,
    capped: 0.55,
    bell: 0.85,
  };
  return {
    driverR,
    driverX: three ? [1.5, 0.2, -1.1] : [0.5, -1.2],
    smallX: three ? [-2.45] : [2.5, 1.72, -2.45],
    smallR: three ? 0.36 : 0.34,
    deck,
    boilerY,
    chimney: new Vector3(L - 0.75, top + chimneyH[set.chimney], 0),
    whistle: new Vector3(-0.95, top + 0.55, 0),
    crossheadX: three ? 2.55 : 2.15,
    cylinderY: three ? driverR + 0.05 : 1.0,
  };
}

/** A driving wheel lying in the x-y plane: rim, spokes, counterweight and crank pin. */
function driverGeometry(r: number, wheel: number): GeoBuilder {
  const b = new GeoBuilder();
  b.cyl(r, r, 0.12, wheel, { rx: Math.PI / 2 }, 16);
  b.cyl(r * 0.82, r * 0.82, 0.14, DARK, { rx: Math.PI / 2 }, 16);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.box(r * 0.78, 0.07, 0.16, wheel, { x: Math.cos(a) * r * 0.42, y: Math.sin(a) * r * 0.42, rz: a });
  }
  b.box(r * 0.5, r * 0.42, 0.17, wheel, { x: -r * 0.5 });
  b.cyl(0.14, 0.14, 0.2, wheel, { rx: Math.PI / 2 }, 8);
  b.cyl(0.07, 0.07, 0.3, STEEL, { x: r * 0.48, z: 0.12, rx: Math.PI / 2 }, 6);
  return b;
}

const EXPRESS_BULBS = [0xff3b30, 0x34c759, 0xffd23f, 0x32ade6] as const;

/**
 * What makes the Christmas express's engine look big and strong: a large
 * round head lamp on the smokebox, a brass bell on the boiler, a wreath on
 * the smokebox door and handrails along the boiler (all our own design).
 */
function expressLoco(b: GeoBuilder, s: SteamSet, L: number, top: number, boilerY: number): void {
  // The big head lamp, its housing and a visor.
  b.cyl(0.3, 0.34, 0.55, s.smokebox, { x: L - 0.2, y: top + 0.32, rz: Math.PI / 2 }, 12);
  b.cyl(0.36, 0.36, 0.06, s.trim, { x: L + 0.07, y: top + 0.32, rz: Math.PI / 2 }, 12);
  b.box(0.3, 0.05, 0.6, s.smokebox, { x: L + 0.02, y: top + 0.66 });
  // The bell in its yoke.
  b.box(0.08, 0.35, 0.5, s.smokebox, { x: 0.05, y: top + 0.15 });
  b.cone(0.22, 0.32, 0xd4a537, { x: 0.05, y: top + 0.42 }, 10);
  b.sphere(0.07, 0xd4a537, { x: 0.05, y: top + 0.6 }, 6, 4);
  // A wreath with a red bow on the smokebox door.
  b.torus(0.32, 0.1, 0x1d5e3a, { x: L - 0.16, y: boilerY, ry: Math.PI / 2 }, Math.PI * 2, 6, 14);
  for (const z of [-0.09, 0.09]) b.sphere(0.08, 0xd8342b, { x: L - 0.1, y: boilerY - 0.3, z, sz: 1.4 }, 6, 4);
  // Handrails along the boiler.
  for (const z of [-1, 1])
    b.box(3.2, 0.04, 0.04, s.trim, { x: 0.4, y: boilerY + 0.35, z: z * (BOILER_R + 0.08) });
}

/** Old-fashioned steam train: locomotive, tender and coaches; it smokes and has no pantograph. */
export class SteamTrain extends TrainBase {
  readonly electric = false;
  readonly smoke = new Smoke();
  protected readonly loco: LocoLayout;
  protected wheels: InstancedMesh;
  protected rods: InstancedMesh;
  protected travelled = 0;
  private beatAcc = 0;
  private idleAcc = 0;
  private whistleLeft = 0;
  private hissLeft = 0;
  private hissAcc = 0;
  private whistleAcc = 0;
  /** Exhaust beats since the game last asked (for the "ch-ch" sound). */
  private beats = 0;
  /** The Christmas express's chimney, apart so it can grow out of the boiler when a train turns into it. */
  protected chimneyMesh: Mesh | null = null;
  /** The express's cab glowing from the firebox (it flickers). */
  private fireMat: MeshBasicMaterial | null = null;
  /** Passengers and elves in the express's windows: their waving arms (one instanced mesh, world space). */
  private arms: InstancedMesh | null = null;
  protected readonly wavers: { car: number; at: Vector3; side: number; phase: number }[] = [];

  constructor(
    readonly steam: SteamSet,
    look: TrainLook = {},
  ) {
    super(steam, look);
    // Stickers on the coaches' lower panels.
    this.stickerY = 1.25;
    this.loco = layout(steam);
    this.effects.add(this.smoke.mesh);
    this.owned.push(this.smoke);

    for (let i = 0; i < steam.cars; i++) {
      const g = new Group();
      const kind = i === 0 ? 'loco' : i === 1 && steam.tender ? 'tender' : 'coach';
      const last = i === steam.cars - 1;
      let view: CarView;
      if (kind === 'loco') view = this.buildLoco(g);
      else if (kind === 'tender') view = this.buildTender(g);
      else view = this.buildCoach(g, last);
      this.group.add(g);
      this.cars.push(view);
    }

    // Rotating driving wheels and the rods that link them: two draw calls for the whole engine.
    const wg = driverGeometry(this.loco.driverR, steam.wheels).build()!;
    this.wheels = new InstancedMesh(wg, MAT.scenery, this.loco.driverX.length * 2);
    this.wheels.frustumCulled = false;
    const rodMat = new MeshLambertMaterial({ color: 0xb8bec6, flatShading: true });
    const rodGeo = new BoxGeometry(1, 1, 1);
    this.owned.push(rodMat, rodGeo);
    this.rods = new InstancedMesh(rodGeo, rodMat, 4);
    this.rods.frustumCulled = false;
    this.cars[0]!.group.add(this.wheels, this.rods);

    this.mountHeadlight(L + 0.1, this.loco.boilerY + BOILER_R + 0.15);
    this.setDoors(0, 0);
    this.animateWheels();
    // The Christmas express: warm light in every window, day and night, and the waving arms
    // made now (their shader is compiled before the ride with the rest of the express).
    if (steam.express) {
      this.windowGlow = 0.9;
      this.wave(0);
    }
  }

  /**
   * Passengers and elves in the express's lit windows, as dark shapes against
   * the light; some wave (their arms move, see `wave`).
   */
  private windowPeople(b: GeoBuilder, car: number): void {
    const SHADE = 0x3a2a26;
    let k = car * 7;
    for (const z of [-1, 1])
      for (const x of [-1.35, -0.45, 0.45, 1.35]) {
        k++;
        if (k % 4 === 0) continue;
        const elf = k % 3 === 0;
        const zz = z * 1.24;
        b.box(0.36, 0.16, 0.02, SHADE, { x, y: 2.06, z: zz });
        b.box(0.2, 0.22, 0.02, SHADE, { x, y: 2.24, z: zz });
        b.cyl(0.11, 0.11, 0.02, SHADE, { x, y: 2.42, z: zz, rx: Math.PI / 2 }, 10);
        // An elf's pointy hat, or a woolly hat with a bobble.
        if (elf) b.cone(0.1, 0.24, SHADE, { x: x - 0.03, y: 2.62, z: zz, rz: 0.3 }, 4);
        else b.cyl(0.11, 0.12, 0.08, SHADE, { x, y: 2.53, z: zz }, 8);
        if (k % 2) this.wavers.push({ car, at: new Vector3(x + 0.16, 2.12, zz), side: z, phase: k * 1.7 });
      }
  }

  /** The waving arms in the express's windows follow their coaches. */
  private wave(time: number): void {
    if (!this.wavers.length) return;
    if (!this.arms) {
      const geo = new BoxGeometry(0.06, 0.3, 0.02);
      geo.translate(0, 0.15, 0);
      const mat = new MeshBasicMaterial({ color: 0x3a2a26 });
      this.owned.push(geo, mat);
      this.arms = new InstancedMesh(geo, mat, this.wavers.length);
      this.arms.frustumCulled = false;
      this.effects.add(this.arms);
    }
    this.wavers.forEach((w, i) => {
      const car = this.cars[w.car]!.group;
      tV.copy(w.at);
      tQ.setFromAxisAngle(Z, -0.3 + Math.sin(time * 6 + w.phase) * 0.55);
      tM.compose(tV, tQ, tS.set(1, 1, 1)).premultiply(car.matrixWorld);
      // A car shrunk away (while the train changes) takes its arms along.
      if (car.scale.x < 0.5) tM.makeScale(0, 0, 0);
      this.arms!.setMatrixAt(i, tM);
    });
    this.arms.instanceMatrix.needsUpdate = true;
  }

  /** The Christmas express's chimney grows out of the boiler (0: none yet, 1: whole). */
  growChimney(k: number): void {
    if (!this.chimneyMesh) return;
    const c = Math.max(0.001, k);
    this.chimneyMesh.scale.set(Math.min(1, 0.4 + c * 0.6), c, Math.min(1, 0.4 + c * 0.6));
  }

  /** Where the smoke comes out (world space): the Christmas express sparks from there. */
  chimneyTop(out: Vector3): Vector3 {
    return this.chimneyWorld(out);
  }

  protected buildLoco(g: Group): CarView {
    const s = this.steam;
    const lo = this.loco;
    const b = new GeoBuilder();
    const top = lo.boilerY + BOILER_R;
    // Frame, running board and buffer beam with buffers.
    b.box(CAR_LENGTH - 0.4, 0.5, 1.3, DARK, { y: lo.deck - 0.45 });
    b.box(CAR_LENGTH - 0.1, 0.12, 2.3, DARK, { y: lo.deck - 0.06 });
    b.box(0.22, 0.5, 2.4, 0xc0392b, { x: L - 0.05, y: lo.deck - 0.4 });
    for (const z of [-0.8, 0.8]) {
      b.cyl(0.1, 0.1, 0.35, STEEL, { x: L + 0.2, y: lo.deck - 0.4, z, rz: Math.PI / 2 }, 8);
      b.cyl(0.18, 0.18, 0.05, STEEL, { x: L + 0.38, y: lo.deck - 0.4, z, rz: Math.PI / 2 }, 10);
    }
    // Boiler with brass bands, smokebox and its round door.
    const boilerLen = 3.3;
    const boilerX = 0.62;
    b.cyl(BOILER_R, BOILER_R, boilerLen, s.boiler, { x: boilerX, y: lo.boilerY, rz: Math.PI / 2 }, 16);
    for (const bx of [boilerX - 1.2, boilerX, boilerX + 1.2])
      b.cyl(BOILER_R + 0.025, BOILER_R + 0.025, 0.09, s.trim, { x: bx, y: lo.boilerY, rz: Math.PI / 2 }, 16);
    b.cyl(
      BOILER_R + 0.04,
      BOILER_R + 0.04,
      0.95,
      s.smokebox,
      { x: L - 0.75, y: lo.boilerY, rz: Math.PI / 2 },
      16,
    );
    b.cyl(
      BOILER_R * 0.82,
      BOILER_R * 0.82,
      0.08,
      0x3a3c42,
      { x: L - 0.25, y: lo.boilerY, rz: Math.PI / 2 },
      16,
    );
    b.cyl(0.06, 0.06, 0.12, STEEL, { x: L - 0.18, y: lo.boilerY, rz: Math.PI / 2 }, 6);
    // Chimney: each set has its own shape (the express's apart, see growChimney).
    const cx = lo.chimney.x;
    const main = b;
    const chim = s.express ? new GeoBuilder() : b;
    {
      const b = chim;
      switch (s.chimney) {
        case 'stack':
          b.cyl(0.25, 0.28, 1.0, s.smokebox, { x: cx, y: top + 0.45 }, 10);
          b.cyl(0.36, 0.33, 0.16, s.trim, { x: cx, y: top + 0.98 }, 10);
          break;
        case 'balloon':
          b.cyl(0.22, 0.24, 0.55, s.smokebox, { x: cx, y: top + 0.25 }, 10);
          b.cyl(0.62, 0.24, 0.5, s.smokebox, { x: cx, y: top + 0.75 }, 10);
          b.cyl(0.66, 0.66, 0.1, s.trim, { x: cx, y: top + 1.0 }, 12);
          break;
        case 'capped':
          b.cyl(0.3, 0.32, 0.5, s.smokebox, { x: cx, y: top + 0.22 }, 10);
          b.cyl(0.42, 0.4, 0.14, s.trim, { x: cx, y: top + 0.5 }, 10);
          break;
        default:
          b.cyl(0.4, 0.26, 0.8, s.smokebox, { x: cx, y: top + 0.4 }, 10);
          b.cyl(0.44, 0.44, 0.1, s.trim, { x: cx, y: top + 0.82 }, 10);
          break;
      }
    }
    if (s.express) {
      // Grows from where it stands on the boiler.
      const geo = chim.build()!;
      geo.translate(-cx, -top, 0);
      this.chimneyMesh = new Mesh(geo, MAT.scenery);
      this.chimneyMesh.position.set(cx, top, 0);
      this.chimneyMesh.castShadow = true;
      g.add(this.chimneyMesh);
      expressLoco(main, s, L, top, lo.boilerY);
    }
    // Steam dome, sand dome and the brass whistle in front of the cab.
    b.cyl(0.34, 0.38, 0.38, s.trim, { x: 0.75, y: top + 0.1 }, 12);
    b.sphere(0.34, s.trim, { x: 0.75, y: top + 0.3, sy: 0.6 }, 10, 6);
    b.cyl(0.26, 0.3, 0.3, s.boiler, { x: -0.25, y: top + 0.06 }, 10);
    b.cyl(0.05, 0.05, 0.35, STEEL, { x: lo.whistle.x, y: top + 0.18 }, 6);
    b.cyl(0.09, 0.09, 0.3, 0xd4a537, { x: lo.whistle.x, y: top + 0.42 }, 8);
    b.cone(0.1, 0.12, 0xd4a537, { x: lo.whistle.x, y: top + 0.62 }, 8);
    // Head lamp on top of the smokebox front.
    b.box(0.3, 0.3, 0.32, DARK, { x: L - 0.05, y: top + 0.12 });
    // Piston cylinders.
    for (const z of [-1, 1])
      b.cyl(
        0.3,
        0.3,
        0.9,
        DARK,
        { x: lo.crossheadX + 0.1, y: lo.cylinderY, z: z * 1.0, rz: Math.PI / 2 },
        10,
      );
    // Firebox between the boiler and the cab.
    b.box(0.5, 1.3, 1.5, s.boiler, { x: -1.1, y: lo.boilerY - 0.1 });
    // Small wheels (leading bogie, trailing axle) and their frame.
    for (const x of lo.smallX)
      for (const z of [-1, 1])
        b.cyl(lo.smallR, lo.smallR, 0.12, s.wheels, { x, y: lo.smallR, z: z * WHEEL_Z, rx: Math.PI / 2 }, 12);
    // Cow catcher.
    if (s.cowcatcher)
      for (let k = -3; k <= 3; k++)
        b.box(0.08, 0.08, 0.9, s.trim, { x: L + 0.45, y: 0.4, z: k * 0.32, rz: 0.75, ry: k * 0.12 });
    // Tank engine: side water tanks and a coal bunker.
    if (!s.tender) {
      for (const z of [-1, 1]) b.box(2.4, 1.05, 0.42, s.boiler, { x: 0.45, y: lo.deck + 0.55, z: z * 0.98 });
      for (const z of [-1, 1]) b.box(2.42, 0.07, 0.44, s.trim, { x: 0.45, y: lo.deck + 0.82, z: z * 0.98 });
    }
    // Cab with windows, roof and a lining stripe.
    const cabX = -L + 0.95;
    const cabH = 1.85;
    b.box(1.7, cabH, 2.3, s.cab, { x: cabX, y: lo.deck + cabH / 2 });
    b.box(1.95, 0.12, 2.55, s.roof, { x: cabX, y: lo.deck + cabH + 0.06 });
    if (s.express) {
      // The firebox's glow fills the cab: its windows shine orange and flicker.
      this.fireMat = new MeshBasicMaterial({ color: 0xff8a2a });
      this.owned.push(this.fireMat);
      const fire = new GeoBuilder();
      for (const z of [-1, 1])
        fire.box(0.8, 0.62, 0.04, 0xffffff, { x: cabX - 0.1, y: lo.deck + 1.3, z: z * 1.17 });
      fire.box(0.04, 0.5, 1.6, 0xffffff, { x: cabX - 0.86, y: lo.deck + 1.3 });
      g.add(new Mesh(fire.build()!, this.fireMat));
    }
    for (const z of [-1, 1]) {
      b.box(0.8, 0.62, 0.04, 0x17212e, { x: cabX - 0.1, y: lo.deck + 1.3, z: z * 1.16 });
      b.box(1.72, 0.07, 0.04, s.trim, { x: cabX, y: lo.deck + 0.7, z: z * 1.17 });
    }
    for (const z of [-0.6, 0.6])
      b.cyl(0.2, 0.2, 0.04, 0x17212e, { x: cabX + 0.86, y: lo.deck + 1.35, z, rz: Math.PI / 2 }, 10);
    const mesh = new Mesh(b.build()!, MAT.scenery);
    mesh.castShadow = true;
    g.add(mesh);

    // Lit head lamp (the express's big round one on top of the smokebox).
    const lamp = new GeoBuilder();
    if (s.express) lamp.cyl(0.27, 0.27, 0.04, 0xffffff, { x: L + 0.09, y: top + 0.32, rz: Math.PI / 2 }, 14);
    else lamp.box(0.04, 0.2, 0.2, 0xffffff, { x: L + 0.12, y: top + 0.12 });
    lamp.box(0.04, 0.16, 0.16, 0xffffff, { x: L + 0.2, y: lo.deck - 0.4, z: 0 });
    g.add(new Mesh(lamp.build()!, this.headMat));
    this.addHalo(g, L + 0.3, top + (s.express ? 0.32 : 0.12), 0);
    this.addHalo(g, L + 0.35, lo.deck - 0.4, 0);
    return { group: g, doors: null, doorX: [], pantograph: null };
  }

  protected buildTender(g: Group): CarView {
    const s = this.steam;
    const b = new GeoBuilder();
    b.box(CAR_LENGTH - 0.6, 0.35, 1.6, DARK, { y: 0.9 });
    b.box(CAR_LENGTH - 0.5, 1.45, 2.35, s.boiler, { y: 1.8 });
    b.box(CAR_LENGTH - 0.45, 0.1, 2.4, s.trim, { y: 2.55 });
    for (const z of [-1, 1]) b.box(CAR_LENGTH - 0.8, 0.07, 0.04, s.trim, { y: 1.6, z: z * 1.18 });
    // Heap of coal.
    for (let k = -2; k <= 2; k++) b.dodeca(0.55, 0x17181b, { x: k * 0.95, y: 2.6, sy: 0.55, ry: k });
    for (const x of [-1.9, 0, 1.9])
      for (const z of [-1, 1])
        b.cyl(0.45, 0.45, 0.12, s.wheels, { x, y: 0.45, z: z * WHEEL_Z, rx: Math.PI / 2 }, 12);
    for (const sx of [-1, 1])
      for (const z of [-0.8, 0.8])
        b.cyl(0.1, 0.1, 0.3, STEEL, { x: sx * (L - 0.05), y: 0.95, z, rz: Math.PI / 2 }, 8);
    const mesh = new Mesh(b.build()!, MAT.scenery);
    mesh.castShadow = true;
    g.add(mesh);
    return { group: g, doors: null, doorX: [], pantograph: null };
  }

  protected buildCoach(g: Group, last: boolean): CarView {
    const s = this.steam;
    const b = new GeoBuilder();
    const bottom = COACH_DOORS.bottom;
    const top = 2.95;
    const mid = 1.75;
    // Underframe, bogies and buffers.
    b.box(CAR_LENGTH - 0.6, 0.28, 1.9, DARK, { y: bottom - 0.18 });
    for (const bx of [-BOGIE, BOGIE]) {
      b.box(1.7, 0.25, 1.75, DARK, { x: bx, y: 0.55 });
      for (const wx of [-0.55, 0.55])
        for (const z of [-1, 1])
          b.cyl(0.36, 0.36, 0.12, 0x4a4f57, { x: bx + wx, y: 0.36, z: z * WHEEL_Z, rx: Math.PI / 2 }, 10);
    }
    for (const sx of [-1, 1])
      for (const z of [-0.8, 0.8])
        b.cyl(0.1, 0.1, 0.3, STEEL, { x: sx * (L - 0.05), y: 0.95, z, rz: Math.PI / 2 }, 8);
    // Two-tone body with a lining stripe.
    b.box(CAR_LENGTH - 0.3, mid - bottom, 2.4, s.coachLower, { y: (bottom + mid) / 2 });
    b.box(CAR_LENGTH - 0.3, top - mid, 2.4, s.coach, { y: (mid + top) / 2 });
    for (const z of [-1, 1]) b.box(CAR_LENGTH - 0.28, 0.06, 0.04, s.trim, { y: mid, z: z * 1.21 });
    // The seaside train's band of colour above the windows, like a beach hut's.
    if (s.coachBand !== undefined)
      for (const z of [-1, 1]) b.box(CAR_LENGTH - 0.28, 0.2, 0.04, s.coachBand, { y: 2.78, z: z * 1.215 });
    // Clerestory roof.
    b.box(CAR_LENGTH - 0.1, 0.14, 2.6, s.coachRoof, { y: top + 0.07 });
    b.box(CAR_LENGTH - 1.2, 0.3, 1.2, s.coachRoof, { y: top + 0.29 });
    b.box(CAR_LENGTH - 1.25, 0.12, 1.22, 0x1f2a36, { y: top + 0.24 });
    // Dark doorways behind the leaves and the end platforms' handrails.
    for (const dx of COACH_DOOR_X)
      for (const z of [-1, 1])
        b.box(COACH_DOORS.leafW * 2, COACH_DOORS.leafH, 0.05, 0x1a1f27, {
          x: dx,
          y: bottom + COACH_DOORS.leafH / 2 + 0.02,
          z: z * (COACH_DOORS.halfWidth - 0.01),
        });
    if (!last) b.box(0.5, 1.9, 1.4, 0x2b2f36, { x: -L - CAR_GAP / 2, y: 2.0 });
    // The express's passengers and elves in its windows, part of the coach (one draw call).
    if (s.express) this.windowPeople(b, this.cars.length);
    const mesh = new Mesh(b.build()!, MAT.scenery);
    mesh.castShadow = true;
    g.add(mesh);
    // The Christmas express: a string of coloured lights along both edges of the roof.
    if (s.express) {
      const lights = new GeoBuilder();
      for (const z of [-1, 1])
        for (let k = 0; k < 9; k++)
          lights.sphere(
            0.07,
            EXPRESS_BULBS[(k + (z > 0 ? 2 : 0)) % EXPRESS_BULBS.length]!,
            {
              x: -L + 0.45 + k * ((CAR_LENGTH - 0.9) / 8),
              y: top + 0.05,
              z: z * 1.3,
            },
            5,
            4,
          );
      g.add(new Mesh(lights.build()!, MAT.glow));
    }

    // Windows lit at night.
    const w = new GeoBuilder();
    for (const z of [-1, 1])
      for (const x of [-1.35, -0.45, 0.45, 1.35])
        w.box(0.62, 0.68, 0.04, 0xffffff, { x, y: 2.3, z: z * 1.215 });
    g.add(new Mesh(w.build()!, this.windowMat));
    if (last) {
      const tail = new GeoBuilder();
      tail.box(0.06, 0.22, 0.22, 0xffffff, { x: -L - 0.02, y: 1.35, z: 0.7 });
      tail.box(0.06, 0.22, 0.22, 0xffffff, { x: -L - 0.02, y: 1.35, z: -0.7 });
      g.add(new Mesh(tail.build()!, this.tailMat));
    }
    const doors = this.makeDoors(COACH_DOORS, s.coachLower, COACH_DOOR_X.length);
    g.add(doors);
    return { group: g, doors, doorX: COACH_DOOR_X, pantograph: null };
  }

  /** Blow the whistle: white steam bursts from it for `seconds`. */
  blowWhistle(seconds: number): void {
    this.whistleLeft = Math.max(this.whistleLeft, seconds);
  }

  /** Let steam out of the cylinders for `seconds` (stopping at and leaving a station). */
  letOffSteam(seconds: number): void {
    this.hissLeft = Math.max(this.hissLeft, seconds);
  }

  /** A puff of steam for a tap on the train or a junction. */
  puff(big: boolean): void {
    const n = big ? 6 : 3;
    this.chimneyWorld(tP);
    for (let i = 0; i < n; i++) this.emitSmoke(tP, 0, 1.4 + this.smoke.rnd(), 0.6);
  }

  /** Exhaust beats since the last call (each one is a "ch" of the engine). */
  takeBeats(): number {
    const n = this.beats;
    this.beats = 0;
    return n;
  }

  private chimneyWorld(out: Vector3): Vector3 {
    return this.cars[0]!.group.localToWorld(out.copy(this.loco.chimney));
  }

  private emitSmoke(at: Vector3, speed: number, size: number, shade: number): void {
    const r = () => this.smoke.rnd() - 0.5;
    this.forward(tF);
    tV.copy(tF).multiplyScalar(speed * 0.3);
    tV.x += r() * 0.8;
    tV.z += r() * 0.8;
    tV.y = 2.6 + speed * 0.12 + this.smoke.rnd();
    // The Christmas express puffs big white clouds of steam.
    const big = this.steam.express ? 1.4 : 1;
    this.smoke.emit(at, {
      vel: tV,
      size0: 0.32 * big,
      size1: size * big,
      life: (2.0 + this.smoke.rnd() * 0.6) * (this.steam.express ? 1.2 : 1),
      shade: this.steam.express ? Math.max(shade, 0.9) : shade,
    });
  }

  private forward(out: Vector3): Vector3 {
    return out.set(1, 0, 0).applyQuaternion(this.cars[0]!.group.quaternion);
  }

  protected animate(u: TrainUpdate): void {
    const dist = u.speed * u.dt;
    this.travelled += dist;
    this.animateWheels();
    if (this.fireMat) {
      const f = 0.75 + 0.25 * Math.sin(u.time * 13) * Math.sin(u.time * 7.3);
      this.fireMat.color.setRGB(1 * f, 0.55 * f, 0.18 * f);
    }
    this.wave(u.time);

    // Exhaust: a puff on every beat of the pistons, lazy puffs while standing.
    const beat = (2 * Math.PI * this.loco.driverR) / BEATS_PER_TURN;
    this.beatAcc += dist;
    if (u.speed > 0.4 && this.beatAcc >= beat) {
      this.beatAcc %= beat;
      this.beats++;
      this.chimneyWorld(tP);
      const size = 1.3 + Math.min(1, u.speed / 10) * 0.5;
      this.emitSmoke(tP, u.speed, size, 0.5 + this.smoke.rnd() * 0.15);
      this.emitSmoke(tP, u.speed, size * 0.8, 0.6);
    } else if (u.speed <= 0.4) {
      this.idleAcc += u.dt;
      if (this.idleAcc > 0.5) {
        this.idleAcc = 0;
        this.chimneyWorld(tP);
        this.emitSmoke(tP, 0, 0.9, 0.72);
      }
    }

    // Whistle: white steam shoots up from it.
    if (this.whistleLeft > 0) {
      this.whistleLeft -= u.dt;
      this.whistleAcc += u.dt;
      while (this.whistleAcc > 0.045) {
        this.whistleAcc -= 0.045;
        const at = this.cars[0]!.group.localToWorld(tP.copy(this.loco.whistle));
        this.forward(tF);
        tV.copy(tF).multiplyScalar(u.speed * 0.5 + 0.6);
        tV.y = 3.4 + this.smoke.rnd();
        tV.x += (this.smoke.rnd() - 0.5) * 0.6;
        tV.z += (this.smoke.rnd() - 0.5) * 0.6;
        this.smoke.emit(at, { vel: tV, size0: 0.12, size1: 0.75, life: 0.9, shade: 0.97 });
      }
    }
    // Cylinder steam: white clouds hiss out low on both sides of the engine.
    if (this.hissLeft > 0) {
      this.hissLeft -= u.dt;
      this.hissAcc += u.dt;
      const car = this.cars[0]!.group;
      while (this.hissAcc > 0.06) {
        this.hissAcc -= 0.06;
        for (const side of [-1, 1]) {
          const at = car.localToWorld(tP.set(this.loco.crossheadX + 0.2, this.loco.cylinderY, side * 1.15));
          tV.set(0.4 + this.smoke.rnd() * 0.6, 0.5 + this.smoke.rnd() * 0.6, side * (1.6 + this.smoke.rnd()));
          tV.applyQuaternion(car.quaternion);
          this.smoke.emit(at, { vel: tV, size0: 0.25, size1: 1.1, life: 1.1, shade: 0.98 });
        }
      }
    }
    this.smoke.update(u.dt);
  }

  /** Turn the driving wheels with the distance travelled and move the rods with them. */
  protected animateWheels(): void {
    const lo = this.loco;
    const r = lo.driverR;
    const pin = r * 0.48;
    let k = 0;
    for (const side of [1, -1]) {
      // The two sides are a quarter turn apart, like a real engine.
      const a = -this.travelled / r + (side < 0 ? Math.PI / 2 : 0);
      const z = side * WHEEL_Z;
      tQ.setFromAxisAngle(Z, a);
      for (const x of lo.driverX) {
        tM.compose(tP.set(x, r, z), tQ, tS.set(1, 1, side));
        this.wheels.setMatrixAt(k++, tM);
      }
      const px = Math.cos(a) * pin;
      const py = Math.sin(a) * pin + r;
      const rz = side * (WHEEL_Z + 0.2);
      // Coupling rod between all the crank pins.
      const x0 = lo.driverX[lo.driverX.length - 1]! + px;
      const x1 = lo.driverX[0]! + px;
      tQ.identity();
      tM.compose(tP.set((x0 + x1) / 2, py, rz), tQ, tS.set(x1 - x0 + 0.25, 0.12, 0.07));
      this.rods.setMatrixAt(side > 0 ? 0 : 1, tM);
      // Main rod from the piston's crosshead to the front crank pin.
      const hx = lo.crossheadX - 0.35;
      const hy = lo.cylinderY;
      const dx = x1 - hx;
      const dy = py - hy;
      tQ.setFromAxisAngle(Z, Math.atan2(dy, dx));
      tM.compose(
        tP.set((hx + x1) / 2, (hy + py) / 2, rz + side * 0.08),
        tQ,
        tS.set(Math.hypot(dx, dy) + 0.2, 0.1, 0.07),
      );
      this.rods.setMatrixAt(side > 0 ? 2 : 3, tM);
    }
    this.wheels.instanceMatrix.needsUpdate = true;
    this.rods.instanceMatrix.needsUpdate = true;
  }
}
