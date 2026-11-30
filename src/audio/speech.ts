/*
 * When the game says its English words. The words themselves are recorded
 * clips (src/audio/voice, played by ClipVoice); the Narrator only decides
 * what is said and when, so it can be tested without sound.
 */

/** Rapid taps closer together than this collapse into the last one (seconds). */
export const DEBOUNCE_S = 0.2;
/** The same phrase is not said again this soon, unless another phrase came between (seconds). */
export const REPEAT_GAP_S = 6;
/** A short pause after cutting a phrase off, so the next one starts cleanly. */
export const CANCEL_GAP_S = 0.08;
/** A phrase that could not start this long after it was due is dropped (seconds). */
const EXPIRE_S = { tap: 2.5, polite: 4 };

/** Whatever plays the phrases, as the Narrator needs it. */
export interface SpeechOut {
  /** Sound is unlocked (a first tap on iOS) and can play now. */
  readonly ready: boolean;
  /** There is a recording of this phrase; without one the game stays quiet. */
  has(text: string): boolean;
  /** Start saying it now; `done` runs when it has ended. */
  speak(text: string, done: () => void): void;
  cancel(): void;
}

export interface SayOptions {
  /** Wait this long first, e.g. until the horn has sounded (seconds). */
  delay?: number;
  /**
   * Automatic events (a station, a new world) wait for the current phrase to
   * end instead of cutting it off, and never replace a word the child tapped.
   */
  polite?: boolean;
}

interface Request {
  text: string;
  due: number;
  polite: boolean;
  expires: number;
}

/** Upper bound of how long a phrase takes, in case its end is never reported. */
export const phraseSeconds = (text: string): number => 1.5 + text.length * 0.1;

/**
 * Decides what is said and when. Driven by `update(dt)` from the game loop.
 * - A new word from a tap cuts the current one off; rapid taps keep only the last word.
 * - Nothing queues up: there is at most one waiting phrase.
 * - The same phrase is not repeated back to back.
 * - `hold()` keeps quiet over the station chime and the parent's announcement.
 */
export class Narrator {
  enabled = true;
  volume = 0.8;
  private clock = 0;
  private pending: Request | null = null;
  private talking: { id: number; until: number } | null = null;
  private seq = 0;
  private gapUntil = 0;
  private holdUntil = 0;
  private quietSince = 0;
  private lastText = '';
  private lastAt = -Infinity;

  constructor(private readonly out: SpeechOut) {}

  /** Words can be heard now (switched on, not muted, sound unlocked). */
  get canSpeak(): boolean {
    return this.enabled && this.volume > 0 && this.out.ready;
  }

  get speaking(): boolean {
    return !!this.talking;
  }

  /** The phrase said most recently. */
  get last(): string {
    return this.lastText;
  }

  /** Seconds of silence so far, with nothing waiting to be said (0 otherwise). */
  get quietFor(): number {
    if (this.talking || this.pending || this.clock < this.holdUntil) return 0;
    return this.clock - Math.max(this.quietSince, this.holdUntil);
  }

  say(text: string | null, opts: SayOptions = {}): void {
    // No recording, no word: never a robot voice instead.
    if (!text || !this.enabled || this.volume <= 0 || !this.out.has(text)) return;
    const polite = !!opts.polite;
    const due = this.clock + Math.max(opts.delay ?? 0, polite ? 0 : DEBOUNCE_S);
    // Never over the station announcement.
    if (due < this.holdUntil) return;
    // A word the child tapped for wins over an automatic one.
    if (polite && this.pending && !this.pending.polite) return;
    if (text === this.lastText && this.clock - this.lastAt < REPEAT_GAP_S) {
      // Saying it again right away would only nag; also drop an older word still waiting.
      if (!polite) this.pending = null;
      return;
    }
    this.pending = { text, due, polite, expires: due + (polite ? EXPIRE_S.polite : EXPIRE_S.tap) };
  }

  /** Stay quiet for `seconds` (station chime and announcement); stops the current phrase. */
  hold(seconds: number): void {
    this.holdUntil = Math.max(this.holdUntil, this.clock + seconds);
    if (this.pending && this.pending.due < this.holdUntil) this.pending = null;
    this.cutOff();
  }

  /** Silence everything now (menu opened, page hidden, the metro fell asleep). */
  stop(): void {
    this.pending = null;
    this.cutOff();
  }

  update(dt: number): void {
    this.clock += dt;
    if (this.talking && this.clock >= this.talking.until) this.ended(this.talking.id);
    const p = this.pending;
    if (!p) return;
    if (this.clock >= p.expires) {
      this.pending = null;
      return;
    }
    if (this.clock < p.due || this.clock < this.holdUntil || !this.out.ready) return;
    if (this.talking) {
      if (p.polite) return;
      this.cutOff();
    }
    if (this.clock < this.gapUntil) return;
    this.pending = null;
    this.start(p.text);
  }

  private start(text: string): void {
    const id = ++this.seq;
    this.talking = { id, until: this.clock + phraseSeconds(text) };
    this.lastText = text;
    this.lastAt = this.clock;
    this.out.speak(text, () => this.ended(id));
  }

  private ended(id: number): void {
    if (this.talking?.id !== id) return;
    this.talking = null;
    this.quietSince = this.clock;
  }

  private cutOff(): void {
    // Cancel even when we think it is quiet: a clip may still be loading.
    this.out.cancel();
    if (!this.talking) return;
    this.talking = null;
    this.quietSince = this.clock;
    this.gapUntil = this.clock + CANCEL_GAP_S;
  }
}

/**
 * Lets a word through only now and then: each word gets a chance at most once
 * per `cooldown` seconds, and only some of those chances are taken.
 */
export class Occasional<K extends string = string> {
  private readonly lastTry = new Map<K, number>();

  constructor(
    private readonly cooldown: number,
    private readonly chance: number,
    private readonly random: () => number = Math.random,
  ) {}

  /** `now` in seconds. A chance that is not taken still waits out the cooldown. */
  allow(key: K, now: number): boolean {
    const t = this.lastTry.get(key);
    if (t !== undefined && now - t < this.cooldown) return false;
    this.lastTry.set(key, now);
    return this.random() < this.chance;
  }
}
