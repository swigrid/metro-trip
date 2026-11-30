import { blendEnv, cloneEnv, type EnvParams } from './env';
import { smoothstep } from './math';
import type { WorldId } from './types';
import { WORLDS } from './worlds';

/**
 * Length of the zone past a junction in which sky, fog, light and weather
 * blend into the next world (metres). The land itself does not blend: it has
 * a border in space (see groundField.ts), and this zone starts right on it.
 */
export const TRANSITION_LENGTH = 220;

/**
 * Blends the environment by where the train is: the blend starts at the
 * junction into the new world and is complete `TRANSITION_LENGTH` metres
 * further, so a transition is tied to the landscape rather than to time. A
 * train that stops halfway keeps the half-and-half sky.
 */
export class WorldTransition {
  world: WorldId;
  private from: EnvParams;
  private startS = -Infinity;

  constructor(world: WorldId) {
    this.world = world;
    this.from = cloneEnv(WORLDS[world].env);
  }

  /** Begin blending into `world`, starting at route distance `atS`. */
  enter(world: WorldId, atS: number, currentS: number): void {
    if (world === this.world) return;
    this.from = this.envAt(currentS);
    this.world = world;
    this.startS = atS;
  }

  /** How far the blend into the current world has come at route distance `s` (0..1, smooth). */
  progress(s: number): number {
    if (!Number.isFinite(this.startS)) return 1;
    return smoothstep(this.startS, this.startS + TRANSITION_LENGTH, s);
  }

  envAt(s: number): EnvParams {
    const t = this.progress(s);
    return t >= 1 ? WORLDS[this.world].env : blendEnv(this.from, WORLDS[this.world].env, t);
  }

  /** Jump straight to a world (new day, tests). */
  reset(world: WorldId): void {
    this.world = world;
    this.from = cloneEnv(WORLDS[world].env);
    this.startS = -Infinity;
  }
}
