import { makeEnv, type EnvParams } from './env';
import type { PieceKind, WorldId } from './types';

export interface WorldDef {
  id: WorldId;
  env: EnvParams;
  /**
   * Relative weights of piece kinds generated while the train stays in this
   * world. Level crossings come about once every one or two minutes, more
   * often in the city than in the tunnel-riddled mountains or the desert.
   */
  kinds: Partial<Record<PieceKind, number>>;
  /** Kind of the first piece of the world, the one visible from the junction. */
  signature: Exclude<PieceKind, 'scenic'>;
  /** Water lies along one side of the line; branches always turn inland. */
  water?: boolean;
  /**
   * An avenue runs along one side of the line (the city): branches always
   * leave on the other side, so no track ever runs across it.
   */
  avenue?: boolean;
  /**
   * A world off the main row, reached only by a junction from this one (the
   * Christmas world, from the snowy mountains). It is not among the worlds
   * that open one by one: it is open whenever the parent's switch has it on.
   */
  from?: WorldId;
  /**
   * No overhead line here: every train becomes a steam express on the way in
   * (the Christmas world). The wire ends a little way in, where the train
   * changes, and starts again a little way into the next world (catenary.ts).
   */
  steam?: boolean;
}

/**
 * How often a junction in a side world's `from` world leads into it: the
 * child who stays in the snow gets pulled further (at the latest every
 * second junction there, see Route).
 */
export const SIDE_WORLD_CHANCE = 0.5;

const W = (
  id: WorldId,
  signature: Exclude<PieceKind, 'scenic'>,
  kinds: WorldDef['kinds'],
  env: EnvParams,
  water = false,
  avenue = false,
): WorldDef => ({
  id,
  signature,
  kinds,
  env,
  ...(water ? { water } : {}),
  ...(avenue ? { avenue } : {}),
});

export const WORLDS: Record<WorldId, WorldDef> = {
  meadow: W(
    'meadow',
    'bridge',
    { plain: 2, hills: 2, bridge: 3, crossing: 3.5 },
    makeEnv({
      skyTop: 0x4f9de6,
      skyHorizon: 0xc4e6f7,
      fog: 0xc4e6f7,
      ground: 0x68a64c,
      water: 0x3f9bd8,
      sun: 0xfff1d6,
      sunDisc: 0xfff4c2,
      hemiSky: 0xdcefff,
      hemiGround: 0x5d7f45,
      sunIntensity: 2.6,
      hemiIntensity: 1.25,
      sunElevation: 0.85,
      fogNear: 90,
      fogFar: 270,
      clouds: 0.7,
    }),
  ),
  mountains: W(
    'mountains',
    'tunnel',
    { plain: 1, hills: 1, tunnel: 3, viaduct: 1, crossing: 1.5 },
    makeEnv({
      skyTop: 0x88a2bf,
      skyHorizon: 0xdbe4ee,
      fog: 0xdbe4ee,
      ground: 0xeef3f8,
      water: 0x7fb2d6,
      sun: 0xe8f0ff,
      sunDisc: 0xf4f8ff,
      hemiSky: 0xf0f5ff,
      hemiGround: 0x9aa8b8,
      sunIntensity: 1.7,
      hemiIntensity: 1.55,
      sunElevation: 0.6,
      fogNear: 40,
      fogFar: 175,
      snow: 1,
      clouds: 0.9,
    }),
  ),
  sea: W(
    'sea',
    'plain',
    { plain: 3, hills: 1, viaduct: 1, crossing: 2.5 },
    makeEnv({
      skyTop: 0x5468ad,
      skyHorizon: 0xffb27a,
      fog: 0xf3b48d,
      ground: 0xe6cf98,
      water: 0x2f86c9,
      sun: 0xffb877,
      sunDisc: 0xffa04f,
      hemiSky: 0xffd9c0,
      hemiGround: 0x9a7f5a,
      sunIntensity: 2.4,
      hemiIntensity: 1.15,
      sunElevation: 0.22,
      fogNear: 110,
      fogFar: 320,
      clouds: 0.35,
    }),
    true,
  ),
  city: W(
    'city',
    'viaduct',
    { plain: 2, viaduct: 2, tunnel: 1, crossing: 3.5 },
    makeEnv({
      skyTop: 0x060a1e,
      skyHorizon: 0x1f2c5a,
      fog: 0x141d3d,
      ground: 0x30353f,
      water: 0x1d3557,
      sun: 0x9fb4ff,
      sunDisc: 0xf2f0dc,
      hemiSky: 0x6f7fb8,
      hemiGround: 0x23262e,
      sunIntensity: 0.45,
      hemiIntensity: 0.7,
      sunElevation: 0.7,
      fogNear: 60,
      fogFar: 220,
      night: 1,
      clouds: 0,
    }),
    false,
    true,
  ),
  desert: W(
    'desert',
    'viaduct',
    { plain: 2, hills: 1, viaduct: 2, crossing: 1.5 },
    makeEnv({
      skyTop: 0x3a8ad6,
      skyHorizon: 0xf6dfb4,
      fog: 0xf1d7a9,
      ground: 0xe1b874,
      water: 0x3aa6c9,
      sun: 0xfff0c8,
      sunDisc: 0xfffbe6,
      hemiSky: 0xfff2d8,
      hemiGround: 0xb0875a,
      sunIntensity: 3.0,
      hemiIntensity: 1.2,
      sunElevation: 1.1,
      fogNear: 80,
      fogFar: 270,
      sand: 0.8,
      clouds: 0.1,
    }),
  ),
  jungle: W(
    'jungle',
    'bridge',
    { plain: 2, bridge: 2, tunnel: 1, hills: 1, crossing: 2 },
    makeEnv({
      skyTop: 0x5fa9c2,
      skyHorizon: 0xcbe8d1,
      fog: 0xa9d2b5,
      ground: 0x3d7a34,
      water: 0x3c8f8a,
      sun: 0xfff4d0,
      sunDisc: 0xfffbe0,
      hemiSky: 0xe0f5e0,
      hemiGround: 0x2f5a2a,
      sunIntensity: 2.0,
      hemiIntensity: 1.3,
      sunElevation: 0.95,
      fogNear: 40,
      fogFar: 170,
      fireflies: 0.6,
      rain: 0.15,
      clouds: 0.6,
    }),
  ),
  harbor: W(
    'harbor',
    'viaduct',
    { plain: 2, viaduct: 2, crossing: 2 },
    makeEnv({
      skyTop: 0x5d9ed6,
      skyHorizon: 0xd6e7f1,
      fog: 0xcfdde7,
      ground: 0x8e959d,
      water: 0x2b6c9c,
      sun: 0xfff5e0,
      sunDisc: 0xfffbe8,
      hemiSky: 0xe8f2ff,
      hemiGround: 0x6d7378,
      sunIntensity: 2.4,
      hemiIntensity: 1.3,
      sunElevation: 0.75,
      fogNear: 80,
      fogFar: 260,
      clouds: 0.8,
    }),
    true,
  ),
  rainbow: W(
    'rainbow',
    'hills',
    { plain: 2, hills: 2, bridge: 2, crossing: 3 },
    makeEnv({
      skyTop: 0x76869a,
      skyHorizon: 0xc9d1d9,
      fog: 0xb9c3cd,
      ground: 0x73a858,
      water: 0x5a8fb8,
      sun: 0xf2f4f8,
      sunDisc: 0xfdfdf5,
      hemiSky: 0xe6ebf2,
      hemiGround: 0x5e7f4c,
      sunIntensity: 1.5,
      hemiIntensity: 1.45,
      sunElevation: 0.7,
      fogNear: 55,
      fogFar: 200,
      rain: 1,
      rainbow: 1,
      clouds: 1,
    }),
  ),
  // Christmas at the North Pole (own design, the mood of a snowy Christmas Eve): evening, snow
  // falling, northern lights; giant presents to ride through. Reached from the snowy mountains.
  christmas: {
    // The first piece is open track: the change into the express happens there, in sight.
    ...W(
      'christmas',
      'plain',
      { plain: 2, hills: 1.5, tunnel: 1.5, bridge: 1, crossing: 1.5 },
      makeEnv({
        skyTop: 0x0a1238,
        skyHorizon: 0x3a4a8c,
        fog: 0x33457e,
        ground: 0xf2f6fc,
        water: 0x5f8fc4,
        sun: 0xc4d2ff,
        sunDisc: 0xfff4d6,
        hemiSky: 0xa6b8f0,
        hemiGround: 0x6a7aa0,
        sunIntensity: 1.0,
        hemiIntensity: 1.15,
        sunElevation: 0.5,
        fogNear: 60,
        fogFar: 215,
        night: 0.8,
        snow: 1,
        clouds: 0.25,
        aurora: 1,
      }),
    ),
    from: 'mountains',
    steam: true,
  },
};

/** Worlds that are reachable in the current build, in the order shown in the world row. */
export const ENABLED_WORLDS: readonly WorldId[] = [
  'meadow',
  'mountains',
  'sea',
  'city',
  'desert',
  'jungle',
  'harbor',
  'rainbow',
  'christmas',
];

/** Can a junction in `here` lead into `w`? A side world only from its own world (see `WorldDef.from`). */
export const reachable = (w: WorldId, here: WorldId): boolean => {
  const from = WORLDS[w].from;
  return w !== here && (!from || from === here);
};

/** The worlds that open one by one as the child rides (side worlds are open with their switch). */
export const UNLOCK_ORDER: readonly WorldId[] = ENABLED_WORLDS.filter((w) => !WORLDS[w].from);

export const START_WORLD: WorldId = 'meadow';
