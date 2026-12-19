import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  MeshBasicMaterial,
  Color,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  Points,
  PointsMaterial,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Scene,
} from 'three';
import type { EnvParams } from '../core/env';
import { Rng } from '../core/rng';

const SKY_RADIUS = 480;
/** The northern lights: columns of their curtain and how far off they hang (metres, inside the dome). */
const AURORA_COLS = 96;
const AURORA_R = 330;
/** Fixed sun azimuth: ahead and to the right of the general direction of travel. */
const SUN_AZIMUTH = 0.75;

const toColor = (c: { r: number; g: number; b: number }, out: Color) => out.setRGB(c.r, c.g, c.b, 'srgb');

/** Gradient sky dome with sun or moon disc, stars and drifting low-poly clouds. */
export class Sky {
  private readonly dome: Mesh;
  private readonly mat: ShaderMaterial;
  private readonly stars: Points;
  private readonly starMat: PointsMaterial;
  private readonly clouds: InstancedMesh;
  private readonly cloudMat: MeshLambertMaterial;
  private readonly cloudData: {
    x: number;
    z: number;
    y: number;
    s: number;
    puffs: [number, number, number, number][];
  }[] = [];
  readonly sunDir = new Vector3();
  /** Northern lights over the Christmas world: green and violet curtains in an arc round the camera. */
  private readonly aurora: Mesh;
  private readonly auroraMat: MeshBasicMaterial;
  private readonly auroraPos: Float32Array;
  private auroraTime = 0;
  private readonly dummy = new Object3D();
  private readonly maxPuffs: number;

  constructor(scene: Scene) {
    this.mat = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new Color() },
        horizon: { value: new Color() },
        sunDir: { value: new Vector3(0, 1, 0) },
        sunColor: { value: new Color() },
        night: { value: 0 },
        // The landscape preview's realistic sky: haze over the horizon, soft clouds (0 = off).
        real: { value: 0 },
        time: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor; uniform float night;
        uniform float real; uniform float time;
        varying vec3 vDir;
        float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        float vn(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
        }
        float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
        void main() {
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.55));
          float d = dot(normalize(vDir), normalize(sunDir));
          float disc = smoothstep(mix(0.9985, 0.9992, night), mix(0.9992, 0.9996, night), d);
          float glow = pow(max(d, 0.0), 24.0) * mix(0.45, 0.12, night);
          col += sunColor * glow;
          if (real > 0.0) {
            vec3 dir = normalize(vDir);
            // Haze: the air thickens towards the horizon, warmer towards the sun.
            float hz = exp(-max(dir.y, 0.0) * 7.0);
            vec3 haze = horizon * 1.04 + sunColor * 0.12 * pow(max(d, 0.0), 4.0);
            col = mix(col, haze, hz * 0.65 * real);
            col += sunColor * pow(max(d, 0.0), 6.0) * 0.18 * real;
            // Soft clouds on a layer high up, thinning towards the horizon.
            if (dir.y > 0.0) {
              vec2 uv = dir.xz / (dir.y + 0.08) * 0.9 + vec2(time * 0.004, time * 0.0015);
              float c = fbm(uv * 1.6);
              float cover = smoothstep(0.52, 0.8, c) * smoothstep(0.02, 0.2, dir.y);
              vec3 lit = mix(vec3(0.82, 0.85, 0.9), vec3(1.0), smoothstep(0.5, 0.9, c)) + sunColor * 0.15 * pow(max(d, 0.0), 3.0);
              col = mix(col, lit, cover * 0.8 * real * (1.0 - night));
            }
          }
          col = mix(col, sunColor, disc);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new Mesh(new SphereGeometry(SKY_RADIUS, 32, 16), this.mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    const rng = new Rng(77);
    const sp: number[] = [];
    for (let i = 0; i < 800; i++) {
      const a = rng.next() * Math.PI * 2;
      const e = 0.08 + rng.next() * 1.35;
      const r = SKY_RADIUS * 0.9;
      sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
    }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new Float32BufferAttribute(sp, 3));
    this.starMat = new PointsMaterial({
      color: 0xffffff,
      size: 2.2,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.stars = new Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    const nClouds = 22;
    for (let i = 0; i < nClouds; i++) {
      const puffs: [number, number, number, number][] = [];
      const n = rng.int(4, 6);
      for (let k = 0; k < n; k++) {
        const mid = 1 - Math.abs(k - (n - 1) / 2) / n;
        puffs.push([
          (k - (n - 1) / 2) * rng.range(3.2, 4.2),
          mid * 2.2 + rng.range(-0.4, 0.6),
          rng.range(-1.8, 1.8),
          3 + mid * 2.6,
        ]);
      }
      this.cloudData.push({
        x: rng.range(-260, 260),
        z: rng.range(-260, 260),
        y: rng.range(55, 85),
        s: rng.range(1.4, 2.4),
        puffs,
      });
    }
    this.maxPuffs = this.cloudData.reduce((n, c) => n + c.puffs.length, 0);
    this.cloudMat = new MeshLambertMaterial({
      color: 0xffffff,
      flatShading: true,
      emissive: 0xc8d4e4,
      emissiveIntensity: 0.55,
      fog: false,
    });
    this.clouds = new InstancedMesh(new IcosahedronGeometry(1, 1), this.cloudMat, this.maxPuffs);
    this.clouds.frustumCulled = false;
    scene.add(this.clouds);

    // Northern lights: a curtain in front of the sky dome, fading in from below, bright green low
    // down, violet fading out above (three rows of points per column).
    const pos = new Float32Array(AURORA_COLS * 3 * 3);
    const col = new Float32Array(AURORA_COLS * 3 * 4);
    const idx: number[] = [];
    for (let i = 0; i < AURORA_COLS; i++) {
      const t = i / (AURORA_COLS - 1);
      const edge = Math.min(1, t * 5, (1 - t) * 5) * (0.6 + 0.4 * Math.sin(t * 23) ** 2);
      col.set([0.2, 0.9, 0.5, 0], i * 12);
      col.set([0.3, 1, 0.6, 0.75 * edge], i * 12 + 4);
      col.set([0.72, 0.4, 1, 0.06 * edge], i * 12 + 8);
      if (i < AURORA_COLS - 1) {
        const a = i * 3;
        const b = a + 3;
        idx.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
      }
    }
    const ag = new BufferGeometry();
    ag.setAttribute('position', new BufferAttribute(pos, 3));
    ag.setAttribute('color', new BufferAttribute(col, 4));
    ag.setIndex(idx);
    this.auroraPos = pos;
    this.auroraMat = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
      opacity: 0,
    });
    this.aurora = new Mesh(ag, this.auroraMat);
    this.aurora.frustumCulled = false;
    this.aurora.renderOrder = -1;
    this.aurora.visible = false;
    scene.add(this.aurora);
  }

  /** The curtains wave slowly (an arc round +x, the general direction of travel). */
  private waveAurora(dt: number): void {
    this.auroraTime += dt;
    const time = this.auroraTime;
    for (let i = 0; i < AURORA_COLS; i++) {
      const t = i / (AURORA_COLS - 1);
      const a = (t - 0.5) * 3.4;
      const r = AURORA_R + Math.sin(a * 3 + time * 0.3) * 25 + Math.sin(a * 7 - time * 0.2) * 10;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const base = 45 + Math.sin(a * 5 + time * 0.4) * 14 + Math.sin(a * 11 - time * 0.3) * 6;
      const top = 135 + Math.sin(a * 6 + time * 0.7) * 26 + Math.sin(a * 13 - time * 0.45) * 12;
      this.auroraPos.set([x, base - 18, z], i * 9);
      this.auroraPos.set([x * 1.01, base + 10, z * 1.01], i * 9 + 3);
      this.auroraPos.set([x * 1.05, top, z * 1.05], i * 9 + 6);
    }
    this.aurora.geometry.attributes.position!.needsUpdate = true;
  }

  update(env: EnvParams, camPos: Vector3, focus: Vector3, dt: number): void {
    toColor(env.skyTop, this.mat.uniforms.top!.value as Color);
    toColor(env.skyHorizon, this.mat.uniforms.horizon!.value as Color);
    toColor(env.sunDisc, this.mat.uniforms.sunColor!.value as Color);
    this.mat.uniforms.night!.value = env.night;
    this.mat.uniforms.real!.value = env.real;
    this.mat.uniforms.time!.value = (this.mat.uniforms.time!.value as number) + dt;
    const e = env.sunElevation;
    this.sunDir.set(Math.cos(e) * Math.cos(SUN_AZIMUTH), Math.sin(e), Math.cos(e) * Math.sin(SUN_AZIMUTH));
    (this.mat.uniforms.sunDir!.value as Vector3).copy(this.sunDir);
    this.dome.position.copy(camPos);
    this.stars.position.copy(camPos);
    this.starMat.opacity = Math.max(0, env.night - 0.15) * 1.1;
    this.aurora.visible = env.aurora > 0.01;
    if (this.aurora.visible) {
      this.auroraMat.opacity = Math.min(1, env.aurora);
      this.aurora.position.set(camPos.x, 0, camPos.z);
      this.waveAurora(dt);
    }

    // Clouds: drift with the wind and wrap around the train.
    const count = Math.round(this.cloudData.length * Math.min(1, env.clouds));
    const grey = Math.min(1, env.rain);
    this.cloudMat.color.setRGB(1 - grey * 0.35, 1 - grey * 0.32, 1 - grey * 0.28);
    this.cloudMat.emissiveIntensity = 0.55 * (1 - env.night);
    let k = 0;
    for (let i = 0; i < count; i++) {
      const c = this.cloudData[i]!;
      c.x += dt * 1.6;
      const wrap = (v: number, f: number) => ((((v - f + 260) % 520) + 520) % 520) - 260 + f;
      c.x = wrap(c.x, focus.x);
      c.z = wrap(c.z, focus.z);
      const low = 1 - grey * 0.35;
      for (const [px, py, pz, r] of c.puffs) {
        this.dummy.position.set(c.x + px * c.s, c.y * low + py * c.s, c.z + pz * c.s);
        this.dummy.scale.set(r * c.s * 1.25, r * c.s * 0.8, r * c.s);
        this.dummy.updateMatrix();
        this.clouds.setMatrixAt(k++, this.dummy.matrix);
      }
    }
    this.clouds.count = k;
    this.clouds.instanceMatrix.needsUpdate = true;
  }
}
