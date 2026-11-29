import {
  BackSide,
  BufferGeometry,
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
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.55));
          float d = dot(normalize(vDir), normalize(sunDir));
          float disc = smoothstep(mix(0.9985, 0.9992, night), mix(0.9992, 0.9996, night), d);
          float glow = pow(max(d, 0.0), 24.0) * mix(0.45, 0.12, night);
          col += sunColor * glow;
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
  }

  update(env: EnvParams, camPos: Vector3, focus: Vector3, dt: number): void {
    toColor(env.skyTop, this.mat.uniforms.top!.value as Color);
    toColor(env.skyHorizon, this.mat.uniforms.horizon!.value as Color);
    toColor(env.sunDisc, this.mat.uniforms.sunColor!.value as Color);
    this.mat.uniforms.night!.value = env.night;
    const e = env.sunElevation;
    this.sunDir.set(Math.cos(e) * Math.cos(SUN_AZIMUTH), Math.sin(e), Math.cos(e) * Math.sin(SUN_AZIMUTH));
    (this.mat.uniforms.sunDir!.value as Vector3).copy(this.sunDir);
    this.dome.position.copy(camPos);
    this.stars.position.copy(camPos);
    this.starMat.opacity = Math.max(0, env.night - 0.15) * 1.1;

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
