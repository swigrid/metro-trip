/*
 * The parent's station announcements in the App Store edition: kept as files
 * in the app's own storage (Application Support, in the device's backups)
 * by the MetroStore plugin, not only in the web view's IndexedDB, which the
 * system could clear. Announcements recorded before (in IndexedDB) move over
 * once.
 */
import { registerPlugin } from '@capacitor/core';
import { RecordingStore, type Recording, type Recordings } from '../audio/recordings';
import { isWorldId, type WorldId } from '../core/types';

interface RecordingPlugin {
  putRecording(o: { world: string; data: string; type: string }): Promise<void>;
  getRecording(o: {
    world: string;
  }): Promise<{ data?: string | null; type?: string | null; created?: number }>;
  deleteRecording(o: { world: string }): Promise<void>;
  listRecordings(): Promise<{ worlds: string[] }>;
}

const MetroStore = registerPlugin<RecordingPlugin>('MetroStore');

/** A blob as base64 (without the data: prefix), for the trip over the bridge. */
export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function fromBase64(data: string, type: string): Blob {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export class NativeRecordings implements Recordings {
  async get(world: WorldId): Promise<Recording | null> {
    try {
      const r = await MetroStore.getRecording({ world });
      if (!r.data) return null;
      const type = r.type || 'audio/mp4';
      return { blob: fromBase64(r.data, type), type, created: r.created ?? 0 };
    } catch {
      return null;
    }
  }

  async put(world: WorldId, blob: Blob): Promise<void> {
    await MetroStore.putRecording({ world, data: await toBase64(blob), type: blob.type || 'audio/mp4' });
  }

  async remove(world: WorldId): Promise<void> {
    await MetroStore.deleteRecording({ world });
  }

  async list(): Promise<WorldId[]> {
    try {
      return (await MetroStore.listRecordings()).worlds.filter(isWorldId);
    } catch {
      return [];
    }
  }
}

/** The app's announcements; whatever is still in IndexedDB moves to the files first. */
export async function prepareRecordings(): Promise<Recordings> {
  const files = new NativeRecordings();
  const old = new RecordingStore();
  try {
    for (const w of await old.list()) {
      const rec = await old.get(w);
      if (rec) await files.put(w, rec.blob);
      await old.remove(w);
    }
  } catch {
    // Nothing to move, or IndexedDB not there: the files are what counts.
  }
  return files;
}
