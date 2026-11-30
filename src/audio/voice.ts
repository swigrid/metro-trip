/*
 * The English words, recorded beforehand by scripts/generate-voice.mjs (a
 * British woman's voice, Kokoro-82M) and played through Web Audio. Every clip
 * is part of the build and precached by the service worker, so it works
 * offline; a phrase without a clip is simply not said.
 */
import type { AudioEngine } from './audio';
import { clipName } from './phrases';
import type { SpeechOut } from './speech';

const FILES = import.meta.glob<string>('./voice/*.mp3', { eager: true, query: '?url', import: 'default' });

/** Clip URL by clip name ("lets-go"). */
export const CLIPS: ReadonlyMap<string, string> = new Map(
  Object.entries(FILES).map(([path, url]) => [path.slice('./voice/'.length, -'.mp3'.length), url]),
);

/** Clips decoded in the background after the first tap, a few at a time. */
const PRELOAD_PARALLEL = 3;

export class ClipVoice implements SpeechOut {
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private stopCurrent: (() => void) | null = null;
  /** Bumped by every new phrase and every cancel, so a late clip never plays. */
  private turn = 0;
  private preloading = false;
  /** What was played, for the e2e tests (newest last, at most 40). */
  readonly played: { text: string; at: number }[] = [];

  constructor(private readonly audio: AudioEngine) {}

  get ready(): boolean {
    return this.audio.ready;
  }

  has(text: string): boolean {
    return CLIPS.has(clipName(text));
  }

  /** Clips decoded so far. */
  get loaded(): number {
    return this.buffers.size;
  }

  /** Decode all clips in the background once sound is unlocked (call from taps). */
  preload(): void {
    if (this.preloading || !this.audio.ready) return;
    this.preloading = true;
    const names = [...CLIPS.keys()];
    const next = async (): Promise<void> => {
      const name = names.shift();
      if (!name) return;
      await this.load(name);
      return next();
    };
    for (let i = 0; i < PRELOAD_PARALLEL; i++) void next();
  }

  speak(text: string, done: () => void): void {
    const turn = ++this.turn;
    this.stop();
    void this.load(clipName(text)).then((buf) => {
      if (turn !== this.turn) return;
      const stop = buf ? this.audio.playVoice(buf, () => this.finished(turn, done)) : null;
      if (!stop) return done();
      this.stopCurrent = stop;
      this.played.push({ text, at: performance.now() });
      if (this.played.length > 40) this.played.shift();
    });
  }

  cancel(): void {
    this.turn++;
    this.stop();
  }

  private finished(turn: number, done: () => void): void {
    if (turn !== this.turn) return;
    this.stopCurrent = null;
    done();
  }

  private stop(): void {
    const stop = this.stopCurrent;
    this.stopCurrent = null;
    stop?.();
  }

  private load(name: string): Promise<AudioBuffer | null> {
    const url = CLIPS.get(name);
    if (!url) return Promise.resolve(null);
    let p = this.buffers.get(name);
    if (!p) {
      p = fetch(url)
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => (blob ? this.audio.decodeClip(blob) : null))
        .catch(() => null);
      this.buffers.set(name, p);
      // A failed load may work later (e.g. sound was not unlocked yet).
      void p.then((buf) => {
        if (!buf) this.buffers.delete(name);
      });
    }
    return p;
  }
}
