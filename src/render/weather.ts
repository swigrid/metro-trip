import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  TorusGeometry,
  Color,
  type Scene,
  type Vector3,
} from 'three';
import type { EnvParams } from '../core/env';
import { Rng } from '../core/rng';
import { dotTexture } from './materials';

const BOX = 80;
const HEIGHT = 36;

/** Particles that live in a box around the camera and wrap around it. */
class ParticleBox {
  readonly pos: Float32Array;
  readonly geo = new BufferGeometry();
  constructor(
    readonly n: number,
    rng: Rng,
    perVertex = 1,
  ) {
    this.pos = new Float32Array(n * 3 * perVertex);
    for (let i = 0; i < n; i++) {
      const x = rng.range(-BOX / 2, BOX / 2);
      const y = rng.range(0, HEIGHT);
      const z = rng.range(-BOX / 2, BOX / 2);
      for (let k = 0; k < perVertex; k++) this.pos.set([x, y, z], (i * perVertex + k) * 3);
    }
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
  }
}

const wrap = (v: number, c: number, size: number) =>
  ((((v - c + size / 2) % size) + size) % size) - size / 2 + c;

/** Snow, rain, blowing sand, fireflies and the rainbow, all blended by env intensities. */
export class Weather {
  private readonly snow: ParticleBox;
  private readonly snowPts: Points;
  private readonly snowMat = new PointsMaterial({
    color: 0xffffff,
    size: 0.32,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private readonly rain: ParticleBox;
  private readonly rainLines: LineSegments;
  private readonly rainMat = new LineBasicMaterial({
    color: 0xc8d8ea,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private readonly sand: ParticleBox;
  private readonly sandPts: Points;
  private readonly sandMat = new PointsMaterial({
    color: 0xe8c690,
    size: 0.18,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private readonly flies: ParticleBox;
  private readonly flyPts: Points;
  private readonly flyMat = new PointsMaterial({
    color: 0xe8ff8a,
    size: 0.35,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  private readonly rainbow: Mesh;
  private readonly rainbowMat: MeshBasicMaterial;
  private time = 0;
  /** Rain intensity after the rain/rainbow cycle (also drives the rain sound). */
  rainNow = 0;
  rainbowNow = 0;

  constructor(scene: Scene) {
    const rng = new Rng(99);
    const dot = dotTexture();
    if (dot) for (const m of [this.snowMat, this.sandMat, this.flyMat]) m.map = dot;
    this.snow = new ParticleBox(1400, rng);
    this.snowPts = new Points(this.snow.geo, this.snowMat);
    this.rain = new ParticleBox(900, rng, 2);
    this.rainLines = new LineSegments(this.rain.geo, this.rainMat);
    this.sand = new ParticleBox(700, rng);
    this.sandPts = new Points(this.sand.geo, this.sandMat);
    this.flies = new ParticleBox(160, rng);
    this.flyPts = new Points(this.flies.geo, this.flyMat);
    for (const o of [this.snowPts, this.rainLines, this.sandPts, this.flyPts]) {
      o.frustumCulled = false;
      o.visible = false;
      scene.add(o);
    }
    // Rainbow: seven concentric bands of a half torus, far away.
    const g = new TorusGeometry(120, 2.2, 3, 48, Math.PI);
    const bands = [0xff3b30, 0xff9500, 0xffcc00, 0x34c759, 0x32ade6, 0x5856d6, 0xaf52de];
    const cols = new Float32Array(g.attributes.position!.count * 3);
    const pos = g.attributes.position!;
    const c = new Color();
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      const band = Math.min(6, Math.max(0, Math.floor(((r - 117.8) / 4.4) * 7)));
      c.setHex(bands[6 - band]!);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(cols, 3));
    this.rainbowMat = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.rainbow = new Mesh(g, this.rainbowMat);
    this.rainbow.visible = false;
    this.rainbow.frustumCulled = false;
    scene.add(this.rainbow);
  }

  update(env: EnvParams, cam: Vector3, focus: Vector3, heading: number, dt: number): void {
    this.time += dt;
    const t = this.time;
    // In the rainbow world the shower comes and goes; the rainbow shines when it eases.
    const cycle = env.rainbow > 0 ? 0.5 + 0.5 * Math.sin(t / 9) : 1;
    this.rainNow = env.rain * (env.rainbow > 0 ? 0.25 + 0.75 * cycle : 1);
    this.rainbowNow = env.rainbow * Math.max(0, 1 - cycle * 1.25 + 0.35);

    const show = (o: { visible: boolean }, v: number) => (o.visible = v > 0.02);
    show(this.snowPts, env.snow);
    show(this.rainLines, this.rainNow);
    show(this.sandPts, env.sand);
    show(this.flyPts, env.fireflies);
    show(this.rainbow, this.rainbowNow);

    if (this.snowPts.visible) {
      this.snowMat.opacity = env.snow * 0.95;
      const p = this.snow.pos;
      for (let i = 0; i < this.snow.n; i++) {
        let y = p[i * 3 + 1]! - dt * (1.8 + (i % 5) * 0.35);
        if (y < 0) y += HEIGHT;
        p[i * 3 + 1] = y;
        p[i * 3] = wrap(p[i * 3]! + Math.sin(t + i) * dt * 0.4, cam.x, BOX);
        p[i * 3 + 2] = wrap(p[i * 3 + 2]!, cam.z, BOX);
      }
      this.snow.geo.attributes.position!.needsUpdate = true;
    }
    if (this.rainLines.visible) {
      this.rainMat.opacity = Math.min(0.75, this.rainNow * 0.75);
      const p = this.rain.pos;
      for (let i = 0; i < this.rain.n; i++) {
        const o = i * 6;
        let y = p[o + 1]! - dt * 26;
        if (y < 0) y += HEIGHT;
        const x = wrap(p[o]! - dt * 2, cam.x, BOX);
        const z = wrap(p[o + 2]!, cam.z, BOX);
        p.set([x, y, z, x + 0.12, y + 0.9, z], o);
      }
      this.rain.geo.attributes.position!.needsUpdate = true;
    }
    if (this.sandPts.visible) {
      this.sandMat.opacity = env.sand * 0.8;
      const p = this.sand.pos;
      for (let i = 0; i < this.sand.n; i++) {
        p[i * 3] = wrap(p[i * 3]! + dt * (7 + (i % 7)), cam.x, BOX);
        p[i * 3 + 1] = ((p[i * 3 + 1]! + Math.sin(t * 2 + i) * dt * 0.6 + HEIGHT) % 6) + 0.1;
        p[i * 3 + 2] = wrap(p[i * 3 + 2]! + Math.cos(t + i) * dt * 0.8, cam.z, BOX);
      }
      this.sand.geo.attributes.position!.needsUpdate = true;
    }
    if (this.flyPts.visible) {
      this.flyMat.opacity = env.fireflies * (0.55 + 0.45 * Math.sin(t * 3));
      const p = this.flies.pos;
      for (let i = 0; i < this.flies.n; i++) {
        p[i * 3] = wrap(p[i * 3]! + Math.sin(t * 0.7 + i) * dt * 0.9, cam.x, BOX);
        p[i * 3 + 1] = 0.5 + ((i * 0.37) % 5) + Math.sin(t + i * 1.7) * 0.4;
        p[i * 3 + 2] = wrap(p[i * 3 + 2]! + Math.cos(t * 0.6 + i) * dt * 0.9, cam.z, BOX);
      }
      this.flies.geo.attributes.position!.needsUpdate = true;
    }
    if (this.rainbow.visible) {
      this.rainbowMat.opacity = Math.min(0.55, this.rainbowNow * 0.55);
      // Hang the arc ahead of the train, facing it.
      this.rainbow.position.set(focus.x + Math.cos(heading) * 230, -20, focus.z + Math.sin(heading) * 230);
      this.rainbow.rotation.set(0, -heading + Math.PI / 2, 0);
    }
  }
}
