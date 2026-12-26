/*
 * Which model draws a train: the detailed design (the default) or the earlier
 * simple one (DETAILED_TRAINS in trainLook.ts, or the design preview's
 * switch). The game asks here for every train.
 */
import { DetailedMetro } from './metroDetail';
import { SteamTrain } from './steamTrain';
import { DetailedSteam } from './steamDetail';
import { TrainModel, type TrainBase, type TrainLook } from './train';
import { NEW_TRAIN } from './trainLook';
import type { TrainSet } from './trainSets';

/** The steam trains with a detailed design (all of them). */
export const DETAILED_STEAM: readonly string[] = [
  'steam-green',
  'steam-red',
  'steam-blue',
  'steam-black',
  'steam-seaside',
  'steam-gold',
  'steam-jungle',
  'steam-harbour',
  'steam-christmas',
];

/** A model for `set`: the detailed one when `detailed` (and there is one), otherwise today's. */
export function buildTrain(set: TrainSet, detailed: boolean, look: TrainLook = {}): TrainBase {
  if (set.kind === 'metro') return detailed ? new DetailedMetro(set, look) : new TrainModel(set, look);
  return detailed && DETAILED_STEAM.includes(set.id)
    ? new DetailedSteam(set, look)
    : new SteamTrain(set, look);
}

/** The game's model for `set`: the detailed one unless the switch in trainLook.ts is off. */
export const gameTrain = (set: TrainSet, look: TrainLook = {}): TrainBase =>
  buildTrain(set, NEW_TRAIN.on, look);
