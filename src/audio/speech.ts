/*
 * English words for what the child picks, spoken by the device's own
 * text-to-speech voice (Web Speech API): offline, no recordings, no network.
 * The Narrator decides what to say and when; WebSpeech talks to the browser.
 */
import type { VoiceRate } from '../core/save';

export const SPEECH_RATE: Record<VoiceRate, number> = { normal: 0.85, slow: 0.7 };

/** Rapid taps closer together than this collapse into the last one (seconds). */
export const DEBOUNCE_S = 0.2;
/** The same phrase is not said again this soon, unless another phrase came between (seconds). */
export const REPEAT_GAP_S = 6;
/** A short pause after cutting a phrase off: Safari and Chrome can drop a phrase spoken right after `cancel()`. */
export const CANCEL_GAP_S = 0.08;
/** A phrase that could not start this long after it was due is dropped (seconds). */
const EXPIRE_S = { tap: 2.5, polite: 4 };

/** The device's speech engine, as the Narrator needs it. */
export interface SpeechOut {
  /** An English voice exists and a tap has unlocked speech (iOS). */
  readonly ready: boolean;
  /** Start speaking now; `done` runs when the phrase ends (some engines never report it). */
  speak(text: string, rate: number, volume: number, done: () => void): void;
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

/** Rough upper bound of how long a phrase takes, in case the engine never reports its end. */
export const phraseSeconds = (text: string, rate: number): number => 1.2 + (text.length * 0.08) / rate;

/**
 * Decides what is said and when. Driven by `update(dt)` from the game loop.
 * - A new word from a tap cuts the current one off; rapid taps keep only the last word.
 * - Nothing queues up: there is at most one waiting phrase.
 * - The same phrase is not repeated back to back.
 * - `hold()` keeps quiet over the station chime and the parent's announcement.
 */
export class Narrator {
  enabled = true;
  rate = SPEECH_RATE.normal;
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

  /** Words can be heard now (switched on, not muted, a voice is ready). */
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
    if (!text || !this.enabled || this.volume <= 0) return;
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
    this.talking = { id, until: this.clock + phraseSeconds(text, this.rate) };
    this.lastText = text;
    this.lastAt = this.clock;
    this.out.speak(text, this.rate, this.volume, () => this.ended(id));
  }

  private ended(id: number): void {
    if (this.talking?.id !== id) return;
    this.talking = null;
    this.quietSince = this.clock;
  }

  private cutOff(): void {
    // Cancel even when we think it is quiet: an engine may still be finishing a phrase.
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

// ---------- choosing a voice ----------

/** The parts of a SpeechSynthesisVoice used to choose one. */
export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
  localService: boolean;
  default: boolean;
}

/** Joke and sound-effect voices that macOS and iOS list next to the real ones. */
const NOVELTY =
  /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph)\b/i;
/** Older robotic voices (Eloquence) on Apple devices. */
const ROBOTIC = /eloquence|\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
/** Clear, friendly voices known from Apple and other devices. */
const NICE =
  /\b(daniel|kate|serena|arthur|martha|stephanie|oliver|samantha|ava|zoe|allison|susan|evan|nathan|joelle|noelle|moira|karen|tessa)\b/i;

/**
 * How good a voice is for the game; `-Infinity` for one it must not use.
 * Only voices on the device count (`localService`), so speaking never needs
 * the network. Premium and enhanced voices first, then British and American English.
 */
export function voiceScore(v: VoiceLike): number {
  const lang = v.lang.replace('_', '-').toLowerCase();
  if (!lang.startsWith('en')) return -Infinity;
  if (!v.localService) return -Infinity;
  const id = `${v.name} ${v.voiceURI}`;
  if (NOVELTY.test(id)) return -Infinity;
  let s = 0;
  if (/premium/i.test(id)) s += 40;
  else if (/enhanced|neural|natural/i.test(id)) s += 30;
  if (/super-compact/i.test(id)) s -= 10;
  else if (/compact/i.test(id)) s -= 5;
  if (ROBOTIC.test(id)) s -= 25;
  if (lang.startsWith('en-gb')) s += 12;
  else if (lang.startsWith('en-us')) s += 10;
  else s += 2;
  if (NICE.test(v.name)) s += 6;
  if (v.default) s += 1;
  return s;
}

export function pickVoice<T extends VoiceLike>(voices: readonly T[]): T | null {
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const v of voices) {
    const s = voiceScore(v);
    if (s > bestScore) {
      best = v;
      bestScore = s;
    }
  }
  return best;
}

// ---------- the browser's speech engine ----------

type UserActivation = { isActive: boolean };

/** Speech through `window.speechSynthesis`; quietly does nothing where it is missing. */
export class WebSpeech implements SpeechOut {
  private readonly synth: SpeechSynthesis | null;
  private voice: SpeechSynthesisVoice | null = null;
  private unlocked = false;
  /** Keep the phrase alive until it ends: some engines drop events of collected utterances. */
  private current: SpeechSynthesisUtterance | null = null;

  constructor() {
    let synth: SpeechSynthesis | null = null;
    try {
      if (typeof SpeechSynthesisUtterance === 'function' && window.speechSynthesis)
        synth = window.speechSynthesis;
    } catch {
      synth = null;
    }
    this.synth = synth;
    if (!synth) return;
    this.refresh();
    try {
      synth.addEventListener('voiceschanged', () => this.refresh());
    } catch {
      // Older engines without events: the voice is looked up again on the next tap.
    }
  }

  get ready(): boolean {
    return this.unlocked && !!this.voice;
  }

  /** The chosen voice for the parent menu, e.g. "Daniel (en-GB)"; null without one. */
  get voiceName(): string | null {
    return this.voice ? `${this.voice.name} (${this.voice.lang})` : null;
  }

  private refresh(): void {
    try {
      this.voice = pickVoice(this.synth?.getVoices() ?? []);
    } catch {
      this.voice = null;
    }
  }

  /**
   * Call from every tap. iOS speaks only after a phrase was started inside a
   * tap, so the first call that is a real user gesture says a silent phrase.
   */
  unlock(): void {
    const synth = this.synth;
    if (!synth) return;
    if (!this.voice) this.refresh();
    if (this.unlocked) return;
    const ua = (navigator as Navigator & { userActivation?: UserActivation }).userActivation;
    // On touch screens `pointerdown` is not yet a gesture; `touchend` is.
    if (ua && !ua.isActive) return;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      if (this.voice) {
        u.voice = this.voice;
        u.lang = this.voice.lang;
      }
      synth.speak(u);
      this.unlocked = true;
    } catch {
      // No speech on this device: the game stays quiet.
    }
  }

  speak(text: string, rate: number, volume: number, done: () => void): void {
    const synth = this.synth;
    const voice = this.voice;
    if (!synth || !voice) return done();
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = rate;
      u.volume = volume;
      u.onend = u.onerror = () => {
        if (this.current === u) this.current = null;
        done();
      };
      this.current = u;
      if (synth.paused) synth.resume();
      synth.speak(u);
    } catch {
      done();
    }
  }

  cancel(): void {
    try {
      this.current = null;
      if (this.synth && (this.synth.speaking || this.synth.pending)) this.synth.cancel();
    } catch {
      // Nothing to stop.
    }
  }
}
