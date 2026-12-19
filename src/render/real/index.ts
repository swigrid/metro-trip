/*
 * The realistic look of the landscape preview (ukážka krajiny, see
 * docs/ukazka-krajina.md and flags.ts): the land everything stands on, its
 * textures, the light and the haze. Everything here is off unless REAL_ON.
 */
import {
  type DataArrayTexture,
  type DataTexture,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { REAL_ON } from './flags';
import { LandField } from './field';
import { RealTerrain } from './terrain';
import { Forest } from './forest';
import { SkyLight } from './atmosphere';
import type { EnvParams } from '../../core/env';
import type { Vector3 } from 'three';
import { BUILT_LAYERS, LAND_LAYERS, loadArray, loadRelief } from './textures';
import { GeoBuilder } from '../kit';
import { materialOf, REAL_MAT, setSceneryTextures } from './scenery';
import { RAIL_MAT } from './track';
import { fadeAlso } from '../fade';

if (REAL_ON) {
  // Every built thing says what it is made of; realistic pieces come out of the haze too.
  GeoBuilder.materials = materialOf;
  fadeAlso(REAL_MAT.scenery);
  fadeAlso(RAIL_MAT);
}

/** The shape of the realistic land, shared by everything that stands on it. */
export const LAND = new LandField();

/** How high the ground is at (x, z): the realistic land's height, 0 elsewhere (and in the old look). */
export function groundY(x: number, z: number): number {
  return REAL_ON ? LAND.heightAt(x, z) : 0;
}

interface Assets {
  relief: DataTexture;
  landC: DataArrayTexture;
  landN: DataArrayTexture;
  builtC: DataArrayTexture;
  builtN: DataArrayTexture;
}
let assets: Promise<Assets> | null = null;

/** Start loading the relief and the textures (once); resolves when they are in memory. */
export function loadRealAssets(): Promise<Assets> {
  assets ??= (async () => {
    const [relief, landC, landN, builtC, builtN] = await Promise.all([
      loadRelief(),
      loadArray(LAND_LAYERS, 'c', 1024),
      loadArray(LAND_LAYERS, 'n', 512),
      loadArray(BUILT_LAYERS, 'c', 512),
      loadArray(BUILT_LAYERS, 'n', 512),
    ]);
    LAND.relief = relief.data;
    setSceneryTextures({ colour: builtC, normal: builtN });
    return { relief: relief.tex, landC, landN, builtC, builtN };
  })();
  return assets;
}

/** The realistic land and light in the game's scene. */
export class RealWorld {
  terrain: RealTerrain | null = null;
  readonly forest: Forest;
  private readonly skyLight: SkyLight;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    /** May something `r` metres round stand at (x, z)? (The pieces' ground plan.) */
    free: (x: number, z: number, r: number) => boolean,
  ) {
    this.forest = new Forest(scene, LAND, free);
    this.skyLight = new SkyLight(renderer);
    void loadRealAssets().then((a) => {
      this.terrain = new RealTerrain(this.renderer, this.scene, LAND, a.relief);
      this.terrain.setTextures(a.landC, a.landN);
    });
  }

  /** The realistic land is on screen (its textures are loaded): load-time checks. */
  get ready(): boolean {
    return !!this.terrain?.ready;
  }

  private readonly hidden = new Set<string>();

  /** Performance checks: leave out a part ('forest', 'terrain'). */
  hide(part: string, hidden: boolean): void {
    if (hidden) this.hidden.add(part);
    else this.hidden.delete(part);
  }

  /** Every frame, before drawing: the land follows the camera and the line, the sky lights it. */
  update(camera: PerspectiveCamera, env: EnvParams, sunDir: Vector3, dt: number): void {
    const real = env.real;
    const show = real > 0.001 || LAND.segs.length > 0;
    this.scene.environment = this.skyLight.update(env, sunDir, dt);
    // Realistic materials take most of their soft light from the sky; elsewhere it stays faint.
    this.scene.environmentIntensity = 0.25 + 0.75 * real;
    this.renderer.toneMappingExposure = 1 + 0.15 * real;
    this.terrain?.update(camera, show && !this.hidden.has('terrain'));
    if (this.terrain?.ready && LAND.relief)
      this.forest.update(camera.position, show && !this.hidden.has('forest'));
  }
}
