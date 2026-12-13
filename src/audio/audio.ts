/* All sounds are synthesised with Web Audio: no audio files, no network. */
import type { WorldId } from '../core/types';
import { carolLength, carolNotes, CAROLS, type CarolId } from './carols';
import type { TapKind } from '../render/tappables';
import type { HornSound } from '../render/trainSets';

type Ctx = AudioContext;

interface Loop {
  src: AudioBufferSourceNode;
  gain: GainNode;
  filter: BiquadFilterNode;
}

const AMBIENT: Record<WorldId, { freq: number; q: number; vol: number; type: BiquadFilterType }> = {
  meadow: { freq: 900, q: 0.4, vol: 0.02, type: 'lowpass' },
  mountains: { freq: 500, q: 0.8, vol: 0.05, type: 'bandpass' },
  sea: { freq: 420, q: 0.5, vol: 0.06, type: 'lowpass' },
  city: { freq: 220, q: 0.6, vol: 0.035, type: 'lowpass' },
  desert: { freq: 700, q: 1.2, vol: 0.045, type: 'bandpass' },
  jungle: { freq: 1800, q: 0.5, vol: 0.02, type: 'highpass' },
  harbor: { freq: 380, q: 0.5, vol: 0.055, type: 'lowpass' },
  rainbow: { freq: 2600, q: 0.3, vol: 0.05, type: 'highpass' },
  // A soft winter wind under the snow.
  christmas: { freq: 560, q: 0.7, vol: 0.035, type: 'bandpass' },
};

/** One voice of a horn or whistle. */
export interface HornVoice {
  /** Start and length in seconds. */
  at: number;
  len: number;
  freq: number;
  /**
   * reed: the buzzing tongue of an electric air horn; pipe: the pure tone of a
   * steam whistle; breath: rushing steam, noise tuned to the same note.
   */
  voice: 'reed' | 'pipe' | 'breath';
  gain: number;
}

export interface HornPlan {
  voices: HornVoice[];
  /** Seconds until it has died away. */
  duration: number;
}

/** Whose horn: our train's, or a train's coming the other way. */
export type HornSource = 'own' | 'other';
/** A train coming the other way sounds a little further off than ours. */
const OTHER_HORN_GAIN = 0.75;

/** Level of the recorded English words (clips are already evened out). */
const VOICE_GAIN = 1;
const HORN_RELEASE = 0.12;
const WHISTLE_RELEASE = 0.2;

/** Turn a train's horn description into voices (pure, so it can be tested without audio). */
export function hornPlan(h: HornSound): HornPlan {
  const voices: HornVoice[] = [];
  let end = 0;
  for (const b of h.blasts) {
    // Chords share the loudness so a three-chime whistle is not three times as loud.
    const per = 1 / Math.sqrt(b.notes.length);
    for (const freq of b.notes) {
      if (h.kind === 'horn') voices.push({ at: b.at, len: b.len, freq, voice: 'reed', gain: 0.15 * per });
      else {
        voices.push({ at: b.at, len: b.len, freq, voice: 'pipe', gain: 0.17 * per * (1 - h.tone * 0.4) });
        voices.push({ at: b.at, len: b.len, freq, voice: 'breath', gain: 1.6 * per * h.tone });
      }
    }
    end = Math.max(end, b.at + b.len);
  }
  return { voices, duration: end + (h.kind === 'horn' ? HORN_RELEASE : WHISTLE_RELEASE) };
}

export class AudioEngine {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private roll: Loop | null = null;
  private hiss: Loop | null = null;
  private ambient: Loop | null = null;
  private rain: Loop | null = null;
  /**
   * The big moments of the worlds: the hollow rumble of the deck of a tall
   * viaduct (our train's), the squeal of its wheels in a tight bend (ours
   * too) and the roar of a waterfall near the camera.
   */
  private deck: Loop | null = null;
  private water: Loop | null = null;
  private whine: { osc: OscillatorNode; gain: GainNode } | null = null;
  /** How hollow the deck is now (0..1): rail joints there sound a deep "dum" too. */
  private deckNow = 0;
  /** The waterfall roars louder for a while (its shot in a film). */
  private roarBoost = 0;
  private volume = 0.8;
  private nextBird = 2;
  private clackAcc = 0;
  /** The horn or whistle sounding now, ours and a passing train's (a new one cuts its own short). */
  private readonly hornBus: Record<HornSource, GainNode | null> = { own: null, other: null };
  /** Horns and whistles actually played (sound on), ours and those of trains coming the other way. */
  readonly hornsPlayed: Record<HornSource, number> = { own: 0, other: 0 };
  /** Strokes of level crossing bells actually played (sound on). */
  bellsPlayed = 0;
  /** End of the longest tone or noise started since it was reset (seconds from now). */
  private span = 0;
  /**
   * Our train's own sounds (chuffs, rail joints, its horn or whistle, bell and
   * steam) go through this: panned and louder or softer by where the train is
   * from the camera, so the sound goes with the camera along the train.
   */
  private trainIn: GainNode | null = null;
  private trainPan: StereoPannerNode | null = null;
  /** Where sounds go while one of the train's own is being made (see `onTrain`). */
  private bus: AudioNode | null = null;

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  /** Must be called from a user gesture (iOS). Safe to call repeatedly. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const nav = navigator as Navigator & { audioSession?: { type: string } };
        if (nav.audioSession) nav.audioSession.type = 'playback';
        const AC =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(comp).connect(this.ctx.destination);
        this.trainIn = this.ctx.createGain();
        if (typeof this.ctx.createStereoPanner === 'function') {
          this.trainPan = this.ctx.createStereoPanner();
          this.trainIn.connect(this.trainPan).connect(this.master);
        } else this.trainIn.connect(this.master);
        this.noise = this.makeNoise(2.5);
        this.roll = this.loop('lowpass', 160, 0.9);
        this.hiss = this.loop('bandpass', 4200, 2.5);
        this.ambient = this.loop('lowpass', 800, 0.5);
        this.rain = this.loop('highpass', 2400, 0.3);
        this.water = this.loop('bandpass', 700, 0.4);
        this.deck = this.loop('lowpass', 110, 3);
        // The deck's rumble and the wheels' squeal are our train's: they go with it (see trainIn).
        this.deck.gain.disconnect();
        this.deck.gain.connect(this.trainIn!);
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = 2900;
        const wg = this.ctx.createGain();
        wg.gain.value = 0;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 3100;
        bp.Q.value = 4;
        osc.connect(bp).connect(wg).connect(this.trainIn!);
        osc.start();
        this.whine = { osc, gain: wg };
      }
      if (this.ctx.state !== 'running') void this.ctx.resume();
      // A silent blip fully unlocks output on older iOS.
      const b = this.ctx.createBuffer(1, 1, 22050);
      const s = this.ctx.createBufferSource();
      s.buffer = b;
      s.connect(this.ctx.destination);
      s.start();
    } catch {
      this.ctx = null;
    }
  }

  /** Pause output while the page is hidden. */
  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  private makeNoise(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      last = last * 0.6 + w * 0.4;
      d[i] = last;
    }
    return buf;
  }

  private loop(type: BiquadFilterType, freq: number, q: number): Loop {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master!);
    src.start(0, Math.random() * 2);
    return { src, gain, filter };
  }

  private out(): AudioNode | null {
    return this.ready ? (this.bus ?? this.master) : null;
  }

  /** Make the sounds of `fn` as our train's own (see `trainIn`). */
  private onTrain<T>(fn: () => T): T {
    this.bus = this.trainIn;
    try {
      return fn();
    } finally {
      this.bus = null;
    }
  }

  /**
   * Where our train is heard from: `pan` -1 (left) to 1 (right) and `gain`
   * (1 as usual, more when the camera is right beside it).
   */
  setTrainSpace(pan: number, gain: number): void {
    if (!this.ctx || !this.trainIn) return;
    const now = this.ctx.currentTime;
    this.trainIn.gain.setTargetAtTime(Math.max(0, Math.min(2, gain)), now, 0.08);
    this.trainPan?.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, 0.08);
  }

  /** Simple enveloped oscillator. */
  tone(
    freq: number,
    start: number,
    dur: number,
    type: OscillatorType = 'sine',
    vol = 0.12,
    slide?: number,
  ): void {
    this.span = Math.max(this.span, start + dur);
    const dest = this.out();
    if (!dest) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + start;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** Filtered noise burst. */
  burst(
    dur: number,
    vol: number,
    freq: number,
    type: BiquadFilterType = 'highpass',
    start = 0,
    q = 0.7,
  ): void {
    this.span = Math.max(this.span, start + dur);
    const dest = this.out();
    if (!dest || !this.noise) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + start;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 1.5, dur + 0.05);
  }

  /** Bell-like tone with a few inharmonic partials. */
  bell(freq: number, start: number, dur: number, vol = 0.1): void {
    this.tone(freq, start, dur, 'sine', vol);
    this.tone(freq * 2.01, start, dur * 0.6, 'sine', vol * 0.35);
    this.tone(freq * 3.02, start, dur * 0.35, 'sine', vol * 0.15);
  }

  // ---------- game sounds ----------

  spark(big: boolean): void {
    this.burst(big ? 0.32 : 0.18, big ? 0.32 : 0.18, 2600);
    this.burst(0.08, big ? 0.22 : 0.12, 5200, 'highpass', 0.02);
    for (let i = 0; i < (big ? 5 : 3); i++)
      this.burst(0.03, 0.14, 3000 + i * 700, 'bandpass', 0.03 + i * 0.045, 2);
  }

  /**
   * A train's horn or whistle: ours, or that of a train coming the other way
   * (a little softer, and on its own channel so the two can answer each other).
   * A new one cuts the previous one from the same source short instead of
   * piling up. Returns how long it sounds (seconds).
   */
  playHorn(h: HornSound, source: HornSource = 'own'): number {
    const plan = hornPlan(h);
    const dest = source === 'own' && this.ready ? (this.trainIn ?? this.out()) : this.out();
    if (!dest || !this.ctx || !this.noise) return plan.duration;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const old = this.hornBus[source];
    if (old) {
      old.gain.cancelScheduledValues(now);
      old.gain.setValueAtTime(old.gain.value, now);
      old.gain.linearRampToValueAtTime(0, now + 0.05);
      setTimeout(() => old.disconnect(), 150);
    }
    const bus = ctx.createGain();
    bus.gain.value = source === 'own' ? 1 : OTHER_HORN_GAIN;
    bus.connect(dest);
    this.hornBus[source] = bus;
    if (this.ready) this.hornsPlayed[source]++;
    let input: AudioNode = bus;
    if (h.kind === 'horn') {
      // Brassy honk: soften the top and lift the middle like a horn's bell.
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = h.tone;
      lp.Q.value = 0.9;
      const peak = ctx.createBiquadFilter();
      peak.type = 'peaking';
      peak.frequency.value = 1100;
      peak.Q.value = 1.2;
      peak.gain.value = 7;
      lp.connect(peak).connect(bus);
      input = lp;
    }
    const t0 = now + 0.01;
    for (const v of plan.voices) this.hornVoice(v, t0, input);
    return plan.duration;
  }

  private hornVoice(v: HornVoice, t0: number, dest: AudioNode): void {
    const ctx = this.ctx!;
    const t = t0 + v.at;
    const reed = v.voice === 'reed';
    const attack = reed ? 0.035 : 0.07;
    const release = reed ? HORN_RELEASE : WHISTLE_RELEASE;
    const end = t + Math.max(v.len, attack + 0.02);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(v.gain, t + attack);
    env.gain.setValueAtTime(v.gain, end);
    env.gain.exponentialRampToValueAtTime(0.0001, end + release);
    env.connect(dest);
    const stopAt = end + release + 0.05;
    // Air horns bend up into their note; steam whistles "scoop" up further and sag at the end.
    const bend = (p: AudioParam, f: number) => {
      p.setValueAtTime(f * (reed ? 0.95 : 0.86), t);
      p.exponentialRampToValueAtTime(f, t + (reed ? 0.07 : 0.14));
      p.setValueAtTime(f, end);
      p.exponentialRampToValueAtTime(f * (reed ? 0.97 : 0.94), end + release);
    };
    if (v.voice === 'breath') {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 16;
      bend(bp.frequency, v.freq);
      const hiss = ctx.createBiquadFilter();
      hiss.type = 'highpass';
      hiss.frequency.value = 2800;
      const hissGain = ctx.createGain();
      hissGain.gain.value = 0.035;
      src.connect(bp).connect(env);
      src.connect(hiss).connect(hissGain).connect(env);
      src.start(t, Math.random() * 1.5);
      src.stop(stopAt);
      return;
    }
    const oscs: [OscillatorType, number, number, number][] = reed
      ? [
          ['sawtooth', 1, -7, 1],
          ['sawtooth', 1, 7, 1],
          ['square', 1, 0, 0.35],
        ]
      : [
          ['sine', 1, 0, 1],
          ['triangle', 2, 0, 0.12],
        ];
    let vibrato: OscillatorNode | null = null;
    if (!reed) {
      vibrato = ctx.createOscillator();
      vibrato.frequency.value = 5.5;
      vibrato.start(t);
      vibrato.stop(stopAt);
    }
    for (const [type, mul, detune, level] of oscs) {
      const o = ctx.createOscillator();
      o.type = type;
      o.detune.value = detune;
      bend(o.frequency, v.freq * mul);
      if (vibrato) {
        const depth = ctx.createGain();
        depth.gain.value = v.freq * mul * 0.004;
        vibrato.connect(depth).connect(o.frequency);
      }
      const g = ctx.createGain();
      g.gain.value = level;
      o.connect(g).connect(env);
      o.start(t);
      o.stop(stopAt);
    }
  }

  /** One exhaust beat of a steam engine: "ch". */
  chuff(speed: number): void {
    const v = Math.min(1, 0.35 + speed / 14);
    this.onTrain(() => {
      this.burst(0.16, 0.16 * v, 900, 'bandpass', 0, 0.9);
      this.burst(0.1, 0.12 * v, 180, 'lowpass', 0, 0.7);
    });
  }

  /** Steam let out of the cylinders when a steam train sets off. */
  steamHiss(): void {
    this.onTrain(() => {
      this.burst(1.3, 0.1, 3200, 'highpass', 0, 0.5);
      this.burst(0.9, 0.06, 1400, 'bandpass', 0.05, 0.6);
    });
  }

  clack(): void {
    this.tone(180, 0, 0.07, 'square', 0.12, 90);
    this.tone(130, 0.08, 0.08, 'square', 0.1, 70);
    this.burst(0.05, 0.12, 1800, 'bandpass', 0, 1.5);
  }

  /** Fanfare when a world is discovered for the first time. */
  discover(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, i * 0.12, 0.4, 'triangle', 0.12));
  }

  /** A bubble pops up over a traveller (and a sticker leaves a traveller's hand): a soft "blip". */
  bubble(): void {
    this.tone(880, 0, 0.09, 'sine', 0.08);
    this.tone(1320, 0.07, 0.12, 'sine', 0.07);
  }

  /** A sticker lands in the album: a bright little "pop" with a sparkle. */
  sticker(): void {
    this.burst(0.04, 0.08, 1800, 'bandpass', 0, 2);
    [1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.03 + i * 0.06, 0.18, 'triangle', 0.06));
  }

  /** A traveller is happy about the junction the child picked: two quick rising notes. */
  cheer(): void {
    this.tone(659, 0, 0.12, 'triangle', 0.08);
    this.tone(988, 0.1, 0.22, 'triangle', 0.08);
  }

  /** A full album page unlocked a train: a short fanfare. */
  fanfare(): void {
    const notes: [number, number, number][] = [
      [523, 0, 0.18],
      [659, 0.18, 0.18],
      [784, 0.36, 0.18],
      [1047, 0.54, 0.5],
      [784, 0.98, 0.14],
      [1047, 1.12, 0.7],
    ];
    for (const [f, at, len] of notes) {
      this.tone(f, at, len, 'triangle', 0.11);
      this.tone(f / 2, at, len, 'sine', 0.06);
    }
  }

  /** Station chime (our own three-note motif). */
  gong(): number {
    this.bell(659, 0, 1.4, 0.12);
    this.bell(523, 0.42, 1.4, 0.12);
    this.bell(784, 0.84, 1.9, 0.13);
    return 2.6;
  }

  /**
   * One stroke of a level crossing's bell: a bright "ding" with a metallic
   * ring, `near` (0..1) as loud as when the crossing is close by. The master
   * volume (the parent's setting) applies as to every sound.
   */
  crossingBell(near: number, start = 0): void {
    if (near <= 0.02) return;
    const v = Math.min(1, near);
    this.tone(1320, start, 0.42, 'sine', 0.07 * v);
    this.tone(1320 * 2.43, start, 0.16, 'sine', 0.025 * v);
    this.tone(1320 * 3.87, start, 0.08, 'triangle', 0.012 * v);
    this.burst(0.03, 0.05 * v, 5200, 'bandpass', start, 3);
    if (this.ready) this.bellsPlayed++;
  }

  /**
   * A tapped level crossing: a few strokes of its bell, or on a crossing that
   * has none (a field track) a knock on its wooden post. Returns how long it sounds.
   */
  crossingTap(bell: boolean): number {
    this.span = 0;
    if (bell) for (let i = 0; i < 4; i++) this.crossingBell(1, i * 0.32);
    else
      for (let i = 0; i < 2; i++) {
        this.tone(420, i * 0.16, 0.09, 'triangle', 0.1, 260);
        this.burst(0.05, 0.12, 900, 'bandpass', i * 0.16, 2);
      }
    return this.span;
  }

  doors(opening: boolean): void {
    this.burst(0.5, 0.08, opening ? 900 : 700, 'bandpass', 0, 1);
    if (!opening) [880, 880, 880].forEach((f, i) => this.tone(f, i * 0.22, 0.12, 'square', 0.04));
  }

  /** The sound of a tapped thing; returns how long it sounds (seconds). */
  tap(kind: TapKind): number {
    this.span = 0;
    const t = this.tone.bind(this);
    switch (kind) {
      case 'train':
        // The game plays the train's own horn or whistle.
        break;
      case 'cow':
        t(190, 0, 1.0, 'sawtooth', 0.08, 120);
        t(95, 0.05, 0.9, 'triangle', 0.06, 70);
        break;
      case 'duck':
        t(720, 0, 0.12, 'square', 0.05, 430);
        t(720, 0.17, 0.12, 'square', 0.05, 430);
        break;
      case 'sheep':
        for (let i = 0; i < 5; i++) t(420 + (i % 2) * 30, i * 0.08, 0.1, 'sawtooth', 0.05);
        break;
      case 'snowman':
        [1047, 1319, 1568, 2093].forEach((f, i) => this.bell(f, i * 0.09, 0.5, 0.06));
        break;
      case 'chalet':
        this.burst(0.6, 0.06, 500, 'lowpass');
        [392, 494, 587].forEach((f, i) => t(f, i * 0.12, 0.3, 'triangle', 0.07));
        break;
      case 'boat':
      case 'tug':
        t(130, 0, 1.1, 'sawtooth', 0.08);
        t(196, 0, 1.1, 'triangle', 0.05);
        break;
      case 'ship':
        t(82, 0, 1.8, 'sawtooth', 0.1);
        t(123, 0, 1.8, 'triangle', 0.06);
        break;
      case 'lighthouse':
        t(523, 0, 1.0, 'sine', 0.1, 1046);
        break;
      case 'viaduct':
        // A deep stone boom and its echo down the valley.
        t(98, 0, 0.9, 'sine', 0.14, 70);
        t(98, 0.35, 0.8, 'sine', 0.06, 70);
        break;
      case 'falls':
        this.burst(1.1, 0.16, 900, 'bandpass', 0, 0.5);
        this.burst(0.5, 0.1, 2600, 'highpass', 0.1);
        break;
      case 'mountain':
        // A call that echoes back from the peak.
        [523, 659, 784].forEach((f, i) => t(f, i * 0.16, 0.22, 'triangle', 0.07));
        [523, 659, 784].forEach((f, i) => t(f, 0.7 + i * 0.16, 0.22, 'triangle', 0.025));
        break;
      case 'house':
        [784, 988, 1175].forEach((f, i) => t(f, i * 0.1, 0.2, 'triangle', 0.07));
        break;
      case 'car':
        t(440, 0, 0.18, 'square', 0.06);
        t(440, 0.24, 0.25, 'square', 0.06);
        break;
      case 'seagull':
        t(1400, 0, 0.25, 'triangle', 0.06, 900);
        t(1500, 0.3, 0.3, 'triangle', 0.06, 950);
        break;
      case 'crab':
        for (let i = 0; i < 4; i++) this.burst(0.03, 0.15, 3500, 'bandpass', i * 0.1, 4);
        break;
      case 'camel':
        t(150, 0, 0.6, 'sawtooth', 0.07, 110);
        break;
      case 'cactus':
        t(300, 0, 0.35, 'sine', 0.1, 600);
        t(600, 0.1, 0.3, 'sine', 0.06, 300);
        break;
      case 'pyramid':
        [262, 330, 392, 523].forEach((f, i) => this.bell(f, i * 0.15, 0.8, 0.06));
        break;
      case 'parrot':
        t(1800, 0, 0.12, 'square', 0.04, 1200);
        t(1600, 0.15, 0.18, 'square', 0.04, 2100);
        break;
      case 'monkey':
        for (let i = 0; i < 4; i++) t(600 + i * 120, i * 0.12, 0.12, 'triangle', 0.07, 900 + i * 120);
        break;
      case 'frog':
        t(160, 0, 0.18, 'square', 0.07, 120);
        t(170, 0.25, 0.2, 'square', 0.07, 120);
        break;
      case 'umbrella':
        this.burst(0.25, 0.1, 1200, 'bandpass');
        t(660, 0, 0.2, 'triangle', 0.06, 880);
        break;
      case 'crane':
        t(220, 0, 0.8, 'sawtooth', 0.04, 260);
        this.burst(0.4, 0.06, 400, 'lowpass', 0.3);
        break;
      case 'fireworks':
        t(300, 0, 0.6, 'sine', 0.05, 1600);
        this.burst(0.7, 0.3, 300, 'lowpass', 0.65);
        this.burst(0.5, 0.15, 3000, 'highpass', 0.75);
        break;
      case 'balloon':
        this.burst(0.7, 0.12, 600, 'bandpass', 0, 0.8);
        break;
      case 'windmill':
        this.burst(1.0, 0.08, 500, 'bandpass', 0, 0.6);
        break;
      case 'deer':
        t(900, 0, 0.15, 'triangle', 0.06, 600);
        break;
      case 'person':
        t(660, 0, 0.12, 'sine', 0.08);
        t(880, 0.13, 0.15, 'sine', 0.08);
        break;
      case 'tree':
        this.burst(0.4, 0.08, 2500, 'highpass');
        t(2400, 0.2, 0.1, 'sine', 0.05, 2900);
        break;
      case 'cloud':
        this.burst(0.8, 0.08, 1500, 'highpass');
        break;
      case 'crossing':
        return this.crossingTap(true);
      case 'tractor':
        // A diesel's putter.
        for (let i = 0; i < 6; i++) this.burst(0.06, 0.07, 160, 'lowpass', i * 0.11, 2);
        break;
      case 'jeep':
        t(523, 0, 0.14, 'square', 0.04);
        t(523, 0.2, 0.2, 'square', 0.04);
        break;
      case 'elephant':
        t(340, 0, 0.7, 'sawtooth', 0.07, 520);
        t(170, 0.05, 0.6, 'triangle', 0.05, 260);
        break;
      case 'eagle':
        t(1900, 0, 0.35, 'sine', 0.05, 1200);
        t(1800, 0.4, 0.3, 'sine', 0.04, 1100);
        break;
      case 'helicopter':
      case 'seaplane':
        for (let i = 0; i < 10; i++)
          this.burst(0.05, 0.06, kind === 'helicopter' ? 220 : 400, 'lowpass', i * 0.07, 2);
        break;
      case 'dolphin':
        for (let i = 0; i < 4; i++) t(1400 + i * 300, i * 0.08, 0.07, 'sine', 0.05, 2200 + i * 300);
        break;
      case 'butterfly':
        [1568, 2093, 2637].forEach((f, i) => this.bell(f, i * 0.08, 0.4, 0.04));
        break;
      case 'rabbit':
        [880, 1175].forEach((f, i) => t(f, i * 0.09, 0.09, 'sine', 0.06, f * 1.5));
        break;
      case 'whale':
        t(160, 0, 1.4, 'sine', 0.09, 90);
        t(240, 0.3, 1.1, 'sine', 0.05, 320);
        break;
      case 'kite':
      case 'sledge':
        this.burst(0.7, 0.05, 1400, 'bandpass', 0, 1);
        [784, 988, 1175].forEach((f, i) => this.bell(f, i * 0.08, 0.3, 0.04));
        break;
      case 'snowBlower':
        for (let i = 0; i < 8; i++) this.burst(0.06, 0.07, 300, 'lowpass', i * 0.08, 2);
        break;
      case 'surfer':
      case 'waterfall':
        this.burst(1.2, 0.08, 900, 'lowpass', 0, 1);
        break;
      case 'bigWheel':
        [523, 659, 784, 1047, 784, 659].forEach((f, i) => this.bell(f, i * 0.14, 0.4, 0.05));
        break;
      case 'airship':
        t(110, 0, 1.2, 'sawtooth', 0.04, 120);
        break;
      case 'signal':
        // The relay of a signal: a dry "clack" and a soft electric hum.
        this.burst(0.05, 0.12, 900, 'bandpass', 0, 3);
        t(220, 0.04, 0.35, 'square', 0.025);
        t(440, 0.04, 0.35, 'sine', 0.03);
        break;
      default:
        t(660, 0, 0.2, 'triangle', 0.08);
    }
    return this.span;
  }

  /** Decode a recorded announcement (null when sound is off or decoding fails). */
  async decodeClip(blob: Blob): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    const ctx = this.ctx;
    try {
      const data = await blob.arrayBuffer();
      return await new Promise<AudioBuffer>((res, rej) => ctx.decodeAudioData(data, res, rej));
    } catch {
      return null;
    }
  }

  /** Play a decoded clip after `delay` seconds; returns its duration. */
  playBuffer(buf: AudioBuffer, delay = 0): number {
    const dest = this.out();
    if (!dest) return 0;
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 1.6;
    s.connect(g).connect(dest);
    s.start(ctx.currentTime + delay);
    return buf.duration;
  }

  /**
   * Play one recorded English word now, at the game volume. `ended` runs when
   * it has finished; the returned function stops it early with a short fade.
   */
  playVoice(buf: AudioBuffer, ended: () => void): (() => void) | null {
    const dest = this.out();
    if (!dest) return null;
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = VOICE_GAIN;
    s.connect(g).connect(dest);
    s.onended = () => {
      g.disconnect();
      ended();
    };
    s.start();
    return () => {
      s.onended = () => g.disconnect();
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + 0.04);
      s.stop(t + 0.05);
    };
  }

  // ---------- the Christmas world ----------

  /** Music played now (a carol), until then (AudioContext time), and the bus its notes go through. */
  private musicUntil = 0;
  private musicBus: GainNode | null = null;
  /** Carols actually played (sound on), for the tests. */
  carolsPlayed = 0;

  /** One shake of sleigh bells: a few tiny bright jingles at once. */
  private jingle(start: number, vol: number): void {
    for (let k = 0; k < 3; k++) {
      const f = [2637, 3136, 3520, 3951, 4699][Math.floor(Math.random() * 5)]!;
      this.tone(f, start + k * 0.012, 0.16, 'sine', vol * 0.5);
      this.tone(f * 1.51, start + k * 0.012, 0.08, 'sine', vol * 0.2);
    }
    this.burst(0.05, vol * 0.6, 6500, 'highpass', start, 0.8);
  }

  /** Sleigh bells jingling for `seconds`, `near` (0..1) as loud as when close by. Returns how long. */
  sleighBells(seconds: number, near = 1): number {
    const v = Math.max(0, Math.min(1, near)) * 0.09;
    if (v < 0.004) return 0;
    for (let t = 0; t < seconds; t += 0.11 + Math.random() * 0.05)
      this.jingle(t, v * (0.7 + Math.random() * 0.3));
    return seconds;
  }

  /** Is a carol playing now? */
  get musicPlaying(): boolean {
    return !!this.ctx && this.ctx.currentTime < this.musicUntil;
  }

  /**
   * A carol on the music box (our own synthesis of an old public-domain
   * tune, see carols.ts), soft so the English words stay clear; Jingle Bells
   * with sleigh bells on the beat. Nothing if one is still playing, unless
   * `cut`. Returns how long it plays (0 when it did not start).
   */
  carol(id: CarolId, vol = 0.05, cut = false): number {
    if (!this.ready || !this.ctx || !this.master) return 0;
    if (this.musicPlaying && !cut) return 0;
    // A carol cut short fades out (its notes are already scheduled on its own bus).
    const now = this.ctx.currentTime;
    const old = this.musicBus;
    if (old) {
      old.gain.cancelScheduledValues(now);
      old.gain.setValueAtTime(old.gain.value, now);
      old.gain.linearRampToValueAtTime(0, now + 0.3);
      setTimeout(() => old.disconnect(), 400);
    }
    const bus = this.ctx.createGain();
    bus.connect(this.master);
    this.musicBus = bus;
    this.bus = bus;
    try {
      this.scheduleCarol(id, vol);
    } finally {
      this.bus = null;
    }
    const len = carolLength(id) + 0.6;
    this.musicUntil = now + len;
    this.carolsPlayed++;
    return len;
  }

  private scheduleCarol(id: CarolId, vol: number): void {
    const notes = carolNotes(id);
    for (const n of notes) {
      // A plucked comb: a bright tine with a quick fall, an octave partial and a soft low hum.
      this.tone(n.freq, n.at, Math.max(0.35, n.len * 1.6), 'sine', vol);
      this.tone(n.freq * 2, n.at, 0.18, 'sine', vol * 0.25);
      this.tone(n.freq / 2, n.at, Math.max(0.3, n.len), 'triangle', vol * 0.35);
    }
    if (id === 'jingleBells') {
      const beat = CAROLS.jingleBells.beat;
      for (let t = 0; t < carolLength(id); t += beat) this.jingle(t, vol * 0.8);
    }
  }

  /** A present unwraps: paper rustles, the lid pops off. */
  unwrap(): number {
    this.span = 0;
    this.burst(0.35, 0.09, 2400, 'bandpass', 0, 0.9);
    this.burst(0.2, 0.07, 1500, 'bandpass', 0.12, 1.2);
    this.tone(520, 0.32, 0.12, 'sine', 0.1, 1040);
    this.burst(0.04, 0.12, 900, 'bandpass', 0.32, 2);
    return this.span;
  }

  /** What jumped out of a present: each toy its own little sound. Returns how long. */
  toy(kind: string): number {
    this.span = 0;
    const t = this.tone.bind(this);
    switch (kind) {
      case 'teddy':
        // A squeak, squeak.
        t(880, 0, 0.14, 'sine', 0.08, 1320);
        t(880, 0.2, 0.18, 'sine', 0.08, 1400);
        break;
      case 'ball':
        // Boing-boing-boing, lower and lower.
        [0, 0.28, 0.48].forEach((at, i) => t(420 - i * 60, at, 0.18, 'sine', 0.1 - i * 0.02, 180));
        break;
      case 'toyTrain':
        // A tiny toot-toot.
        t(988, 0, 0.16, 'square', 0.04);
        t(988, 0.22, 0.3, 'square', 0.04);
        t(1245, 0.22, 0.3, 'square', 0.03);
        break;
      case 'jackInBox':
        // The spring: a wobbling boing up.
        t(180, 0, 0.5, 'triangle', 0.12, 900);
        [784, 988, 1175].forEach((f, i) => this.bell(f, 0.3 + i * 0.1, 0.4, 0.05));
        break;
      default:
        [1047, 1319, 1568].forEach((f, i) => this.bell(f, i * 0.08, 0.4, 0.05));
    }
    return this.span;
  }

  /** A snowman sneezes: "a... a... CHOO!" (its carrot nose flies off). */
  sneeze(): number {
    this.span = 0;
    this.tone(300, 0, 0.3, 'triangle', 0.06, 420);
    this.tone(360, 0.38, 0.3, 'triangle', 0.07, 560);
    this.burst(0.3, 0.22, 1800, 'bandpass', 0.78, 0.6);
    this.burst(0.25, 0.12, 3600, 'highpass', 0.8, 0.5);
    return this.span;
  }

  /**
   * The train turns into the Christmas express (or back): a magic glissando
   * up, sleigh bells and a shimmer. Returns how long it sounds.
   */
  magic(): number {
    this.span = 0;
    for (let i = 0; i < 12; i++) this.bell(523 * 2 ** (i / 7), i * 0.07, 0.6, 0.045);
    this.sleighBells(1.6, 0.9);
    this.burst(1.2, 0.05, 5200, 'highpass', 0.2, 0.4);
    [1568, 2093, 2637].forEach((f, i) => this.bell(f, 1.0 + i * 0.12, 0.9, 0.05));
    return this.span;
  }

  /** The express's bell on its boiler: a few strokes of "dong". */
  locoBell(strokes = 3): void {
    this.onTrain(() => {
      for (let i = 0; i < strokes; i++) this.bell(698, i * 0.42, 1.1, 0.07);
    });
  }

  /** Elves burst out of the snow: a soft whoosh and a giggle-like trill. */
  whoosh(): void {
    this.burst(0.45, 0.12, 900, 'bandpass', 0, 0.6);
    [1319, 1568, 1319, 1760].forEach((f, i) => this.tone(f, 0.25 + i * 0.07, 0.08, 'triangle', 0.05));
  }

  /** The elves' sledge tips over into the snow: a slide down and a soft flump. */
  tumble(): void {
    this.tone(900, 0, 0.5, 'sine', 0.06, 220);
    this.burst(0.35, 0.14, 500, 'lowpass', 0.45, 0.7);
  }

  /** The big Christmas tree at a station lights up: a rising sparkle. */
  treeLights(): void {
    [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => this.bell(f, i * 0.07, 0.7, 0.045));
  }

  /**
   * The continuous sounds of a world's big moment: `rumble` (0..1) the hollow
   * deck of a tall viaduct under our train, `squeal` its wheels in a tight
   * bend, `roar` a waterfall near the camera.
   */
  scenic(rumble: number, squeal: number, roar: number): void {
    if (!this.ready || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.deckNow = rumble;
    this.deck!.gain.gain.setTargetAtTime(rumble * 0.34, now, 0.2);
    // The squeal wavers a little, like real wheels on a curve.
    const w = this.whine!;
    w.gain.gain.setTargetAtTime(squeal * 0.05, now, 0.25);
    w.osc.frequency.setTargetAtTime(2800 + Math.sin(now * 2.3) * 160 + Math.sin(now * 7.1) * 60, now, 0.05);
    this.roarBoost = Math.max(0, this.roarBoost - 1 / 60);
    const loud = Math.min(1, roar * (1 + Math.min(1, this.roarBoost) * 0.8));
    this.water!.gain.gain.setTargetAtTime(loud * 0.16, now, 0.4);
    this.water!.filter.frequency.setTargetAtTime(500 + loud * 500, now, 0.4);
  }

  /** The waterfall roars louder for `seconds` (its shot in a film). */
  waterRoar(seconds: number): void {
    this.roarBoost = seconds;
  }

  /** Snow slides off a mountainside over a gallery's roof: a soft rumble and a long hiss. */
  avalanche(): void {
    this.burst(2.6, 0.22, 260, 'lowpass', 0, 0.8);
    this.burst(2.2, 0.08, 1400, 'bandpass', 0.3, 0.6);
    this.burst(1.4, 0.05, 3600, 'highpass', 0.9);
  }

  /** A sandstorm rolls past: wind rising and falling, sand hissing. */
  sandstorm(): void {
    this.burst(4.5, 0.16, 420, 'bandpass', 0, 0.5);
    this.burst(3.8, 0.07, 2400, 'highpass', 0.6);
    this.burst(2.5, 0.09, 900, 'bandpass', 1.4, 0.8);
  }

  /** A lighthouse's foghorn: one deep, long note far over the water. */
  foghorn(): void {
    this.tone(98, 0, 2.2, 'sawtooth', 0.05);
    this.tone(147, 0, 2.2, 'triangle', 0.04);
  }

  /** A lift bridge's warning bell as its span comes down, and its motors humming. */
  liftBell(): void {
    for (let i = 0; i < 6; i++) this.bell(1175, i * 0.5, 0.35, 0.05);
    this.tone(55, 0, 3.2, 'sawtooth', 0.025);
  }

  /** Soft lullaby when the metro goes to sleep in the depot. */
  lullaby(): void {
    const notes = [784, 659, 587, 523, 587, 523, 440, 392];
    notes.forEach((f, i) => this.bell(f, 0.3 + i * 0.55, 1.6, 0.07));
  }

  /** Continuous sounds: rolling, the pantograph sliding on the wire, rail joints, weather. */
  update(dt: number, speed: number, world: WorldId, rain: number, inTunnel: boolean, electric = true): void {
    if (!this.ready || !this.ctx) return;
    const now = this.ctx.currentTime;
    const v = Math.min(1, speed / 10);
    this.roll!.gain.gain.setTargetAtTime(v * (inTunnel ? 0.22 : 0.12), now, 0.15);
    this.roll!.filter.frequency.setTargetAtTime(120 + v * 160, now, 0.2);
    this.hiss!.gain.gain.setTargetAtTime(electric ? v * 0.022 : 0, now, 0.2);
    const amb = AMBIENT[world];
    this.ambient!.filter.type = amb.type;
    this.ambient!.filter.frequency.setTargetAtTime(amb.freq, now, 0.8);
    this.ambient!.filter.Q.value = amb.q;
    this.ambient!.gain.gain.setTargetAtTime(inTunnel ? 0 : amb.vol, now, 0.8);
    this.rain!.gain.gain.setTargetAtTime(inTunnel ? 0 : rain * 0.07, now, 0.6);
    // Rail joints every 15 m: a soft double click.
    this.clackAcc += speed * dt;
    if (this.clackAcc > 15) {
      this.clackAcc -= 15;
      this.onTrain(() => {
        this.tone(95, 0, 0.05, 'triangle', 0.07 * v);
        this.tone(95, 0.11, 0.05, 'triangle', 0.06 * v);
        // On a tall viaduct every joint booms in its hollow deck too.
        if (this.deckNow > 0.2) {
          this.tone(58, 0, 0.45, 'sine', 0.12 * this.deckNow, 46);
          this.tone(58, 0.11, 0.4, 'sine', 0.1 * this.deckNow, 46);
        }
        // In a tunnel or a gallery the joints come back as an echo.
        if (inTunnel) {
          this.tone(95, 0.2, 0.06, 'triangle', 0.035 * v);
          this.tone(95, 0.31, 0.06, 'triangle', 0.03 * v);
        }
      });
    }
    if (world === 'jungle' || world === 'meadow') {
      this.nextBird -= dt;
      if (this.nextBird <= 0 && !inTunnel) {
        this.nextBird = 3 + Math.random() * 6;
        const f = world === 'jungle' ? 1500 + Math.random() * 1200 : 2200 + Math.random() * 900;
        for (let i = 0; i < 3; i++) this.tone(f + i * 80, i * 0.11, 0.08, 'sine', 0.035, f * 1.2);
      }
    }
  }
}
