import { describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { PREVIEW, storagePrefix } from '../src/core/edition';
import { DB_NAME, RecordingStore } from '../src/audio/recordings';
import { SAVE_KEY, saveKey, SaveStore, type KeyValueStore } from '../src/core/save';

const memory = (): KeyValueStore & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
};
const TRAINS = ['green'];

describe('the preview keeps its own things on the device', () => {
  it('the real game keeps its names; the preview has names of its own', () => {
    expect(PREVIEW).toBe(false);
    expect(SAVE_KEY).toBe('metro-na-vylete:v1');
    expect(DB_NAME).toBe('metro-na-vylete');
    expect(saveKey(true)).toBe('metro-na-vylete-preview:v1');
    expect(storagePrefix(true)).toBe('metro-na-vylete-preview');
    expect(saveKey(true)).not.toBe(saveKey(false));
  });

  it('a preview on the same device starts its own game, and its start over leaves the real one alone', () => {
    const mem = memory();
    const game = new SaveStore(mem, 'meadow', TRAINS);
    game.addSticker('cow');
    game.addSticker('sheep');
    const real = mem.map.get(SAVE_KEY);

    const preview = new SaveStore(mem, 'meadow', TRAINS, saveKey(true));
    expect([...preview.stickers]).toEqual([]);
    preview.addSticker('crab');
    preview.resetProgress('meadow');
    preview.addSticker('snowman');
    expect(mem.map.get(SAVE_KEY)).toBe(real);
    expect([...new SaveStore(mem, 'meadow', TRAINS).stickers]).toEqual(['cow', 'sheep']);
    expect([...new SaveStore(mem, 'meadow', TRAINS, saveKey(true)).stickers]).toEqual(['snowman']);
  });

  it('a parent’s recordings in the preview are not the real game’s', async () => {
    const idb = new IDBFactory();
    const game = new RecordingStore(idb);
    const preview = new RecordingStore(idb, storagePrefix(true));
    await game.put('sea', new Blob(['real'], { type: 'audio/mp4' }));
    await preview.put('city', new Blob(['try'], { type: 'audio/mp4' }));
    await preview.remove('sea');
    expect(await game.list()).toEqual(['sea']);
    expect(await preview.list()).toEqual(['city']);
  });
});
