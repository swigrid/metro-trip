/*
 * Two saves of the same child put together, so no progress is ever lost:
 * the App Store edition keeps the save in the web view's local storage, in
 * the app's own native storage and in the parent's iCloud (see
 * native/saveMirror.ts), and any of them may be ahead of the others (a
 * second iPad, a web view whose data the system dropped, an older copy).
 *
 * Progress only grows in this game, so it is put together without
 * conflicts: everything earned on either side stays (stickers, trains,
 * worlds, station counts). The settings, the chosen train and the paint
 * come from `mine` (this device), what only `other` has is added.
 */
import { ALL_WORLDS } from './types';
import type { SaveData } from './save';
import type { WorldCounts } from './lure';

const union = <T>(a: readonly T[], b: readonly T[]): T[] => [...new Set([...a, ...b])];

/** Everything earned in either save; this device's own choices win. */
export function mergeSaves(mine: SaveData, other: SaveData): SaveData {
  const trains = union(mine.trains, other.trains);
  const worldStations: WorldCounts = { ...other.worldStations };
  for (const [w, n] of Object.entries(mine.worldStations) as [keyof WorldCounts, number][])
    worldStations[w] = Math.max(n, worldStations[w] ?? 0);
  const unlocked = new Set([...mine.unlocked, ...other.unlocked]);
  return {
    ...mine,
    version: Math.max(mine.version, other.version),
    visited: union(mine.visited, other.visited),
    stickers: union(mine.stickers, other.stickers),
    trains,
    newTrains: union(mine.newTrains, other.newTrains).filter((t) => trains.includes(t)),
    unlocked: ALL_WORLDS.filter((w) => unlocked.has(w)),
    stations: Math.max(mine.stations, other.stations),
    paint: { ...other.paint, ...mine.paint },
    station: mine.station ?? other.station,
    worldStations,
  };
}

/** A rough measure of progress, to tell an empty save from one with something in it. */
export const progressOf = (d: SaveData): number =>
  d.stickers.length + d.trains.length + d.visited.length + d.unlocked.length + d.stations;
