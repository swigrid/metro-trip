import type { Material, Mesh, Object3D } from 'three';
import { MAT } from './materials';

/**
 * A new piece of track is built far ahead, but at the far end of a clear
 * day's view (by the sea the fog thins out only past 300 m) it would still
 * pop up out of nothing. Instead it comes out of the haze: for a moment its
 * materials are dithered (alpha hash: no sorting, the same depth as when
 * solid) from invisible to whole, then it gets the shared materials back.
 */

/** Seconds a new piece takes to come out of the haze. */
export const FADE_S = 1.6;

/** The shared materials a piece's meshes use (the landscape preview adds its own, see `fadeAlso`). */
const SHARED: Material[] = [
  MAT.scenery,
  MAT.sceneryDouble,
  MAT.glow,
  MAT.rail,
  MAT.sleeper,
  MAT.wire,
  MAT.water,
];

const templates = new Map<Material, Material>();

/** Another shared material whose pieces come out of the haze too. */
export function fadeAlso(m: Material): void {
  if (!SHARED.includes(m)) SHARED.push(m);
}

/** A material's clone keeps its own shader changes (clone() leaves out onBeforeCompile). */
function twin(m: Material): Material {
  const t = m.clone();
  if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) {
    t.onBeforeCompile = m.onBeforeCompile;
    const key = m.customProgramCacheKey();
    t.customProgramCacheKey = () => key;
  }
  return t;
}

/** The dithered twin of a shared material (one per kind, cloned per piece). */
function template(m: Material): Material {
  let t = templates.get(m);
  if (!t) {
    t = twin(m);
    t.alphaHash = true;
    templates.set(m, t);
  }
  return t;
}

/** Every dithered material, so the game can compile their shaders before the ride (see warmUp). */
export function fadeTemplates(): { base: Material; fade: Material }[] {
  return SHARED.map((base) => ({ base, fade: template(base) }));
}

export class Fade {
  private readonly swaps: { mesh: Mesh; base: Material; fade: Material }[] = [];
  private readonly mats = new Map<Material, Material>();
  private t = 0;
  done = false;

  constructor(root: Object3D) {
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const base = mesh.material;
      if (!SHARED.includes(base)) return;
      let fade = this.mats.get(base);
      if (!fade) {
        fade = twin(template(base));
        fade.opacity = 0;
        this.mats.set(base, fade);
      }
      mesh.material = fade;
      this.swaps.push({ mesh, base, fade });
    });
  }

  /** Advance by `dt` seconds; true once the piece is whole again. */
  update(dt: number): boolean {
    if (this.done) return true;
    this.t += dt;
    const k = Math.min(1, this.t / FADE_S);
    const o = k * k * (3 - 2 * k);
    for (const m of this.mats.values()) m.opacity = o;
    if (k >= 1) this.finish();
    return this.done;
  }

  /** Give every mesh its shared material back (unless something else swapped it meanwhile). */
  finish(): void {
    if (this.done) return;
    this.done = true;
    for (const { mesh, base, fade } of this.swaps) if (mesh.material === fade) mesh.material = base;
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
  }
}
