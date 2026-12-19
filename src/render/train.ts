import type { Object3D } from 'three';
import {
  AdditiveBlending,
  BoxGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Quaternion,
  Shape,
  SpotLight,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import { hasWire, staggerAt } from '../core/catenary';
import { SECOND_LAT } from '../core/doubleTrack';
import type { OncomingLine } from '../core/oncoming';
import { clamp } from '../core/math';
import type { Route } from '../core/route';
import { GeoBuilder } from './kit';
import { MAT } from './materials';
import { glowTexture } from './sparks';
import { contactY, RAIL_TOP } from './trackView';
import type { MetroSet, NoseShape, TrainSet } from './trainSets';
import type { StickerId } from '../core/album';
import { DECAL_GEO, decalMaterial } from './decals';
import { REAL_ON } from './real/flags';
import { glassMaterial, roundedPane, TRAIN_MAT, unitTube } from './real/trainLook';
import { MeshStandardMaterial } from 'three';

export const CAR_LENGTH = 6.2;
export const CAR_GAP = 0.45;
export const CAR_WIDTH = 2.5;
const BODY_BOTTOM = 0.62;
const ROOF = 3.05;
/** Bogie centres from the car centre. */
export const BOGIE = CAR_LENGTH / 2 - 1.1;
const DOOR_X = [-1.45, 1.45];
const LEAF_W = 0.62;
const LEAF_H = 1.95;

export const trainLength = (cars: number): number => cars * CAR_LENGTH + (cars - 1) * CAR_GAP;

const UP = new Vector3(0, 1, 0);
const tA = new Vector3();
const tB = new Vector3();
const tC = new Vector3();
const tM = new Matrix4();
const tR = new Vector3();
const tU = new Vector3();
const tW = new Vector3();
const tQ = new Quaternion();

/** Side profile of a car in the (x, y) plane, extruded across its width. */
function bodyShape(nose: NoseShape | null, mirrored: boolean): Shape {
  const L = CAR_LENGTH / 2;
  const b = BODY_BOTTOM;
  const r = ROOF;
  const pts: [number, number][] = [];
  const front: [number, number][] = (() => {
    switch (nose) {
      case 'round':
        return [
          [L - 0.15, b],
          [L + 0.3, b + 0.25],
          [L + 0.42, b + 0.9],
          [L + 0.3, 1.65],
          [L - 0.15, 2.55],
          [L - 0.65, r - 0.05],
        ];
      case 'wedge':
        return [
          [L + 0.15, b],
          [L + 0.55, b + 0.35],
          [L + 0.5, 1.4],
          [L - 0.35, r - 0.1],
        ];
      case 'bullet':
        return [
          [L - 0.4, b],
          [L + 0.5, b + 0.25],
          [L + 0.95, b + 0.7],
          [L + 0.75, 1.35],
          [L - 0.1, 2.35],
          [L - 1.0, r - 0.05],
        ];
      case 'flat':
        return [
          [L + 0.1, b],
          [L + 0.18, 1.5],
          [L + 0.05, 2.75],
          [L - 0.25, r - 0.02],
        ];
      default:
        return [
          [L, b],
          [L, r],
        ];
    }
  })();
  pts.push([-L, b], ...front, [-L, r]);
  const s = new Shape();
  const mx = (x: number) => (mirrored ? -x : x);
  if (mirrored) pts.reverse();
  s.moveTo(mx(pts[0]![0]), pts[0]![1]);
  for (const [x, y] of pts.slice(1)) s.lineTo(mx(x), y);
  s.closePath();
  return s;
}

/** Front windscreen as a thin slab following the nose slope. */
function addWindscreen(b: GeoBuilder, nose: NoseShape, dir: 1 | -1): void {
  const L = CAR_LENGTH / 2;
  const spec: Record<NoseShape, [number, number, number, number]> = {
    round: [L + 0.2, 2.05, 0.95, 0.85],
    wedge: [L + 0.1, 2.15, 1.2, 0.95],
    bullet: [L + 0.35, 1.85, 1.15, 1.0],
    flat: [L + 0.17, 2.15, 0.08, 1.05],
  };
  const [x, y, run, rise] = spec[nose];
  const ang = Math.atan2(run, rise);
  b.box(0.06, Math.hypot(run, rise) * 0.95, CAR_WIDTH * 0.78, 0x17212e, { x: dir * x, y, rz: dir * ang });
}

export interface CarView {
  group: Group;
  /** Sliding door leaves (null for cars without passenger doors). */
  doors: InstancedMesh | null;
  /** Centres of the doorways along the car. */
  doorX: readonly number[];
  pantograph: Pantograph | null;
}

/** Size and place of the sliding door leaves of one kind of train. */
export interface DoorSpec {
  leafW: number;
  leafH: number;
  /** Height of the door sill above the rail. */
  bottom: number;
  /** Distance of the door plane from the car centre line. */
  halfWidth: number;
}

/** Height of a folded pantograph's head above its base, and how fast it rises or folds (m/s). */
const PANTO_FOLDED = 0.42;
const PANTO_RATE = 2.2;

/** Single-arm pantograph whose head follows the contact wire exactly. */
class Pantograph {
  readonly group = new Group();
  private readonly lower: Mesh;
  private readonly tie: Mesh;
  private readonly upper: Mesh[];
  private readonly head: Group;
  /** Pivot of the lower arm and head x in pantograph space. */
  private readonly pivot = new Vector3(-0.85, 0.36, 0);
  private readonly headX = 0.2;
  private readonly l1 = 1.75;
  private readonly l2 = 1.85;
  /** Current head height above the base (smoothed a little for springiness). */
  height = 1.7;

  constructor(
    readonly localX: number,
    owned: { dispose(): void }[],
  ) {
    this.group.position.set(localX, ROOF + 0.06, 0);
    // The landscape preview: thin steel tubes with a sheen instead of flat grey bars.
    const dark = REAL_ON
      ? new MeshStandardMaterial({ color: 0x30353d, metalness: 0.6, roughness: 0.45 })
      : new MeshLambertMaterial({ color: 0x3b4250, flatShading: true });
    const steel = REAL_ON
      ? new MeshStandardMaterial({ color: 0xa9b0b8, metalness: 0.9, roughness: 0.3 })
      : new MeshLambertMaterial({ color: 0x8a929c, flatShading: true });
    owned.push(dark, steel);
    const base = new GeoBuilder();
    base.box(1.7, 0.1, 1.3, 0x3b4250, { y: 0.3 });
    for (const [x, z] of [
      [-0.65, -0.5],
      [-0.65, 0.5],
      [0.65, 0],
    ] as const) {
      base.cyl(0.1, 0.12, 0.26, 0x8a3b26, { x, y: 0.13, z }, 8);
      base.cyl(0.13, 0.13, 0.04, 0x8a3b26, { x, y: 0.2, z }, 8);
    }
    base.box(0.35, 0.16, 0.5, 0x2b2f36, { x: -0.85, y: 0.38 });
    base.cyl(0.05, 0.05, 0.9, 0x8a929c, { x: -0.2, y: 0.42, rz: Math.PI / 2 }, 6);
    this.group.add(new Mesh(base.build()!, TRAIN_MAT ? TRAIN_MAT.paint : MAT.scenery));

    const unit = REAL_ON ? unitTube() : new BoxGeometry(1, 1, 1);
    if (!REAL_ON) unit.translate(0, 0.5, 0);
    this.lower = new Mesh(unit, steel);
    this.tie = new Mesh(unit, dark);
    this.upper = [new Mesh(unit, steel), new Mesh(unit, steel)];
    this.group.add(this.lower, this.tie, ...this.upper);

    const head = new GeoBuilder();
    for (const x of [-0.16, 0.16]) {
      head.box(0.09, 0.07, 1.5, 0x3a3a3a, { x, y: 0.035 });
      head.box(0.1, 0.03, 1.5, 0xc97a3a, { x, y: 0.01 });
    }
    head.box(0.5, 0.05, 0.12, 0x3b4250, { y: -0.04 });
    for (const z of [-1, 1]) {
      head.box(0.08, 0.06, 0.45, 0x8a929c, { y: -0.1, z: z * 0.92, rx: z * 0.6 });
      head.box(0.36, 0.05, 0.05, 0x3b4250, { y: -0.05, z: z * 0.55 });
    }
    this.head = new Group();
    this.head.add(new Mesh(head.build()!, TRAIN_MAT ? TRAIN_MAT.paint : MAT.scenery));
    this.group.add(this.head);
    this.setHeight(1.7);
  }

  private static placeRod(m: Mesh, a: Vector3, b: Vector3, thick: number): void {
    tC.copy(b).sub(a);
    const len = tC.length();
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(UP, tC.normalize());
    m.scale.set(thick, len, thick);
  }

  /** Put the top of the carbon strips at `h` above the pantograph base. */
  setHeight(h: number): void {
    this.height = h;
    const H = tA.set(this.headX, h - 0.08, 0);
    const P = this.pivot;
    const dx = H.x - P.x;
    const dy = H.y - P.y;
    const d = clamp(Math.hypot(dx, dy), 0.2, this.l1 + this.l2 - 0.01);
    const a = (this.l1 * this.l1 - this.l2 * this.l2 + d * d) / (2 * d);
    const hh = Math.sqrt(Math.max(0, this.l1 * this.l1 - a * a));
    const ux = dx / d;
    const uy = dy / d;
    // Knee forward of the line pivot->head ("<" shape).
    const K = tB.set(P.x + ux * a + uy * hh, P.y + uy * a - ux * hh, 0);
    if (K.x < P.x) K.set(P.x + ux * a - uy * hh, P.y + uy * a + ux * hh, 0);
    Pantograph.placeRod(this.lower, P, K, REAL_ON ? 0.085 : 0.11);
    Pantograph.placeRod(
      this.tie,
      tC.set(P.x + 0.25, P.y - 0.05, 0),
      K.clone().add(new Vector3(0.05, -0.18, 0)),
      0.05,
    );
    for (const [i, z] of [
      [0, -0.42],
      [1, 0.42],
    ] as const) {
      Pantograph.placeRod(this.upper[i]!, K, tC.set(H.x, H.y, z).clone(), REAL_ON ? 0.05 : 0.07);
    }
    this.head.position.set(this.headX, h - 0.07, 0);
  }
}

/**
 * The track a train runs on, by distance along it (growing in the train's
 * direction of travel): our route, or the second track for a train coming the
 * other way.
 */
export interface TrainTrack {
  pointAt(s: number, out?: Vector3): Vector3;
  /** World position of the contact wire above the track at `s` (with its zig-zag). */
  wireAt(s: number, out: Vector3): Vector3;
  /** Is there a contact wire over the track at `s` (none in a steam world, see core/catenary.ts)? */
  hasWire(s: number): boolean;
}

/** Our train's track: the route. */
export function routeTrack(route: Route): TrainTrack {
  return {
    pointAt: (s, out) => route.pointAt(s, out),
    wireAt: (s, out) => {
      const { piece, local } = route.locate(s);
      piece.path.pointAt(local, out);
      const h = piece.path.headingAt(local);
      const lat = staggerAt(piece.path.length, local);
      out.x += -Math.sin(h) * lat;
      out.z += Math.cos(h) * lat;
      out.y += contactY(piece, local);
      return out;
    },
    hasWire: (s) => {
      const { piece, local } = route.locate(s);
      return hasWire(piece, local);
    },
  };
}

/**
 * The second track for a train coming the other way along `line`: distances
 * run backwards (it travels towards the start of the line).
 */
export function secondTrack(line: OncomingLine): TrainTrack {
  return {
    pointAt: (s, out) => line.pointAt(-s, out),
    wireAt: (s, out) => {
      const { piece, local } = line.locate(-s);
      const base = piece.path2.baseS(local);
      piece.path.pointAt(base, out);
      const h = piece.path.headingAt(base);
      const lat = SECOND_LAT + staggerAt(piece.path.length, base);
      out.x += -Math.sin(h) * lat;
      out.z += Math.cos(h) * lat;
      out.y += contactY(piece, base);
      return out;
    },
    hasWire: (s) => {
      const { piece, local } = line.locate(-s);
      return hasWire(piece, piece.path2.baseS(local));
    },
  };
}

/** How a train is drawn: ours with a real headlight, one coming the other way without. */
export interface TrainLook {
  /** A spot light ahead of the train (ours only: every light costs every material a little). */
  headlight?: boolean;
  /** Glowing halos on the head lamps that flare up when it flashes its lights. */
  halos?: boolean;
}

export interface TrainUpdate {
  track: TrainTrack;
  sFront: number;
  dt: number;
  time: number;
  /** Train speed (m/s). */
  speed: number;
  /** 0..1 door opening. */
  doors: number;
  /** Which side's doors open: 1 = right of travel, -1 = left. */
  doorSide: number;
  night: number;
  /** Extra headlight brightness when inside a tunnel. */
  tunnel: number;
}

/**
 * Everything every train shares: cars that follow the track, sliding doors,
 * lit windows at night and the headlight. Metro and steam trains build the cars.
 */
export abstract class TrainBase {
  readonly group = new Group();
  /** Effects that live in world space (steam and smoke); added to the scene next to `group`. */
  readonly effects = new Group();
  readonly cars: CarView[] = [];
  readonly length: number;
  /** Electric trains have pantographs and spark; steam trains do not. */
  abstract readonly electric: boolean;
  protected readonly windowMat: MeshPhongMaterial | MeshStandardMaterial;
  protected readonly headMat: MeshBasicMaterial;
  protected readonly tailMat: MeshBasicMaterial;
  protected readonly headlight: SpotLight | null;
  private readonly haloMat: SpriteMaterial | null;
  private readonly halos: Sprite[] = [];
  protected flash = 0;
  /** Windows glow at least this much, day or night (the night train's are always lit). */
  protected windowGlow = 0;
  protected readonly owned: { dispose(): void }[] = [];
  private leafGeo: BoxGeometry | null = null;
  private doorSpec: DoorSpec | null = null;

  constructor(
    readonly set: TrainSet,
    look: TrainLook = {},
  ) {
    this.length = trainLength(set.cars);
    this.windowMat = REAL_ON
      ? glassMaterial()
      : new MeshPhongMaterial({
          color: 0x1f3550,
          specular: 0x8fb6d8,
          shininess: 60,
          emissive: 0xffd98a,
          emissiveIntensity: 0,
          flatShading: true,
        });
    this.headMat = new MeshBasicMaterial({ color: 0xfff3c0 });
    this.tailMat = new MeshBasicMaterial({ color: 0xff3b30 });
    this.owned.push(this.windowMat, this.headMat, this.tailMat);
    this.headlight = look.headlight === false ? null : new SpotLight(0xfff1cf, 0, 55, 0.55, 0.6, 1.2);
    const tex = look.halos ? glowTexture() : null;
    this.haloMat = look.halos
      ? new SpriteMaterial({
          color: 0xfff1c4,
          transparent: true,
          blending: AdditiveBlending,
          depthWrite: false,
          opacity: 0,
          ...(tex ? { map: tex } : {}),
        })
      : null;
    if (this.haloMat) this.owned.push(this.haloMat);
  }

  /** Put the headlight on the first car, `x` ahead of its centre and `y` above the rail. */
  protected mountHeadlight(x: number, y: number): void {
    if (!this.headlight) return;
    this.headlight.position.set(x, y, 0);
    this.headlight.target.position.set(x + 20, 0, 0);
    this.cars[0]!.group.add(this.headlight, this.headlight.target);
  }

  /** A halo in front of a head lamp (in the space of the leading car `car`), if this train has them. */
  protected addHalo(car: Group, x: number, y: number, z: number): void {
    if (!this.haloMat) return;
    const halo = new Sprite(this.haloMat);
    halo.position.set(x, y, z);
    car.add(halo);
    this.halos.push(halo);
  }

  /** The lights are flashing now (after a horn or a tap). */
  get flashing(): boolean {
    return this.flash > 0;
  }

  /** How many times it has flashed its lights, and the brightest its halos have glowed (tests). */
  flashes = 0;
  peakGlow = 0;

  /** Door leaves for a car (shared geometry, one instanced mesh per car). */
  protected makeDoors(spec: DoorSpec, color: number, count: number): InstancedMesh {
    if (!this.leafGeo) {
      this.leafGeo = new BoxGeometry(spec.leafW, spec.leafH, 0.06);
      this.owned.push(this.leafGeo);
      this.doorSpec = spec;
    }
    const mat = REAL_ON
      ? new MeshStandardMaterial({ color, metalness: 0.2, roughness: 0.32 })
      : new MeshLambertMaterial({ color, flatShading: true });
    this.owned.push(mat);
    const doors = new InstancedMesh(this.leafGeo, mat, count * 4);
    doors.frustumCulled = false;
    return doors;
  }

  get front(): Group {
    return this.cars[0]!.group;
  }

  /** Flash the headlights (tap on the train, horn). */
  flashLights(): void {
    this.flash = 1.2;
    this.flashes++;
  }

  protected setDoors(open: number, side: number): void {
    const spec = this.doorSpec;
    if (!spec) return;
    const o = clamp(open, 0, 1) * (spec.leafW * 0.92);
    for (const car of this.cars) {
      if (!car.doors) continue;
      let k = 0;
      for (const dx of car.doorX)
        for (const z of [-1, 1])
          for (const sgn of [-1, 1]) {
            const oz = z === side ? o : 0;
            tA.set(
              dx + sgn * (spec.leafW / 2 + oz),
              spec.bottom + spec.leafH / 2 + 0.02,
              z * (spec.halfWidth + 0.035),
            );
            tM.compose(tA, tQ.identity(), tB.set(1, 1, 1));
            car.doors.setMatrixAt(k++, tM);
          }
      car.doors.instanceMatrix.needsUpdate = true;
    }
  }

  /** Position every car on the track, then doors, lights and whatever the train animates. */
  update(u: TrainUpdate): void {
    const { track, sFront } = u;
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i]!;
      const sc = sFront - CAR_LENGTH / 2 - i * (CAR_LENGTH + CAR_GAP);
      const a = track.pointAt(sc + BOGIE, tA);
      const b = track.pointAt(sc - BOGIE, tB);
      const fwd = tC.copy(a).sub(b).normalize();
      const right = tR.crossVectors(fwd, UP).normalize();
      const up = tU.crossVectors(right, fwd);
      tM.makeBasis(fwd, up, right);
      car.group.quaternion.setFromRotationMatrix(tM);
      car.group.position.copy(a).add(b).multiplyScalar(0.5);
      car.group.position.y += RAIL_TOP;
      car.group.updateMatrixWorld();
    }
    this.animate(u);
    this.setDoors(u.doors, u.doorSide);
    this.windowMat.emissiveIntensity = Math.max(this.windowGlow, u.night * 0.85 + u.tunnel * 0.5);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - u.dt);
    const blink = this.flash > 0 && Math.floor(u.time * 12) % 2 === 0;
    this.headMat.color.set(blink ? 0xffffff : 0xfff3c0).multiplyScalar(blink ? 1.6 : 1);
    if (this.headlight) this.headlight.intensity = (u.night * 0.8 + u.tunnel) * 60 + (blink ? 80 : 0);
    if (this.haloMat) {
      // The lamps glow softly, more at night and in tunnels, and flare up when they flash.
      this.haloMat.opacity = blink ? 1 : Math.min(0.85, 0.22 + u.night * 0.5 + u.tunnel * 0.5);
      this.peakGlow = Math.max(this.peakGlow, this.haloMat.opacity);
      const size = blink ? 2.6 : 1.1;
      for (const h of this.halos) h.scale.setScalar(size);
    }
  }

  /** Per-frame animation after the cars are placed (pantographs, wheels, smoke...). */
  protected abstract animate(u: TrainUpdate): void;

  /** Route distances of the pantograph heads (none on a steam train). */
  pantographS(sFront: number): number[] {
    const out: number[] = [];
    this.cars.forEach((car, ci) => {
      if (!car.pantograph) return;
      out.push(sFront - CAR_LENGTH / 2 - ci * (CAR_LENGTH + CAR_GAP) + car.pantograph.localX + 0.2);
    });
    return out;
  }

  /** World position where a pantograph touches the contact wire (the front of a steam train). */
  contactPoint(index: number, track: TrainTrack, sFront: number, out = new Vector3()): Vector3 {
    const all = this.pantographS(sFront);
    if (!all.length) return out.copy(this.front.position);
    return track.wireAt(all[index % all.length]!, out);
  }

  /** Route distances of the doorways' centres, front to back (none on cars without passenger doors). */
  doorS(sFront: number): number[] {
    const out: number[] = [];
    this.cars.forEach((car, ci) => {
      const sc = sFront - CAR_LENGTH / 2 - ci * (CAR_LENGTH + CAR_GAP);
      for (const dx of [...car.doorX].sort((a, b) => b - a)) out.push(sc + dx);
    });
    return out;
  }

  /** Size of a doorway for the camera: half its width, its bottom and top above the formation, the car's half width. */
  get doorFrame(): { halfWidth: number; bottom: number; top: number; carHalf: number } {
    const d = this.doorSpec;
    if (!d) return { halfWidth: 0.6, bottom: RAIL_TOP + 0.6, top: RAIL_TOP + 2.6, carHalf: CAR_WIDTH / 2 };
    return {
      halfWidth: d.leafW,
      bottom: RAIL_TOP + d.bottom,
      top: RAIL_TOP + d.bottom + d.leafH,
      carHalf: d.halfWidth,
    };
  }

  /** World positions of the doorways on one side (at platform height) and the step into the car. */
  doorways(side: number, platformY: number): { doors: Vector3[]; inside: Vector3[] } {
    const doors: Vector3[] = [];
    const inside: Vector3[] = [];
    const half = this.doorSpec?.halfWidth ?? CAR_WIDTH / 2;
    for (const car of this.cars) {
      for (const dx of car.doorX) {
        const d = car.group.localToWorld(new Vector3(dx, 0, side * (half + 0.5)));
        const inn = car.group.localToWorld(new Vector3(dx, 0, 0));
        const base = route0Y(car.group.position.y);
        d.y = base + platformY;
        inn.y = base + platformY;
        doors.push(d);
        inside.push(inn.sub(d));
      }
    }
    return { doors, inside };
  }

  /**
   * Stickers from the album on the train (the workshop): one on each side of
   * a passenger car, in the middle between its doors, a car after car.
   */
  putStickers(ids: readonly StickerId[]): void {
    const cars = this.cars.filter((c) => c.doors);
    const half = this.doorSpec?.halfWidth ?? CAR_WIDTH / 2;
    ids.forEach((id, i) => {
      const car = cars[i];
      const mat = decalMaterial(id);
      if (!car || !mat) return;
      for (const z of [-1, 1]) {
        const m = new Mesh(DECAL_GEO, mat);
        m.position.set(this.stickerX, this.stickerY, z * (half + 0.03));
        m.rotation.y = z > 0 ? 0 : Math.PI;
        car.group.add(m);
      }
    });
  }

  /** Where a sticker goes on a car's side (between its doors, on the lower panel). */
  protected stickerX = 0;
  protected stickerY = 1.4;

  get pantographCount(): number {
    return this.cars.filter((c) => c.pantograph).length;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.effects.removeFromParent();
    for (const g of [this.group, this.effects])
      g.traverse((o: Object3D) => {
        const m = o as Mesh;
        if (m.isMesh && !m.geometry.userData.shared) m.geometry.dispose();
      });
    for (const d of this.owned) d.dispose();
  }
}

/** The metro: cars with sliding doors, pantographs on the roof and lights. */
export class TrainModel extends TrainBase {
  readonly electric = true;
  /** The snowplough's amber beacon on the roof, which turns (blinks) while it rides. */
  private readonly beacon: MeshBasicMaterial | null = null;

  constructor(set: MetroSet, look: TrainLook = {}) {
    super(set, look);
    const style = set.style;
    if (style === 'night') this.windowGlow = 0.45;
    if (style === 'plough') {
      this.beacon = new MeshBasicMaterial({ color: 0xffa51f });
      this.owned.push(this.beacon);
    }
    const doorSpec: DoorSpec = {
      leafW: LEAF_W,
      leafH: LEAF_H,
      bottom: BODY_BOTTOM,
      halfWidth: CAR_WIDTH / 2,
    };

    for (let i = 0; i < set.cars; i++) {
      const first = i === 0;
      const last = i === set.cars - 1;
      const g = new Group();
      const b = new GeoBuilder();
      const nose = first ? set.nose : last ? set.nose : null;
      const shape = bodyShape(nose, last && !first);
      const depth = CAR_WIDTH - 0.24;
      // The landscape preview's cars are rounder at every edge, as real ones are.
      const body = new ExtrudeGeometry(shape, {
        depth: REAL_ON ? depth - 0.08 : depth,
        bevelEnabled: true,
        bevelThickness: REAL_ON ? 0.16 : 0.12,
        bevelSize: REAL_ON ? 0.14 : 0.1,
        bevelSegments: REAL_ON ? 5 : 2,
        curveSegments: REAL_ON ? 10 : 4,
      });
      if (REAL_ON) body.translate(0, 0, 0.04);
      body.translate(0, 0, -depth / 2);
      const color = set.carBodies?.[i] ?? set.body;
      b.add(body, color);
      // Front mask in the accent colour.
      if (first) b.box(0.7, 1.2, CAR_WIDTH * 0.96, set.accent, { x: CAR_LENGTH / 2 + 0.05, y: 1.15 });
      if (last) b.box(0.7, 1.2, CAR_WIDTH * 0.96, set.accent, { x: -CAR_LENGTH / 2 - 0.05, y: 1.15 });
      if (first) addWindscreen(b, set.nose, 1);
      if (last) addWindscreen(b, set.nose, -1);
      // Side stripes, skirt, roof equipment and bogies.
      for (const z of [-1, 1]) {
        b.box(CAR_LENGTH - 0.2, 0.22, 0.04, set.stripe, { y: 1.05, z: z * (CAR_WIDTH / 2 + 0.005) });
        b.box(CAR_LENGTH - 0.4, 0.06, 0.04, set.stripe, { y: 2.7, z: z * (CAR_WIDTH / 2 + 0.005) });
      }
      b.box(CAR_LENGTH - 0.6, 0.35, CAR_WIDTH - 0.3, set.skirt, { y: BODY_BOTTOM - 0.1 });
      b.box(1.6, 0.3, 1.4, set.roof, { x: first ? -1.6 : 1.4, y: ROOF + 0.2 });
      for (const bx of [-BOGIE, BOGIE]) {
        b.box(2.0, 0.32, 1.9, 0x23262d, { x: bx, y: 0.45 });
        for (const wx of [-0.62, 0.62])
          for (const wz of [-0.72, 0.72])
            b.cyl(0.36, 0.36, 0.14, 0x4a4f57, { x: bx + wx, y: 0.36, z: wz, rx: Math.PI / 2 }, 10);
      }
      // Gangway bellows between cars.
      if (!last) b.box(0.5, 2.1, 1.8, 0x2b2f36, { x: -CAR_LENGTH / 2 - CAR_GAP / 2, y: 1.75 });
      if (style) addStyleExtras(b, set, first);
      // Dark door openings (visible when the leaves slide apart).
      for (const dx of DOOR_X)
        for (const z of [-1, 1])
          b.box(LEAF_W * 2, LEAF_H, 0.05, 0x1a1f27, {
            x: dx,
            y: BODY_BOTTOM + LEAF_H / 2 + 0.02,
            z: z * (CAR_WIDTH / 2 - 0.01),
          });
      if (REAL_ON) addRealGear(b, first, last);
      const mesh = new Mesh(b.build()!, TRAIN_MAT ? TRAIN_MAT.paint : MAT.scenery);
      mesh.castShadow = true;
      mesh.receiveShadow = !!TRAIN_MAT;
      g.add(mesh);

      // Side windows (lit at night).
      const w = new GeoBuilder();
      for (const z of [-1, 1]) {
        for (const [x0, x1] of [
          [-CAR_LENGTH / 2 + 0.45, DOOR_X[0]! - LEAF_W - 0.15],
          [DOOR_X[0]! + LEAF_W + 0.15, DOOR_X[1]! - LEAF_W - 0.15],
          [DOOR_X[1]! + LEAF_W + 0.15, CAR_LENGTH / 2 - (first || last ? 0.9 : 0.45)],
        ] as const) {
          if (x1 - x0 < 0.3) continue;
          if (REAL_ON)
            w.addAt(roundedPane(x1 - x0, 0.82, 0.14), 0xffffff, {
              x: (x0 + x1) / 2,
              y: 2.0,
              z: z * (CAR_WIDTH / 2 + 0.006),
            });
          else
            w.box(x1 - x0, 0.78, 0.04, 0xffffff, {
              x: (x0 + x1) / 2,
              y: 2.0,
              z: z * (CAR_WIDTH / 2 + 0.012),
            });
        }
      }
      g.add(new Mesh(w.build()!, this.windowMat));

      // Head and tail lights.
      const lights = new GeoBuilder();
      // The old tram has one big round lamp in the middle of its front.
      const lamps = style === 'tram' ? [0] : [-0.78, 0.78];
      for (const z of lamps) {
        if (first && style === 'tram')
          lights.cyl(
            0.24,
            0.24,
            0.1,
            0xffffff,
            { x: CAR_LENGTH / 2 + 0.44, y: 1.15, z, rz: Math.PI / 2 },
            12,
          );
        else if (first) lights.box(0.08, 0.2, 0.36, 0xffffff, { x: CAR_LENGTH / 2 + 0.42, y: 0.98, z });
        if (last && !first) lights.box(0.08, 0.16, 0.3, 0xffffff, { x: -CAR_LENGTH / 2 - 0.42, y: 0.98, z });
      }
      if (lights.size) g.add(new Mesh(lights.build()!, first ? this.headMat : this.tailMat));
      if (first)
        for (const z of lamps) this.addHalo(g, CAR_LENGTH / 2 + 0.6, style === 'tram' ? 1.15 : 0.98, z);
      if (first && this.beacon) {
        const lamp = new GeoBuilder();
        lamp.cyl(0.16, 0.2, 0.3, 0xffffff, { x: 1.9, y: ROOF + 0.25 }, 8);
        g.add(new Mesh(lamp.build()!, this.beacon));
      }

      const doors = this.makeDoors(doorSpec, set.doors, DOOR_X.length);
      g.add(doors);

      const pantograph =
        first || (last && set.cars > 2) ? new Pantograph(first ? -1.35 : 1.35, this.owned) : null;
      if (pantograph) g.add(pantograph.group);
      this.group.add(g);
      this.cars.push({ group: g, doors, doorX: DOOR_X, pantograph });
    }

    this.mountHeadlight(CAR_LENGTH / 2 + 0.5, 1.2);
    this.setDoors(0, 0);
  }

  /** The pantographs have not been placed yet (they start where they belong, without moving there). */
  private pantoFresh = true;

  protected animate(u: TrainUpdate): void {
    if (this.beacon) this.beacon.color.set(Math.sin(u.time * 9) > 0 ? 0xffc43d : 0x8a4a10);
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i]!;
      if (!car.pantograph) continue;
      const sc = u.sFront - CAR_LENGTH / 2 - i * (CAR_LENGTH + CAR_GAP);
      this.updatePantograph(car, car.pantograph, u.track, sc, u.dt);
    }
    this.pantoFresh = false;
  }

  /** Is every pantograph pressing on a wire now (not folded down where there is none)? */
  get pantographsUp(): boolean {
    return this.cars.every((c) => !c.pantograph || c.pantograph.height > PANTO_FOLDED + 0.5);
  }

  private updatePantograph(
    car: CarView,
    p: Pantograph,
    track: TrainTrack,
    sCarCentre: number,
    dt: number,
  ): void {
    const s = sCarCentre + p.localX + 0.2;
    const wire = track.wireAt(s, tW);
    wire.y -= 0.035;
    car.group.worldToLocal(wire);
    // Under the wire the head presses on it; where the wire ends (a steam world) it folds down.
    const want = track.hasWire(s) ? wire.y - p.group.position.y : PANTO_FOLDED;
    const step = this.pantoFresh ? Infinity : dt * PANTO_RATE;
    p.setHeight(p.height + Math.max(-step, Math.min(step, want - p.height)));
  }
}

/**
 * What makes a special electric train special: the old tram's cream lower
 * panels and raised clerestory roof, the snowplough's blade with warning
 * chevrons, the night train's golden stars.
 */
function addStyleExtras(b: GeoBuilder, set: MetroSet, first: boolean): void {
  const L = CAR_LENGTH / 2;
  switch (set.style) {
    case 'tram': {
      for (const z of [-1, 1])
        b.box(CAR_LENGTH - 0.3, 0.42, 0.045, set.accent, { y: 0.92, z: z * (CAR_WIDTH / 2 + 0.008) });
      b.box(CAR_LENGTH - 1.4, 0.34, 1.1, set.roof, { y: ROOF + 0.17 });
      for (const z of [-1, 1])
        for (let x = -L + 1.1; x <= L - 1.1; x += 0.8)
          b.box(0.45, 0.16, 0.03, 0x1f2a36, { x, y: ROOF + 0.19, z: z * 0.56 });
      break;
    }
    case 'plough': {
      if (!first) break;
      // A V-shaped blade low in front, in yellow with black chevrons.
      const a = 0.62;
      for (const z of [-1, 1]) {
        b.box(1.75, 0.68, 0.12, 0xffd23f, { x: L + 0.95, y: 0.5, z: z * 0.62, ry: z * a });
        // Chevrons along the blade (k metres from its middle).
        for (const k of [-0.5, 0.1])
          b.box(0.2, 0.62, 0.13, 0x26282e, {
            x: L + 0.95 + k * Math.cos(a),
            y: 0.5,
            z: z * (0.62 - k * Math.sin(a)),
            ry: z * a,
            rz: 0.5,
          });
      }
      b.box(0.5, 0.3, 1.9, 0x26282e, { x: L + 0.35, y: 0.5 });
      break;
    }
    case 'night': {
      for (const z of [-1, 1])
        for (const x of [-2.55, 0, 2.55])
          b.box(0.16, 0.16, 0.03, 0xf2c94c, { x, y: 2.52, z: z * (CAR_WIDTH / 2 + 0.01), rz: Math.PI / 4 });
      break;
    }
    default:
      break;
  }
}

/**
 * The landscape preview's extra gear on a car: bogie frames with springs and
 * axle boxes, boxes of equipment under the floor, air-conditioning units and
 * a roof walkway, and black rubber round the windscreen.
 */
function addRealGear(b: GeoBuilder, first: boolean, last: boolean): void {
  for (const bx of [-BOGIE, BOGIE]) {
    for (const z of [-1, 1]) {
      // Side frame, axle boxes and coil springs.
      b.box(2.3, 0.26, 0.12, 0x2a2e35, { x: bx, y: 0.5, z: z * 0.86 });
      for (const wx of [-0.62, 0.62]) {
        b.box(0.32, 0.3, 0.2, 0x3a3f47, { x: bx + wx, y: 0.38, z: z * 0.86 });
        b.cyl(0.1, 0.1, 0.22, 0x6d747c, { x: bx + wx, y: 0.62, z: z * 0.86 }, 8);
      }
    }
    // Brake gear between the wheels.
    b.box(0.5, 0.18, 1.4, 0x23262c, { x: bx, y: 0.34 });
  }
  // Equipment under the floor between the bogies.
  for (const [x, w] of [
    [-0.55, 0.9],
    [0.7, 1.1],
  ] as const)
    b.box(w, 0.42, 1.7, 0x33373e, { x, y: 0.42 });
  // Air-conditioning unit and a roof walkway.
  b.box(2.2, 0.32, 1.5, 0xc7ccd2, { x: first ? 1.4 : last ? -1.4 : 0, y: ROOF + 0.18 });
  b.box(2.0, 0.06, 1.3, 0x9aa1a8, { x: first ? 1.4 : last ? -1.4 : 0, y: ROOF + 0.36 });
  b.box(CAR_LENGTH - 1.2, 0.04, 0.5, 0x7a8088, { y: ROOF + 0.03 });
}

/** Formation height under a car whose body origin is at `y`. */
const route0Y = (y: number) => y - RAIL_TOP;
