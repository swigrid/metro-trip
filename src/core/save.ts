import { isWorldId, type WorldId } from './types';

export const SAVE_KEY = 'metro-na-vylete:v1';
/**
 * Format of the saved data. Version 2 (0.7.1): the English words are the
 * recorded clips. Before, in 0.3.0 and 0.4.0, the device's own speech voice
 * said them, and a parent who disliked it switched the words off; that choice
 * stayed in the save and silenced the recorded voice too. A save without this
 * version (also from 0.5.0 to 0.7.0, which kept such an "off") gets the words
 * back on once; from then on the parent's choice holds.
 */
export const SAVE_VERSION = 2;
export const PLAY_MINUTE_OPTIONS = [10, 15, 20, 30, 0] as const;
export type Quality = 'auto' | 'high' | 'low';

export interface Settings {
  /** Minutes of play before the metro goes to sleep; 0 = no limit. */
  playMinutes: number;
  /** Master volume 0..1. */
  volume: number;
  quality: Quality;
  /** Say in English what the child picked. */
  voice: boolean;
}

export interface SaveData {
  /** See SAVE_VERSION. */
  version: number;
  visited: WorldId[];
  trainId: string;
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  playMinutes: 15,
  volume: 0.8,
  quality: 'auto',
  voice: true,
};
export const DEFAULT_TRAIN = 'green';

export const defaultSave = (startWorld: WorldId): SaveData => ({
  version: SAVE_VERSION,
  visited: [startWorld],
  trainId: DEFAULT_TRAIN,
  settings: { ...DEFAULT_SETTINGS },
});

/** Minimal storage interface so tests can use an in-memory map. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const num = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

/** Parse stored data defensively; anything broken falls back to defaults. */
export function parseSave(raw: string | null, startWorld: WorldId, trainIds: readonly string[]): SaveData {
  const base = defaultSave(startWorld);
  if (!raw) return base;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return base;
  }
  if (!data || typeof data !== 'object') return base;
  const d = data as Record<string, unknown>;
  const visited = Array.isArray(d.visited) ? [...new Set(d.visited.filter(isWorldId))] : [];
  if (!visited.includes(startWorld)) visited.unshift(startWorld);
  const trainId = typeof d.trainId === 'string' && trainIds.includes(d.trainId) ? d.trainId : base.trainId;
  const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as Record<string, unknown>;
  const minutes = (PLAY_MINUTE_OPTIONS as readonly number[]).includes(s.playMinutes as number)
    ? (s.playMinutes as number)
    : DEFAULT_SETTINGS.playMinutes;
  const quality: Quality = s.quality === 'high' || s.quality === 'low' ? s.quality : 'auto';
  // An "off" from the days of the device's speech voice does not silence the recorded one.
  const current = typeof d.version === 'number' && d.version >= SAVE_VERSION;
  return {
    version: current ? (d.version as number) : SAVE_VERSION,
    visited,
    trainId,
    settings: {
      playMinutes: minutes,
      volume: num(s.volume, 0, 1, DEFAULT_SETTINGS.volume),
      quality,
      voice: current && typeof s.voice === 'boolean' ? s.voice : DEFAULT_SETTINGS.voice,
    },
  };
}

function readSafely(store: KeyValueStore | null): string | null {
  try {
    return store?.getItem(SAVE_KEY) ?? null;
  } catch {
    return null;
  }
}

export class SaveStore {
  data: SaveData;

  constructor(
    private readonly store: KeyValueStore | null,
    private readonly startWorld: WorldId,
    private readonly trainIds: readonly string[],
  ) {
    this.data = parseSave(readSafely(store), startWorld, trainIds);
  }

  persist(): void {
    try {
      this.store?.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Private mode or full storage: the game keeps running without saving.
    }
  }

  visit(world: WorldId): boolean {
    if (this.data.visited.includes(world)) return false;
    this.data.visited.push(world);
    this.persist();
    return true;
  }

  isVisited(world: WorldId): boolean {
    return this.data.visited.includes(world);
  }

  setTrain(id: string): void {
    if (!this.trainIds.includes(id)) return;
    this.data.trainId = id;
    this.persist();
  }

  updateSettings(patch: Partial<Settings>): void {
    this.data.settings = parseSave(
      JSON.stringify({ ...this.data, settings: { ...this.data.settings, ...patch } }),
      this.startWorld,
      this.trainIds,
    ).settings;
    this.persist();
  }

  /** Forget discovered worlds (keeps settings and the chosen train). */
  clearDiscoveries(current: WorldId): void {
    this.data.visited = [...new Set([this.startWorld, current])];
    this.persist();
  }
}
