import {
  type BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  DoubleSide,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

/** Materials shared by every piece of scenery; never disposed while the game runs. */
export const MAT = {
  /** Low-poly scenery with baked vertex colours. */
  scenery: new MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  /** Double-sided variant for thin shells (tunnel lining, roofs). */
  sceneryDouble: new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide }),
  /** Self-lit parts: lamps, lit windows, signal lights. */
  glow: new MeshBasicMaterial({ vertexColors: true }),
  rail: new MeshPhongMaterial({ color: 0xc9d0d8, specular: 0x9aa3ad, shininess: 70, flatShading: true }),
  /** Rails shining wet in the rain (the rain's big moment). */
  railWet: new MeshPhongMaterial({ color: 0xe4ebf2, specular: 0xffffff, shininess: 180, flatShading: true }),
  railOn: new MeshBasicMaterial({ color: 0xffd23f }),
  railOff: new MeshLambertMaterial({
    color: 0x6f7680,
    flatShading: true,
    // Where both branches still overlap, the chosen (yellow) rails win.
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 2,
  }),
  sleeper: new MeshLambertMaterial({ color: 0x7a6a58, flatShading: true }),
  wire: new MeshBasicMaterial({ color: 0x2b2622 }),
  /** Every piece paints its water in its own world's colour (see `paintWater`). */
  water: new MeshPhongMaterial({
    color: 0xffffff,
    vertexColors: true,
    specular: 0xcfeaff,
    shininess: 90,
    flatShading: true,
  }),
  /** The endless ground plane; each place gets its world's colour from the ground field. */
  ground: new MeshLambertMaterial({ color: 0xffffff }),
};

/**
 * Give water geometry one colour: the water of the world its piece belongs
 * to, so the sea behind the train keeps its colour when the train enters a
 * world with other water. `rgb` holds sRGB components (0..1), as in EnvParams.
 */
export function paintWater(geo: BufferGeometry, rgb: { r: number; g: number; b: number }): void {
  const c = new Color().setRGB(rgb.r, rgb.g, rgb.b, 'srgb');
  const n = geo.attributes.position!.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
}

/** Shared clock for animated materials (seconds). */
export const MAT_TIME = { value: 0 };

// Gentle moving ripples on all water (sea, rivers, harbour), cheap enough for an iPad.
MAT.water.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = MAT_TIME;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
    .replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform float uTime;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float rip = sin(vWPos.x * 0.35 + uTime * 1.3) * sin(vWPos.z * 0.29 - uTime * 0.9)
                + 0.5 * sin((vWPos.x + vWPos.z) * 0.9 + uTime * 2.1);
      diffuseColor.rgb *= 0.9 + 0.08 * rip;
      diffuseColor.rgb += vec3(0.08) * smoothstep(1.15, 1.45, rip);`,
    );
};

/** Soft round dot for particles (snow, sand, fireflies). */
export function dotTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new CanvasTexture(c);
}

/** Subtle brightness noise so the endless ground plane does not look flat. */
export function makeGroundTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, size, size);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 180; i++) {
    const v = Math.floor(222 + rnd() * 33);
    g.fillStyle = `rgb(${v},${v},${v})`;
    const r = 3 + rnd() * 14;
    const x = rnd() * size;
    const y = rnd() * size;
    // Draw wrapped so the texture tiles seamlessly.
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        g.beginPath();
        g.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        g.fill();
      }
  }
  const tex = new CanvasTexture(c);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export const shade = (hex: number, f: number): number => {
  const c = new Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l * f)));
  return c.getHex();
};
