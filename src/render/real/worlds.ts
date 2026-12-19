/*
 * The light, sky and haze of the realistic mountains and desert (landscape
 * preview only): a warm late afternoon in the Alps, a clear hot day in a red
 * canyon. Replaces the two worlds' env when REAL_ON; everything else of the
 * worlds (what is built, where the line goes) stays as it is.
 */
import { makeEnv } from '../../core/env';
import { WORLDS } from '../../core/worlds';
import { REAL_ON } from './flags';

if (REAL_ON) {
  WORLDS.mountains.env = makeEnv({
    skyTop: 0x3f78c2,
    skyHorizon: 0xcfdbe6,
    fog: 0xb9c9d9,
    ground: 0x7d8a5a,
    water: 0x5f8fa8,
    sun: 0xffe0b5,
    sunDisc: 0xfff3d6,
    hemiSky: 0xc6dbf2,
    hemiGround: 0x7a6e58,
    sunIntensity: 3.4,
    hemiIntensity: 0.55,
    sunElevation: 0.62,
    fogNear: 140,
    fogFar: 2300,
    clouds: 0,
    real: 1,
  });
  WORLDS.desert.env = makeEnv({
    skyTop: 0x3a78cc,
    skyHorizon: 0xeed9bd,
    fog: 0xe3cdb0,
    ground: 0xc79a6a,
    water: 0x3aa6c9,
    sun: 0xfff0d6,
    sunDisc: 0xfffbe6,
    hemiSky: 0xd6e4f5,
    hemiGround: 0xa8714a,
    sunIntensity: 3.6,
    hemiIntensity: 0.6,
    sunElevation: 0.78,
    fogNear: 160,
    fogFar: 2100,
    sand: 0.15,
    clouds: 0,
    real: 1,
  });
}
