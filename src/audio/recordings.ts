/**
 * Station announcements recorded by a parent. They never leave the device:
 * blobs live in IndexedDB, keyed by world.
 */
import type { WorldId } from '../core/types';

const DB_NAME = 'metro-na-vylete';
const STORE = 'announcements';
export const MAX_RECORDING_S = 8;

export interface Recording {
  blob: Blob;
  type: string;
  created: number;
}

export class RecordingStore {
  private db: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly idb: IDBFactory | null = typeof indexedDB !== 'undefined' ? indexedDB : null,
  ) {}

  get available(): boolean {
    return !!this.idb;
  }

  private open(): Promise<IDBDatabase> {
    if (!this.idb) return Promise.reject(new Error('IndexedDB not available'));
    if (!this.db) {
      this.db = new Promise((resolve, reject) => {
        const req = this.idb!.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
      });
    }
    return this.db;
  }

  private async run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
    });
  }

  async get(world: WorldId): Promise<Recording | null> {
    try {
      return ((await this.run('readonly', (s) => s.get(world))) as Recording | undefined) ?? null;
    } catch {
      return null;
    }
  }

  async put(world: WorldId, blob: Blob): Promise<void> {
    const rec: Recording = { blob, type: blob.type, created: Date.now() };
    await this.run('readwrite', (s) => s.put(rec, world));
  }

  async remove(world: WorldId): Promise<void> {
    await this.run('readwrite', (s) => s.delete(world));
  }

  async list(): Promise<WorldId[]> {
    try {
      return (await this.run('readonly', (s) => s.getAllKeys())) as WorldId[];
    } catch {
      return [];
    }
  }
}

/** Thin wrapper around MediaRecorder with an automatic time limit. */
export class VoiceRecorder {
  private rec: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private done: ((b: Blob | null) => void) | null = null;

  static get supported(): boolean {
    return typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  }

  get recording(): boolean {
    return !!this.rec && this.rec.state === 'recording';
  }

  /** Start recording; resolves with the clip when stopped (or after the limit). */
  async start(): Promise<Promise<Blob | null>> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((t) =>
      MediaRecorder.isTypeSupported?.(t),
    );
    this.rec = new MediaRecorder(this.stream, type ? { mimeType: type } : undefined);
    this.chunks = [];
    const result = new Promise<Blob | null>((resolve) => (this.done = resolve));
    this.rec.ondataavailable = (e) => {
      if (e.data.size) this.chunks.push(e.data);
    };
    this.rec.onstop = () => {
      const blob = this.chunks.length
        ? new Blob(this.chunks, { type: this.rec?.mimeType || type || 'audio/mp4' })
        : null;
      this.cleanup();
      this.done?.(blob);
    };
    this.rec.start();
    this.timer = setTimeout(() => this.stop(), MAX_RECORDING_S * 1000);
    return result;
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
  }

  private cleanup(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }
}
