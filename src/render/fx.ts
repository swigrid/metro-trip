import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  PointsMaterial,
  Vector3,
  type Scene,
} from 'three';
import { dotTexture } from './materials';

const N = 600;
const PALETTE = [0xff3b30, 0xffcc00, 0x34c759, 0x32ade6, 0xaf52de, 0xff9500, 0xffffff];

/** Coloured particle bursts: fireworks in the sky and small sparkles on every tap. */
export class Fx {
  private readonly pos = new Float32Array(N * 3).fill(-999);
  private readonly col = new Float32Array(N * 3);
  private readonly vel = Array.from({ length: N }, () => new Vector3());
  private readonly life = new Float32Array(N);
  private readonly maxLife = new Float32Array(N);
  private readonly drag = new Float32Array(N);
  private readonly geo = new BufferGeometry();
  private readonly mat: PointsMaterial;
  private next = 0;
  private readonly c = new Color();
  private readonly pending: { at: number; fn: () => void }[] = [];
  private time = 0;

  constructor(scene: Scene) {
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new BufferAttribute(this.col, 3));
    // Round soft dots (not squares, which show up close to the camera).
    const tex = dotTexture();
    this.mat = new PointsMaterial({
      size: 0.6,
      vertexColors: true,
      ...(tex ? { map: tex } : {}),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const pts = new Points(this.geo, this.mat);
    pts.frustumCulled = false;
    scene.add(pts);
  }

  private emit(at: Vector3, v: Vector3, color: number, life: number, drag: number): void {
    const i = this.next;
    this.next = (this.next + 1) % N;
    this.pos.set([at.x, at.y, at.z], i * 3);
    this.vel[i]!.copy(v);
    this.c.setHex(color);
    this.col.set([this.c.r, this.c.g, this.c.b], i * 3);
    this.life[i] = life;
    this.maxLife[i] = life;
    this.drag[i] = drag;
  }

  /** Small star sparkle where something was tapped. */
  sparkle(at: Vector3): void {
    const v = new Vector3();
    for (let i = 0; i < 18; i++) {
      v.set(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5)
        .normalize()
        .multiplyScalar(3 + Math.random() * 2);
      this.emit(at, v, PALETTE[i % PALETTE.length]!, 0.7, 2.5);
    }
  }

  /** A rocket goes up from `at` and bursts into a coloured sphere. */
  fireworks(at: Vector3, count = 3): void {
    for (let k = 0; k < count; k++) {
      const delay = k * 0.45;
      const origin = at.clone();
      const top = origin
        .clone()
        .add(new Vector3((Math.random() - 0.5) * 14, 24 + Math.random() * 10, (Math.random() - 0.5) * 14));
      this.pending.push({
        at: this.time + delay,
        fn: () => {
          const v = top
            .clone()
            .sub(origin)
            .multiplyScalar(1 / 0.9);
          this.emit(origin, v, 0xfff1c4, 0.9, 0);
        },
      });
      this.pending.push({
        at: this.time + delay + 0.9,
        fn: () => {
          const color = PALETTE[Math.floor(Math.random() * (PALETTE.length - 1))]!;
          const v = new Vector3();
          for (let i = 0; i < 90; i++) {
            v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
              .normalize()
              .multiplyScalar(9 + Math.random() * 3);
            this.emit(top, v, i % 7 === 0 ? 0xffffff : color, 1.6 + Math.random() * 0.6, 1.4);
          }
        },
      });
    }
  }

  update(dt: number): void {
    this.time += dt;
    for (let k = this.pending.length - 1; k >= 0; k--) {
      if (this.pending[k]!.at <= this.time) {
        this.pending[k]!.fn();
        this.pending.splice(k, 1);
      }
    }
    for (let i = 0; i < N; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i] = this.life[i]! - dt;
      const v = this.vel[i]!;
      v.multiplyScalar(Math.max(0, 1 - this.drag[i]! * dt));
      v.y -= (this.drag[i]! > 0 ? 3 : 0) * dt;
      this.pos[i * 3] = this.pos[i * 3]! + v.x * dt;
      this.pos[i * 3 + 1] = this.pos[i * 3 + 1]! + v.y * dt;
      this.pos[i * 3 + 2] = this.pos[i * 3 + 2]! + v.z * dt;
      // Fade by darkening (additive blending).
      const f = Math.max(0, this.life[i]! / this.maxLife[i]!);
      if (f < 0.35) {
        const k = f / 0.35;
        this.col[i * 3] = this.col[i * 3]! * (0.9 + 0.1 * k);
        this.col[i * 3 + 1] = this.col[i * 3 + 1]! * (0.9 + 0.1 * k);
        this.col[i * 3 + 2] = this.col[i * 3 + 2]! * (0.9 + 0.1 * k);
      }
      if (this.life[i]! <= 0) this.pos[i * 3 + 1] = -999;
    }
    this.geo.attributes.position!.needsUpdate = true;
    this.geo.attributes.color!.needsUpdate = true;
  }
}
