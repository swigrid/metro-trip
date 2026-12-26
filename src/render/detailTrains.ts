/*
 * Which model draws a train: today's, or the detailed design of the preview
 * (`?vlak=novy`, see ukazka-vlak.html). The game asks here for every train.
 */
import { DetailedMetro, NEW_TRAIN } from './metroDetail';
import { SteamTrain } from './steamTrain';
import { DetailedSteam } from './steamDetail';
import { TrainModel, type TrainBase, type TrainLook } from './train';
import type { TrainSet } from './trainSets';

/** The steam trains with a detailed design so far (the pattern for the others). */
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

/** The game's model for `set`: detailed when the preview asks for it. */
export const gameTrain = (set: TrainSet, look: TrainLook = {}): TrainBase =>
  buildTrain(set, NEW_TRAIN.on, look);
