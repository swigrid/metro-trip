import { hexToRgb, lerp, lerpRgb, type Rgb } from './math';

/**
 * Everything that makes a world look like itself: sky, light, fog and weather.
 * All values are numeric so two worlds can be blended continuously.
 */
export interface EnvParams {
  skyTop: Rgb;
  skyHorizon: Rgb;
  fog: Rgb;
  ground: Rgb;
  water: Rgb;
  sun: Rgb;
  sunDisc: Rgb;
  hemiSky: Rgb;
  hemiGround: Rgb;
  sunIntensity: number;
  hemiIntensity: number;
  /** Sun height above the horizon in radians; also drives the shadow direction. */
  sunElevation: number;
  fogNear: number;
  fogFar: number;
  /** 0 = day, 1 = night (stars, lit windows, headlights). */
  night: number;
  snow: number;
  rain: number;
  sand: number;
  fireflies: number;
  clouds: number;
  rainbow: number;
  /** Northern lights waving in the sky (the Christmas world). */
  aurora: number;
  /** The realistic look of the landscape preview (0 = the game's own look, see render/real). */
  real: number;
}

type EnvColorKey = {
  [K in keyof EnvParams]: EnvParams[K] extends Rgb ? K : never;
}[keyof EnvParams];
type EnvNumberKey = {
  [K in keyof EnvParams]: EnvParams[K] extends number ? K : never;
}[keyof EnvParams];

export const ENV_COLOR_KEYS: readonly EnvColorKey[] = [
  'skyTop',
  'skyHorizon',
  'fog',
  'ground',
  'water',
  'sun',
  'sunDisc',
  'hemiSky',
  'hemiGround',
];
export const ENV_NUMBER_KEYS: readonly EnvNumberKey[] = [
  'sunIntensity',
  'hemiIntensity',
  'sunElevation',
  'fogNear',
  'fogFar',
  'night',
  'snow',
  'rain',
  'sand',
  'fireflies',
  'clouds',
  'rainbow',
  'aurora',
  'real',
];

export type EnvSpec = { [K in EnvColorKey]: number } & { [K in EnvNumberKey]?: number };

const NUMBER_DEFAULTS: Record<EnvNumberKey, number> = {
  sunIntensity: 2.4,
  hemiIntensity: 1.3,
  sunElevation: 0.9,
  fogNear: 90,
  fogFar: 260,
  night: 0,
  snow: 0,
  rain: 0,
  sand: 0,
  fireflies: 0,
  clouds: 0.5,
  rainbow: 0,
  aurora: 0,
  real: 0,
};

/** Build env params from compact hex-colour data. */
export function makeEnv(spec: EnvSpec): EnvParams {
  const env = {} as Record<string, number | Rgb>;
  for (const k of ENV_COLOR_KEYS) env[k] = hexToRgb(spec[k]);
  for (const k of ENV_NUMBER_KEYS) env[k] = spec[k] ?? NUMBER_DEFAULTS[k];
  return env as unknown as EnvParams;
}

/** Linear blend between two worlds; t = 0 gives `a`, t = 1 gives `b`. */
export function blendEnv(a: EnvParams, b: EnvParams, t: number): EnvParams {
  const out = {} as Record<string, number | Rgb>;
  for (const k of ENV_COLOR_KEYS) out[k] = lerpRgb(a[k], b[k], t);
  for (const k of ENV_NUMBER_KEYS) out[k] = lerp(a[k], b[k], t);
  return out as unknown as EnvParams;
}

export function cloneEnv(e: EnvParams): EnvParams {
  return blendEnv(e, e, 0);
}
