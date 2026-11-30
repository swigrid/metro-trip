import {
  Color,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';

/** Puffs alive at once; the oldest is recycled when a new one is needed. */
export const SMOKE_POOL = 72;

const tM = new Matrix4();
const tP = new Vector3();
const tS = new Vector3();
const tQ = new Quaternion();
const AXIS = new Vector3(0.3, 1, 0.2).normalize();
const tC = new Color();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

export interface PuffOptions {
  /** World velocity at birth (m/s). */
  vel: Vector3;
  /** Radius at birth and at its biggest (metres). */
  size0: number;
  size1: number;
  /** Seconds until it is gone. */
  life: number;
  /** Grey level at birth (0 = black, 1 = white); puffs lighten as they spread. */
  shade: number;
}

/**
 * Smoke and steam: chunky low-poly puffs that rise, swell and fade. All of
 * them are one instanced mesh (one draw call) with a fixed recycled pool, so
 * a smoking train costs the same every frame.
 */
export class Smoke {
  readonly mesh: InstancedMesh;
  private readonly pos = new Float32Array(SMOKE_POOL * 3);
  private readonly vel = new Float32Array(SMOKE_POOL * 3);
  private readonly age = new Float32Array(SMOKE_POOL);
  private readonly life = new Float32Array(SMOKE_POOL);
  private readonly size0 = new Float32Array(SMOKE_POOL);
  private readonly size1 = new Float32Array(SMOKE_POOL);
  private readonly shade = new Float32Array(SMOKE_POOL);
  private readonly spin = new Float32Array(SMOKE_POOL);
  private next = 0;
  private seed = 7;
  private readonly geo = new IcosahedronGeometry(1, 1);
  private readonly mat = new MeshLambertMaterial({
    color: 0xffffff,
    flatShading: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  constructor() {
    this.mesh = new InstancedMesh(this.geo, this.mat, SMOKE_POOL);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    for (let i = 0; i < SMOKE_POOL; i++) {
      this.mesh.setMatrixAt(i, HIDDEN);
      this.mesh.setColorAt(i, tC.setRGB(1, 1, 1));
    }
  }

  /** 0..1, deterministic so tests and screenshots repeat. */
  rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** Number of puffs currently visible. */
  get alive(): number {
    let n = 0;
    for (let i = 0; i < SMOKE_POOL; i++) if (this.age[i]! < this.life[i]!) n++;
    return n;
  }

  emit(at: Vector3, o: PuffOptions): void {
    const i = this.next;
    this.next = (this.next + 1) % SMOKE_POOL;
    this.pos.set([at.x, at.y, at.z], i * 3);
    this.vel.set([o.vel.x, o.vel.y, o.vel.z], i * 3);
    this.age[i] = 0;
    this.life[i] = o.life;
    this.size0[i] = o.size0;
    this.size1[i] = o.size1;
    this.shade[i] = o.shade;
    this.spin[i] = this.rnd() * Math.PI * 2;
  }

  update(dt: number): void {
    const drag = Math.exp(-1.6 * dt);
    for (let i = 0; i < SMOKE_POOL; i++) {
      const life = this.life[i]!;
      if (life <= 0) continue;
      const age = this.age[i]! + dt;
      this.age[i] = age;
      if (age >= life) {
        this.life[i] = 0;
        this.mesh.setMatrixAt(i, HIDDEN);
        continue;
      }
      const k = i * 3;
      // Air drag slows the puff; warm smoke keeps rising.
      this.vel[k] = this.vel[k]! * drag;
      this.vel[k + 1] = this.vel[k + 1]! * drag + 0.9 * dt;
      this.vel[k + 2] = this.vel[k + 2]! * drag;
      this.pos[k] = this.pos[k]! + this.vel[k]! * dt;
      this.pos[k + 1] = this.pos[k + 1]! + this.vel[k + 1]! * dt;
      this.pos[k + 2] = this.pos[k + 2]! + this.vel[k + 2]! * dt;
      const t = age / life;
      // Swell quickly, then shrink away at the end of its life.
      const grow = 1 - (1 - t) * (1 - t);
      const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      const r = (this.size0[i]! + (this.size1[i]! - this.size0[i]!) * grow) * fade;
      tQ.setFromAxisAngle(AXIS, this.spin[i]! + age * 0.6);
      tM.compose(tP.set(this.pos[k]!, this.pos[k + 1]!, this.pos[k + 2]!), tQ, tS.set(r, r * 0.85, r));
      this.mesh.setMatrixAt(i, tM);
      const g = this.shade[i]! + (0.95 - this.shade[i]!) * t;
      this.mesh.setColorAt(i, tC.setRGB(g, g, g * 1.02));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
    this.mesh.dispose();
  }
}
