import {
  isStickerId,
  PAGE_TRAIN,
  pageFull,
  STICKERS,
  stickerWorld,
  trainPage,
  type StickerId,
} from './album';
import { ALL_WORLDS, isWorldId, type WorldId } from './types';
import { UNLOCK_ORDER, WORLDS } from './worlds';
import { parsePaint, parseStation, type MyStation, type TrainPaint } from './workshop';
import { storagePrefix } from './edition';
import type { WorldCounts } from './lure';

/** Where the game is saved: the preview keeps its own (see edition.ts). */
export const saveKey = (preview?: boolean): string => `${storagePrefix(preview)}:v1`;
export const SAVE_KEY = saveKey();
/**
 * Format of the saved data. Version 2 (0.7.1): the English words are the
 * recorded clips. Before, in 0.3.0 and 0.4.0, the device's own speech voice
 * said them, and a parent who disliked it switched the words off; that choice
 * stayed in the save and silenced the recorded voice too. A save without this
 * version (also from 0.5.0 to 0.7.0, which kept such an "off") gets the words
 * back on once; from then on the parent's choice holds.
 *
 * Later additions (the album and the depot's special trains in 0.10.0, the
 * parent's switches for new features) need no new version: whatever an older
 * save lacks starts empty or at its default.
 */
export const SAVE_VERSION = 2;
export const PLAY_MINUTE_OPTIONS = [10, 15, 20, 30, 0] as const;
export type Quality = 'auto' | 'high' | 'low';

/**
 * New parts of the game the parent can switch off (and on again) in the
 * parent menu, so whatever does not catch on can go without a new version.
 */
export interface Features {
  /** Travellers with a destination, who give stickers for the album. */
  passengers: boolean;
  /** Now and then something comes along the line to spot and tap (a sticker). */
  seek: boolean;
  /** A new game starts with three worlds and riding opens the others one by one (off: all at once). */
  unlockWorlds: boolean;
  /** The workshop in the depot: paint trains, build a station (off: ordinary trains and stations). */
  workshop: boolean;
  /** Luring into other worlds (see lure.ts): a peek behind a junction button into its world... */
  peek: boolean;
  /** ...a friend from the favourite world who wants to visit another one... */
  friend: boolean;
  /** ...a full album page makes travellers rather want worlds with gaps on their page... */
  pull: boolean;
  /** ...and the favourite world grows new things. */
  grow: boolean;
  /** The Christmas world off the snowy mountains (see worlds.ts): there all year round unless switched off. */
  christmas: boolean;
  /** The big moment of every world and its film shot (see scenic.ts): a viaduct over a valley, a loop round a peak... */
  scenic: boolean;
}

export const DEFAULT_FEATURES: Features = {
  passengers: true,
  seek: true,
  unlockWorlds: true,
  workshop: true,
  peek: true,
  friend: true,
  pull: true,
  grow: true,
  christmas: true,
  scenic: true,
};

/** The worlds a new game starts with, and the order the others open in. */
export const FIRST_WORLDS: readonly WorldId[] = ['meadow', 'mountains', 'sea'];
/** A further world opens after every this many stations (riding, not skill). */
export const UNLOCK_EVERY_STATIONS = 4;

/**
 * How the train goes: the trip ("Výlet"), where everything goes by itself,
 * or the driver ("Strojvodca"), where it stops at a start, a red signal and
 * a junction and waits for the child.
 */
export type RideMode = 'trip' | 'driver';
export const RIDE_MODES: readonly RideMode[] = ['trip', 'driver'];

export interface Settings {
  /** Minutes of play before the metro goes to sleep; 0 = no limit. */
  playMinutes: number;
  /** Master volume 0..1. */
  volume: number;
  quality: Quality;
  /** Say in English what the child picked. */
  voice: boolean;
  features: Features;
  /** The mode picked last (the start screen offers it first). */
  mode: RideMode;
}

export interface SaveData {
  /** See SAVE_VERSION. */
  version: number;
  visited: WorldId[];
  trainId: string;
  settings: Settings;
  /** Stickers in the album (each once). */
  stickers: StickerId[];
  /** Special trains unlocked in the depot by full album pages; they stay even if a page grows. */
  trains: string[];
  /** Unlocked trains the child has not seen in the depot yet (the depot button glows). */
  newTrains: string[];
  /** Worlds open to ride to (they stay open), and stations served towards the next one. */
  unlocked: WorldId[];
  stations: number;
  /** The child's paint on each train (by train set id), and the child's own station. */
  paint: Record<string, TrainPaint>;
  station: MyStation | null;
  /** Stations served in each world (the favourite world, see lure.ts). */
  worldStations: WorldCounts;
}

export const DEFAULT_SETTINGS: Settings = {
  playMinutes: 15,
  volume: 0.8,
  quality: 'auto',
  voice: true,
  features: { ...DEFAULT_FEATURES },
  mode: 'trip',
};
export const DEFAULT_TRAIN = 'green';

export const defaultSave = (startWorld: WorldId): SaveData => ({
  version: SAVE_VERSION,
  visited: [startWorld],
  trainId: DEFAULT_TRAIN,
  settings: { ...DEFAULT_SETTINGS, features: { ...DEFAULT_FEATURES } },
  stickers: [],
  trains: [],
  newTrains: [],
  unlocked: [...FIRST_WORLDS],
  stations: 0,
  paint: {},
  station: null,
  worldStations: {},
});

/** Minimal storage interface so tests can use an in-memory map. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const num = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const SPECIAL_TRAINS: readonly string[] = Object.values(PAGE_TRAIN);

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Parse stored data defensively; anything broken falls back to defaults.
 * `trainIds` are the trains there from the start; a special train counts
 * only once it is unlocked.
 */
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
  const visited = [...new Set(list(d.visited).filter(isWorldId))];
  if (!visited.includes(startWorld)) visited.unshift(startWorld);
  const stickers = [...new Set(list(d.stickers).filter(isStickerId))];
  const trains = [
    ...new Set(
      list(d.trains).filter((t): t is string => typeof t === 'string' && SPECIAL_TRAINS.includes(t)),
    ),
  ];
  const newTrains = [...new Set(list(d.newTrains).filter((t): t is string => trains.includes(t as string)))];
  const owned = (id: unknown): id is string =>
    typeof id === 'string' && (trainIds.includes(id) || trains.includes(id));
  const trainId = owned(d.trainId) ? d.trainId : base.trainId;
  const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as Record<string, unknown>;
  const minutes = (PLAY_MINUTE_OPTIONS as readonly number[]).includes(s.playMinutes as number)
    ? (s.playMinutes as number)
    : DEFAULT_SETTINGS.playMinutes;
  const quality: Quality = s.quality === 'high' || s.quality === 'low' ? s.quality : 'auto';
  const f = (s.features && typeof s.features === 'object' ? s.features : {}) as Record<string, unknown>;
  const flag = (k: keyof Features) => (typeof f[k] === 'boolean' ? (f[k] as boolean) : DEFAULT_FEATURES[k]);
  const features: Features = {
    passengers: flag('passengers'),
    seek: flag('seek'),
    unlockWorlds: flag('unlockWorlds'),
    workshop: flag('workshop'),
    peek: flag('peek'),
    friend: flag('friend'),
    pull: flag('pull'),
    grow: flag('grow'),
    christmas: flag('christmas'),
    scenic: flag('scenic'),
  };
  const worldStations: WorldCounts = {};
  const rawCounts = d.worldStations && typeof d.worldStations === 'object' ? d.worldStations : {};
  for (const [w, n] of Object.entries(rawCounts as Record<string, unknown>)) {
    const c = num(n, 0, 1e6, 0);
    if (isWorldId(w) && c > 0) worldStations[w] = Math.floor(c);
  }
  const paint: Record<string, TrainPaint> = {};
  const rawPaint = d.paint && typeof d.paint === 'object' ? (d.paint as Record<string, unknown>) : {};
  for (const [id, v] of Object.entries(rawPaint)) {
    const p = parsePaint(v);
    if (p && (trainIds.includes(id) || trains.includes(id))) paint[id] = p;
  }
  // Worlds open: those saved, and always the first three and every world already discovered
  // (a save from before 0.13 keeps everything it had).
  const open = new Set<WorldId>([...FIRST_WORLDS, ...visited, ...list(d.unlocked).filter(isWorldId)]);
  const unlocked = ALL_WORLDS.filter((w) => open.has(w));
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
      features,
      mode: s.mode === 'driver' ? 'driver' : 'trip',
    },
    stickers,
    trains,
    newTrains,
    unlocked,
    stations: num(d.stations, 0, 1e6, 0),
    paint,
    station: parseStation(d.station),
    worldStations,
  };
}

function readSafely(store: KeyValueStore | null, key: string): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/**
 * Special trains come with the stickers, quickly at first: the first after two
 * stickers in the album (a few minutes of play), the second after four, then
 * one every three more. A full page still unlocks its own train too.
 */
export const TRAIN_AT: readonly number[] = [2, 4, 7, 10, 13, 16, 19, 22, 25];

/** Is a world part of the game now? A side world only with its switch on (the Christmas world). */
export const worldShown = (w: WorldId, f: Features): boolean => !WORLDS[w].from || f.christmas;

/** How many special trains `stickers` stickers in the album have earned. */
export const trainsDue = (stickers: number): number => TRAIN_AT.filter((n) => stickers >= n).length;

/** What a new sticker did: whether it was new, filled its page and unlocked trains. */
export interface StickerResult {
  fresh: boolean;
  full: boolean;
  /** The special trains it unlocked just now (in the order they come into the depot). */
  unlocked: string[];
}

export class SaveStore {
  data: SaveData;

  constructor(
    private readonly store: KeyValueStore | null,
    private readonly startWorld: WorldId,
    private readonly trainIds: readonly string[],
    private readonly key: string = SAVE_KEY,
  ) {
    this.data = parseSave(readSafely(store, key), startWorld, trainIds);
  }

  persist(): void {
    try {
      this.store?.setItem(this.key, JSON.stringify(this.data));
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

  /** May the child ride this train (there from the start, or unlocked)? */
  hasTrain(id: string): boolean {
    return this.trainIds.includes(id) || this.data.trains.includes(id);
  }

  setTrain(id: string): void {
    if (!this.hasTrain(id)) return;
    this.data.trainId = id;
    this.persist();
  }

  get stickers(): ReadonlySet<string> {
    return new Set(this.data.stickers);
  }

  /** Put a sticker in the album; a page that gets full unlocks its train. */
  addSticker(id: StickerId): StickerResult {
    const fresh = !this.data.stickers.includes(id);
    if (fresh) this.data.stickers.push(id);
    const world = stickerWorld(id);
    const full = pageFull(world, this.stickers);
    const unlocked: string[] = [];
    const unlock = (train: string) => {
      if (this.data.trains.includes(train)) return;
      this.data.trains.push(train);
      this.data.newTrains.push(train);
      unlocked.push(train);
    };
    if (full) unlock(PAGE_TRAIN[world]);
    // (An album from before this rule may have earned several at once: they come one after another.)
    while (this.data.trains.length < trainsDue(this.data.stickers.length)) {
      const next = this.nextTrain(world);
      if (!next) break;
      unlock(next);
    }
    this.persist();
    return { fresh, full, unlocked };
  }

  /**
   * The special train the next sticker count earns: that of the page the
   * sticker went onto, unless it is already there, else that of the page
   * with the most stickers (the first of equals in the album's order).
   */
  private nextTrain(world: WorldId): string | null {
    if (!this.data.trains.includes(PAGE_TRAIN[world])) return PAGE_TRAIN[world];
    const have = this.stickers;
    const count = (w: WorldId) => STICKERS[w].filter((id) => have.has(id)).length;
    let best: WorldId | null = null;
    const f = this.data.settings.features;
    for (const w of ALL_WORLDS)
      if (worldShown(w, f) && !this.data.trains.includes(PAGE_TRAIN[w]) && (!best || count(w) > count(best)))
        best = w;
    return best ? PAGE_TRAIN[best] : null;
  }

  /** The child opened the depot: the new trains are no longer new. */
  seenTrains(): void {
    if (!this.data.newTrains.length) return;
    this.data.newTrains = [];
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

  setFeature<K extends keyof Features>(key: K, on: Features[K]): void {
    this.updateSettings({ features: { ...this.data.settings.features, [key]: on } });
  }

  /**
   * The worlds the train may ride to now: the unlocked ones, or all when the
   * parent switched unlocking off. A side world (the Christmas world) does not
   * wait to be unlocked: it is open whenever its switch is on.
   */
  openWorlds(all: readonly WorldId[]): WorldId[] {
    const f = this.data.settings.features;
    return all.filter(
      (w) => worldShown(w, f) && (!f.unlockWorlds || !!WORLDS[w].from || this.data.unlocked.includes(w)),
    );
  }

  /**
   * A station served in `here` (counted for the favourite world): every few
   * stations the next world opens (in the order of `all`), unless `unlock` is
   * off (the parent's switch). Returns the world that opened, or null.
   */
  stationServed(all: readonly WorldId[], here?: WorldId, unlock = true): WorldId | null {
    if (here) this.data.worldStations[here] = (this.data.worldStations[here] ?? 0) + 1;
    if (unlock) this.data.stations++;
    let opened: WorldId | null = null;
    if (unlock && this.data.stations % UNLOCK_EVERY_STATIONS === 0) {
      opened = all.find((w) => UNLOCK_ORDER.includes(w) && !this.data.unlocked.includes(w)) ?? null;
      if (opened)
        this.data.unlocked = ALL_WORLDS.filter((w) => w === opened || this.data.unlocked.includes(w));
    }
    this.persist();
    return opened;
  }

  /** The child painted a train or put stickers on it (undefined: back to its own colours). */
  setPaint(trainId: string, p: TrainPaint | undefined): void {
    if (p) this.data.paint[trainId] = p;
    else delete this.data.paint[trainId];
    this.persist();
  }

  setStation(st: MyStation | null): void {
    this.data.station = st;
    this.persist();
  }

  /** Forget discovered worlds (keeps settings and the chosen train). */
  clearDiscoveries(current: WorldId): void {
    this.data.visited = [...new Set([this.startWorld, current])];
    this.persist();
  }

  /**
   * Start over: no stickers, no special trains and only the worlds of now.
   * Settings stay; a special train in use goes back to the first one.
   */
  resetProgress(current: WorldId): void {
    this.data.stickers = [];
    this.data.trains = [];
    this.data.newTrains = [];
    this.data.stations = 0;
    this.data.paint = {};
    this.data.station = null;
    this.data.worldStations = {};
    this.data.unlocked = ALL_WORLDS.filter(
      (w) => FIRST_WORLDS.includes(w) || w === current || w === this.startWorld,
    );
    if (trainPage(this.data.trainId)) this.data.trainId = DEFAULT_TRAIN;
    this.clearDiscoveries(current);
  }
}
