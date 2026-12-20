/*
 * The App Store edition keeps the child's progress in three places, so the
 * system can never take it away:
 *
 *   1. the web view's local storage (what the game reads and writes, as on the web);
 *   2. the app's own native storage (UserDefaults: kept with the app, in the
 *      device's backups, never cleaned up by WebKit);
 *   3. the parent's iCloud (Key-Value Store): the same progress on every
 *      iPad, iPhone and later Apple TV of the family.
 *
 * At start the three are put together (core/saveMerge.ts: nothing earned is
 * ever lost) before the game reads its save; every save of the game then goes
 * to 2 and 3 as well. The native side is the MetroStore plugin in
 * ios/App/App/MetroStorePlugin.swift. Without it (the store build in a
 * browser, for tests and screenshots) the game simply runs on 1.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { parseSave, SAVE_KEY, type KeyValueStore, type SaveData } from '../core/save';
import { mergeSaves, progressOf } from '../core/saveMerge';
import { START_WORLD } from '../core/worlds';
import { TRAIN_IDS } from '../render/trainSets';

interface MetroStorePlugin {
  /** The save kept natively on this device and the one in iCloud (null when none). */
  read(): Promise<{ local?: string | null; cloud?: string | null }>;
  /** Keep this save natively and in iCloud. */
  write(opts: { value: string }): Promise<void>;
  /** A save the web game handed over (metrotrip://import?save=...), once. */
  takeImport(): Promise<{ value?: string | null }>;
  addListener(event: 'import', fn: (data: { value: string }) => void): Promise<{ remove(): Promise<void> }>;
}

const MetroStore = registerPlugin<MetroStorePlugin>('MetroStore');

/** Is the native side there (only in the app)? */
export const nativeSave = (): boolean => Capacitor.isPluginAvailable('MetroStore');

const parse = (raw: string): SaveData => parseSave(raw, START_WORLD, TRAIN_IDS);

/**
 * The saves found, put together: the first one (this web view, then this
 * device's native copy) is "mine", and whatever the others earned is added.
 * Returns null when there is no save at all (a new game).
 */
export function combineSaves(raws: readonly (string | null | undefined)[]): string | null {
  const found = raws.filter((r): r is string => !!r).map(parse);
  if (!found.length) return null;
  // A save with nothing in it (a fresh web view) does not get to be "mine".
  const mineAt = found.findIndex((d) => progressOf(d) > progressOf(parse('{}')));
  const order = mineAt > 0 ? [found[mineAt], ...found.filter((_, i) => i !== mineAt)] : found;
  return JSON.stringify(order.slice(1).reduce(mergeSaves, order[0]));
}

function local(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Local storage that also hands every save of the game to the native side
 * (a moment later, and at once when the app goes to the background).
 */
export class MirroredStorage implements KeyValueStore {
  private pending: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly inner: Storage | null,
    private readonly send: (value: string) => Promise<void>,
  ) {
    const flush = () => this.flush();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush();
    });
    window.addEventListener('pagehide', flush);
  }

  getItem(key: string): string | null {
    return this.inner?.getItem(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.inner?.setItem(key, value);
    if (key !== SAVE_KEY) return;
    this.pending = value;
    if (!this.timer) this.timer = setTimeout(() => this.flush(), 800);
  }

  removeItem(key: string): void {
    this.inner?.removeItem(key);
  }

  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const v = this.pending;
    this.pending = null;
    if (v) this.send(v).catch(() => undefined);
  }
}

/**
 * Put the saves together and give the game its storage. Call before the
 * game starts; it never fails (without the native side, local storage alone).
 */
export async function prepareSave(): Promise<KeyValueStore | null> {
  const store = local();
  if (!nativeSave()) return store;
  try {
    const mine = store?.getItem(SAVE_KEY) ?? null;
    const { local: kept, cloud } = await MetroStore.read();
    // Progress the web game handed over (the child played on the web before) is added too.
    const { value: handed } = await MetroStore.takeImport();
    const merged = combineSaves([mine, kept, cloud, handed]);
    if (merged && merged !== mine) store?.setItem(SAVE_KEY, merged);
    if (merged && (merged !== kept || merged !== cloud)) await MetroStore.write({ value: merged });
    // Handed over while the game runs: add it and start again from the save.
    await MetroStore.addListener('import', ({ value }) => {
      const now = store?.getItem(SAVE_KEY) ?? null;
      const all = combineSaves([now, value]);
      if (!all || all === now) return;
      store?.setItem(SAVE_KEY, all);
      void MetroStore.write({ value: all }).finally(() => location.reload());
    });
  } catch {
    // The native side failed: the game still has its local storage.
  }
  return new MirroredStorage(store, (value) => MetroStore.write({ value }));
}

/** The address that opens the app and hands it this save (from the web game's parent menu). */
export const importUrl = (save: string): string => `metrotrip://import?save=${encodeURIComponent(save)}`;
