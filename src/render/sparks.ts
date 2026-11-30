import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  PointLight,
  Points,
  PointsMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Scene,
} from 'three';

const N = 140;

let sharedGlow: CanvasTexture | null = null;

/** A soft round glow (shared by sparks and lamp halos), or null without a DOM. */
export function glowTexture(): CanvasTexture | null {
  if (sharedGlow) return sharedGlow;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(190,225,255,0.85)');
  grad.addColorStop(1, 'rgba(120,180,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  sharedGlow = new CanvasTexture(c);
  return sharedGlow;
}

/** Electric sparks from the pantograph: particles, a blue flash and a glow. */
export class Sparks {
  private readonly pos = new Float32Array(N * 3).fill(-999);
  private readonly vel = Array.from({ length: N }, () => new Vector3());
  private readonly life = new Float32Array(N);
  private readonly geo = new BufferGeometry();
  private readonly light = new PointLight(0xa8d8ff, 0, 22, 1.4);
  private readonly glow: Sprite;
  private readonly contactGlow: Sprite;
  private flash = 0;
  private seed = 1;

  constructor(scene: Scene) {
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    const tex = glowTexture();
    const pts = new Points(
      this.geo,
      new PointsMaterial({
        color: 0xd8f0ff,
        size: 0.32,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        ...(tex ? { map: tex } : {}),
      }),
    );
    pts.frustumCulled = false;
    const mat = new SpriteMaterial({
      color: 0xbfe4ff,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      opacity: 0,
      ...(tex ? { map: tex } : {}),
    });
    this.glow = new Sprite(mat);
    this.glow.scale.setScalar(3);
    this.contactGlow = new Sprite(mat.clone());
    this.contactGlow.scale.setScalar(0.6);
    scene.add(pts, this.light, this.glow, this.contactGlow);
  }

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /**
   * Burst at a world position; `big` for junctions and taps. `flash` lights the
   * scene with the blue flash (ours); sparks of a train coming the other way
   * are only particles, so they never move our train's light away.
   */
  burst(at: Vector3, big: boolean, flash = true): void {
    let made = 0;
    const want = big ? 60 : 26;
    for (let i = 0; i < N && made < want; i++) {
      if (this.life[i]! > 0) continue;
      this.life[i] = 0.35 + this.rnd() * 0.45;
      this.pos.set([at.x, at.y - 0.02, at.z], i * 3);
      this.vel[i]!.set((this.rnd() - 0.5) * 6, this.rnd() * 3.5 + 0.5, (this.rnd() - 0.5) * 6);
      made++;
    }
    if (!flash) return;
    this.light.position.copy(at);
    this.glow.position.copy(at);
    this.flash = big ? 0.24 : 0.16;
  }

  /** Per frame: physics, flash fade and the small glow where the strip touches the wire. */
  update(dt: number, contact: Vector3, night: number, speed: number): void {
    for (let i = 0; i < N; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i] = this.life[i]! - dt;
      const v = this.vel[i]!;
      v.y -= 9.8 * dt;
      this.pos[i * 3] = this.pos[i * 3]! + v.x * dt;
      this.pos[i * 3 + 1] = this.pos[i * 3 + 1]! + v.y * dt;
      this.pos[i * 3 + 2] = this.pos[i * 3 + 2]! + v.z * dt;
      if (this.life[i]! <= 0) this.pos[i * 3 + 1] = -999;
    }
    this.geo.attributes.position!.needsUpdate = true;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
    const f = this.flash / 0.24;
    this.light.intensity = f * 60;
    (this.glow.material as SpriteMaterial).opacity = f;
    this.glow.scale.setScalar(2 + f * 3);
    this.contactGlow.position.copy(contact);
    const flicker = 0.6 + 0.4 * Math.sin(performance.now() * 0.05) * Math.sin(performance.now() * 0.031);
    (this.contactGlow.material as SpriteMaterial).opacity =
      Math.min(1, speed / 6) * (0.15 + night * 0.6) * flicker;
  }
}
