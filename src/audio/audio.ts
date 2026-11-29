/* All sounds are synthesised with Web Audio: no audio files, no network. */
import type { WorldId } from '../core/types';
import type { TapKind } from '../render/tappables';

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
};

export class AudioEngine {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private roll: Loop | null = null;
  private hiss: Loop | null = null;
  private ambient: Loop | null = null;
  private rain: Loop | null = null;
  private volume = 0.8;
  private nextBird = 2;
  private clackAcc = 0;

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
        this.noise = this.makeNoise(2.5);
        this.roll = this.loop('lowpass', 160, 0.9);
        this.hiss = this.loop('bandpass', 4200, 2.5);
        this.ambient = this.loop('lowpass', 800, 0.5);
        this.rain = this.loop('highpass', 2400, 0.3);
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
    return this.ready ? this.master : null;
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

  horn(): void {
    this.tone(311, 0, 0.9, 'sawtooth', 0.06);
    this.tone(392, 0, 0.9, 'sawtooth', 0.06);
    this.tone(466, 0.02, 0.85, 'triangle', 0.04);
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

  /** Station chime (our own three-note motif). */
  gong(): number {
    this.bell(659, 0, 1.4, 0.12);
    this.bell(523, 0.42, 1.4, 0.12);
    this.bell(784, 0.84, 1.9, 0.13);
    return 2.6;
  }

  doors(opening: boolean): void {
    this.burst(0.5, 0.08, opening ? 900 : 700, 'bandpass', 0, 1);
    if (!opening) [880, 880, 880].forEach((f, i) => this.tone(f, i * 0.22, 0.12, 'square', 0.04));
  }

  tap(kind: TapKind): void {
    const t = this.tone.bind(this);
    switch (kind) {
      case 'train':
        this.horn();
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
      default:
        t(660, 0, 0.2, 'triangle', 0.08);
    }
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

  /** Soft lullaby when the metro goes to sleep in the depot. */
  lullaby(): void {
    const notes = [784, 659, 587, 523, 587, 523, 440, 392];
    notes.forEach((f, i) => this.bell(f, 0.3 + i * 0.55, 1.6, 0.07));
  }

  /** Continuous sounds: rolling, the pantograph sliding on the wire, rail joints, weather. */
  update(dt: number, speed: number, world: WorldId, rain: number, inTunnel: boolean): void {
    if (!this.ready || !this.ctx) return;
    const now = this.ctx.currentTime;
    const v = Math.min(1, speed / 10);
    this.roll!.gain.gain.setTargetAtTime(v * (inTunnel ? 0.22 : 0.12), now, 0.15);
    this.roll!.filter.frequency.setTargetAtTime(120 + v * 160, now, 0.2);
    this.hiss!.gain.gain.setTargetAtTime(v * 0.022, now, 0.2);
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
      this.tone(95, 0, 0.05, 'triangle', 0.07 * v);
      this.tone(95, 0.11, 0.05, 'triangle', 0.06 * v);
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
