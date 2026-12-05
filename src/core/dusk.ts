/*
 * The end of the day: on the way home to the depot dusk falls over every
 * world, towards the city's night sky (stars, lit windows, headlights), while
 * its weather (snow, rain, sand) stays as it is.
 */
import { blendEnv, cloneEnv, type EnvParams } from './env';
import { WORLDS } from './worlds';

/** How dark it gets at most (the world's own light still shows a little). */
export const DUSK_MAX = 0.9;

/** The light of a world at dusk, `k` from 0 (day as usual) to 1 (as night as it gets). */
export function duskEnv(env: EnvParams, k: number): EnvParams {
  const n = WORLDS.city.env;
  const night = cloneEnv(env);
  for (const key of ['skyTop', 'skyHorizon', 'fog', 'sun', 'sunDisc', 'hemiSky', 'hemiGround'] as const)
    night[key] = n[key];
  night.sunIntensity = n.sunIntensity;
  night.hemiIntensity = n.hemiIntensity * 1.2;
  night.night = 1;
  night.clouds = Math.min(env.clouds, 0.3);
  return blendEnv(env, night, Math.max(0, Math.min(1, k)) * DUSK_MAX);
}
