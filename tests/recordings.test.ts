import { afterEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { MAX_RECORDING_S, RecordingStore, VoiceRecorder, recordClip } from '../src/audio/recordings';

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

/** A stand-in for the browser's MediaRecorder: records until stopped, then hands over one chunk. */
class FakeMediaRecorder {
  static isTypeSupported = (t: string) => t === 'audio/mp4';
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(
    _stream: unknown,
    readonly opts?: { mimeType: string },
  ) {}
  get mimeType(): string {
    return this.opts?.mimeType ?? '';
  }
  start(): void {
    this.state = 'recording';
  }
  stop(): void {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['clip'], { type: 'audio/mp4' }) });
    this.onstop?.();
  }
}

describe('VoiceRecorder (parent announcements)', () => {
  const microphone = () => {
    const stopped: string[] = [];
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop: () => stopped.push('mic') }] }),
      },
    });
    return stopped;
  };
  afterEach(() => vi.unstubAllGlobals());

  /** Has `p` settled yet? (gives pending callbacks a turn first) */
  const settled = async (p: Promise<unknown>) => {
    let done = false;
    void p.then(() => (done = true));
    await new Promise((r) => setTimeout(r, 0));
    return done;
  };

  it('start() resolves as soon as the microphone records, not when the recording ends', async () => {
    const mic = microphone();
    const rec = new VoiceRecorder();
    const { clip } = await rec.start();
    // Still recording: the menu can show the recording state and its Stop button now.
    expect(rec.recording).toBe(true);
    expect(await settled(clip)).toBe(false);
    rec.stop();
    const blob = await clip;
    expect(blob?.size).toBe(4);
    expect(blob?.type).toBe('audio/mp4');
    expect(mic).toEqual(['mic']);
  });

  it('recordClip shows the recording state before the clip is done, then returns the clip', async () => {
    microphone();
    const rec = new VoiceRecorder();
    const steps: string[] = [];
    const clip = recordClip(rec, () => {
      steps.push(rec.recording ? 'started while recording' : 'started too late');
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(steps).toEqual(['started while recording']);
    expect(await settled(clip)).toBe(false);
    steps.push('stop');
    rec.stop();
    expect((await clip)?.size).toBe(4);
    expect(steps).toEqual(['started while recording', 'stop']);
  });

  it('stops by itself after the time limit', async () => {
    vi.useFakeTimers();
    microphone();
    const rec = new VoiceRecorder();
    const { clip } = await rec.start();
    vi.advanceTimersByTime(MAX_RECORDING_S * 1000 - 1);
    expect(rec.recording).toBe(true);
    vi.advanceTimersByTime(2);
    expect(rec.recording).toBe(false);
    vi.useRealTimers();
    expect((await clip)?.size).toBe(4);
  });
});
