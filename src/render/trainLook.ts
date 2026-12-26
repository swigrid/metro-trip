/*
 * Which trains the game draws: the detailed ones (the design of December 2026,
 * render/metroDetail.ts and render/steamDetail.ts, with their pictures in
 * ui/trainArt.ts) or the earlier simple ones (render/train.ts,
 * render/steamTrain.ts, ui/icons.ts). DETAILED_TRAINS is the one switch back.
 */

/** The detailed trains and their pictures; `false` brings back the earlier trains everywhere. */
export const DETAILED_TRAINS = true;

/** What the game draws now (the design preview can switch it while it runs). */
export const NEW_TRAIN = { on: DETAILED_TRAINS };
