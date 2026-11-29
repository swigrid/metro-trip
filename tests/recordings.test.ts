import { describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { RecordingStore } from '../src/audio/recordings';

describe('RecordingStore (announcements stay on the device)', () => {
  it('stores, lists, replaces and deletes clips per world', async () => {
    const store = new RecordingStore(new IDBFactory());
    expect(await store.get('sea')).toBeNull();
    await store.put('sea', new Blob(['abc'], { type: 'audio/mp4' }));
    await store.put('city', new Blob(['xyz'], { type: 'audio/mp4' }));
    expect((await store.list()).sort()).toEqual(['city', 'sea']);
    const rec = await store.get('sea');
    expect(rec?.type).toBe('audio/mp4');
    expect(rec?.blob.size).toBe(3);
    await store.put('sea', new Blob(['abcdef'], { type: 'audio/mp4' }));
    expect((await store.get('sea'))?.blob.size).toBe(6);
    await store.remove('sea');
    expect(await store.list()).toEqual(['city']);
  });

  it('degrades gracefully without IndexedDB', async () => {
    const store = new RecordingStore(null);
    expect(store.available).toBe(false);
    expect(await store.get('sea')).toBeNull();
    expect(await store.list()).toEqual([]);
  });
});
