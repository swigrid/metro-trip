/*
 * Light from the whole sky for the realistic look: a small copy of the sky
 * (its gradient, the sun's glow, the land's colour below the horizon) blurred
 * into an environment map, so every realistic material is lit softly from
 * all around, bluish from above and warm from the sunny side, not only by
 * the sun. Made again when the world's sky changes (on the way into another world).
 */
import {
  BackSide,
  Color,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import type { EnvParams } from '../../core/env';

const rgb = (c: { r: number; g: number; b: number }, out: Color) => out.setRGB(c.r, c.g, c.b, 'srgb');

export class SkyLight {
  private readonly pmrem: PMREMGenerator;
  private readonly scene = new Scene();
  private readonly mat: ShaderMaterial;
  private target: WebGLRenderTarget | null = null;
  private sig = '';
  private wait = 0;

  constructor(renderer: WebGLRenderer) {
    this.pmrem = new PMREMGenerator(renderer);
    this.mat = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new Color() },
        horizon: { value: new Color() },
        ground: { value: new Color() },
        sunColor: { value: new Color() },
        sunDir: { value: new Vector3(0, 1, 0) },
        sunPower: { value: 1 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top, horizon, ground, sunColor, sunDir;
        uniform float sunPower;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 sky = mix(horizon, top, pow(max(h, 0.0), 0.5));
          vec3 col = h >= 0.0 ? sky : mix(horizon * 0.8, ground, smoothstep(0.0, 0.25, -h));
          float s = max(dot(d, normalize(sunDir)), 0.0);
          col += sunColor * (pow(s, 48.0) * 6.0 + pow(s, 6.0) * 0.35) * sunPower;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.scene.add(new Mesh(new SphereGeometry(10, 32, 16), this.mat));
  }

  /** The environment map for this frame (a new one when the sky has changed enough). */
  update(env: EnvParams, sunDir: Vector3, dt: number): Texture | null {
    this.wait -= dt;
    const q = (c: { r: number; g: number; b: number }) =>
      `${Math.round(c.r * 40)},${Math.round(c.g * 40)},${Math.round(c.b * 40)}`;
    const sig = `${q(env.skyTop)}|${q(env.skyHorizon)}|${q(env.ground)}|${q(env.sun)}|${env.sunElevation.toFixed(2)}|${env.night.toFixed(1)}`;
    if (sig !== this.sig && this.wait <= 0) {
      this.sig = sig;
      this.wait = 0.6;
      const u = this.mat.uniforms;
      rgb(env.skyTop, u.top!.value as Color);
      rgb(env.skyHorizon, u.horizon!.value as Color);
      rgb(env.ground, u.ground!.value as Color).multiplyScalar(0.55);
      rgb(env.sun, u.sunColor!.value as Color);
      (u.sunDir!.value as Vector3).copy(sunDir);
      u.sunPower!.value = 1 - env.night;
      const prev = this.target;
      this.target = this.pmrem.fromScene(this.scene, 0.02);
      prev?.dispose();
    }
    return this.target?.texture ?? null;
  }
}
