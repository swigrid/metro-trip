import { describe, expect, it } from 'vitest';
import {
  CANCEL_GAP_S,
  DEBOUNCE_S,
  Narrator,
  Occasional,
  REPEAT_GAP_S,
  SPEECH_RATE,
  pickVoice,
  voiceScore,
  type SpeechOut,
  type VoiceLike,
} from '../src/audio/speech';

/** A speech engine that records what it was asked to do; phrases end when the test says so. */
class FakeOut implements SpeechOut {
  ready = true;
  spoken: { text: string; rate: number; volume: number }[] = [];
  cancels = 0;
  private done: (() => void) | null = null;

  speak(text: string, rate: number, volume: number, done: () => void): void {
    this.spoken.push({ text, rate, volume });
    this.done = done;
  }

  cancel(): void {
    this.cancels++;
    this.done = null;
  }

  /** The engine reports the end of the current phrase. */
  finish(): void {
    const d = this.done;
    this.done = null;
    d?.();
  }

  get texts(): string[] {
    return this.spoken.map((s) => s.text);
  }
}

const setup = () => {
  const out = new FakeOut();
  const n = new Narrator(out);
  /** Advance the game loop by `seconds` in 1/60 s frames. */
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) n.update(1 / 60);
  };
  return { out, n, run };
};

describe('Narrator', () => {
  it('says a tapped word after a short debounce, slowly and at the game volume', () => {
    const { out, n, run } = setup();
    n.volume = 0.5;
    n.say('A cow');
    run(DEBOUNCE_S / 2);
    expect(out.texts).toEqual([]);
    run(DEBOUNCE_S);
    expect(out.spoken).toEqual([{ text: 'A cow', rate: SPEECH_RATE.normal, volume: 0.5 }]);
    expect(SPEECH_RATE.normal).toBeCloseTo(0.85);
    expect(SPEECH_RATE.slow).toBeLessThan(SPEECH_RATE.normal);
  });

  it('rapid taps keep only the last word: nothing queues up', () => {
    const { out, n, run } = setup();
    for (const w of ['A cow', 'A sheep', 'A duck', 'A boat', 'A frog']) {
      n.say(w);
      run(DEBOUNCE_S / 4);
    }
    run(1);
    expect(out.texts).toEqual(['A frog']);
    out.finish();
    run(10);
    expect(out.texts).toEqual(['A frog']);
  });

  it('a new word cuts off the one being spoken', () => {
    const { out, n, run } = setup();
    n.say('Mountains and snow');
    run(0.3);
    expect(n.speaking).toBe(true);
    n.say('A camel');
    run(DEBOUNCE_S + CANCEL_GAP_S + 0.05);
    expect(out.cancels).toBeGreaterThanOrEqual(1);
    expect(out.texts).toEqual(['Mountains and snow', 'A camel']);
  });

  it('does not say the same word twice in a row', () => {
    const { out, n, run } = setup();
    n.say('A cow');
    run(0.5);
    out.finish();
    for (let i = 0; i < 5; i++) {
      n.say('A cow');
      run(0.5);
    }
    expect(out.texts).toEqual(['A cow']);
    // Another word in between, or a long pause, and it is fine again.
    n.say('A sheep');
    run(0.5);
    out.finish();
    n.say('A cow');
    run(0.5);
    expect(out.texts).toEqual(['A cow', 'A sheep', 'A cow']);
    out.finish();
    run(REPEAT_GAP_S);
    n.say('A cow');
    run(0.5);
    expect(out.texts).toEqual(['A cow', 'A sheep', 'A cow', 'A cow']);
  });

  it('waits for a delay, e.g. until the horn has sounded', () => {
    const { out, n, run } = setup();
    n.say('Toot toot!', { delay: 1.3 });
    run(1.2);
    expect(out.texts).toEqual([]);
    run(0.2);
    expect(out.texts).toEqual(['Toot toot!']);
  });

  it('automatic words wait for the current one instead of cutting it off', () => {
    const { out, n, run } = setup();
    n.say('Station!', { polite: true });
    run(0.1);
    n.say('Doors opening', { polite: true });
    run(0.5);
    expect(out.texts).toEqual(['Station!']);
    expect(out.cancels).toBe(0);
    out.finish();
    run(0.1);
    expect(out.texts).toEqual(['Station!', 'Doors opening']);
  });

  it('an automatic word never replaces a word the child tapped for', () => {
    const { out, n, run } = setup();
    n.say('Toot toot!', { delay: 1 });
    n.say('Tunnel!', { polite: true });
    run(1.5);
    expect(out.texts).toEqual(['Toot toot!']);
  });

  it('an automatic word that waits too long is dropped', () => {
    const { out, n, run } = setup();
    n.say('A long phrase that the engine never reports as finished');
    run(0.3);
    n.say('Station!', { polite: true });
    run(1);
    expect(out.texts).toHaveLength(1);
    run(8);
    // The engine never said it ended, so the narrator gave up waiting: the old polite word is stale.
    expect(out.texts).not.toContain('Station!');
    expect(n.speaking).toBe(false);
  });

  it('keeps quiet over the station announcement, then says "All aboard!"', () => {
    const { out, n, run } = setup();
    n.say('Doors opening', { polite: true });
    run(0.2);
    n.hold(2.6);
    expect(out.cancels).toBeGreaterThanOrEqual(1);
    n.say('All aboard!', { delay: 2.65, polite: true });
    run(0.5);
    // Taps during the chime get their sound but no word.
    n.say('A cow');
    n.say('Side view', { polite: true });
    run(2);
    expect(out.texts).toEqual(['Doors opening']);
    run(0.3);
    expect(out.texts).toEqual(['Doors opening', 'All aboard!']);
  });

  it('says nothing when switched off, muted, or before speech is unlocked', () => {
    const { out, n, run } = setup();
    n.enabled = false;
    n.say('A cow');
    run(1);
    n.enabled = true;
    n.volume = 0;
    n.say('A duck');
    run(1);
    n.volume = 0.8;
    out.ready = false;
    n.say('A frog');
    run(5);
    expect(out.texts).toEqual([]);
    // Unlocked by a tap: the next word is heard.
    out.ready = true;
    n.say('A crab');
    run(0.5);
    expect(out.texts).toEqual(['A crab']);
  });

  it('stop() silences the current and the waiting word', () => {
    const { out, n, run } = setup();
    n.say('Green train');
    run(0.3);
    n.say('Left!');
    n.stop();
    run(2);
    expect(out.texts).toEqual(['Green train']);
    expect(n.speaking).toBe(false);
  });

  it('measures the quiet time for the occasional travel words', () => {
    const { out, n, run } = setup();
    run(3);
    expect(n.quietFor).toBeGreaterThan(2.9);
    n.say('Spark!', { polite: true });
    expect(n.quietFor).toBe(0);
    run(0.1);
    expect(n.quietFor).toBe(0);
    out.finish();
    run(2);
    expect(n.quietFor).toBeGreaterThan(1.9);
    expect(n.quietFor).toBeLessThan(2.1);
  });
});

describe('Occasional', () => {
  it('lets a word through at most once per cooldown', () => {
    const o = new Occasional<'tunnel' | 'bridge'>(60, 1, () => 0);
    expect(o.allow('tunnel', 0)).toBe(true);
    expect(o.allow('tunnel', 30)).toBe(false);
    expect(o.allow('bridge', 30)).toBe(true);
    expect(o.allow('tunnel', 61)).toBe(true);
  });

  it('only takes some chances, and a missed chance also waits', () => {
    let r = 0.9;
    const o = new Occasional(60, 0.4, () => r);
    expect(o.allow('spark', 0)).toBe(false);
    r = 0;
    expect(o.allow('spark', 10)).toBe(false);
    expect(o.allow('spark', 60)).toBe(true);
  });
});

const v = (name: string, lang: string, extra: Partial<VoiceLike> = {}): VoiceLike => ({
  name,
  lang,
  voiceURI: name,
  localService: true,
  default: false,
  ...extra,
});

describe('choosing the voice', () => {
  it('prefers premium and enhanced English voices, British or American', () => {
    const voices = [
      v('Samantha', 'en-US', { voiceURI: 'com.apple.voice.compact.en-US.Samantha' }),
      v('Daniel', 'en-GB', { voiceURI: 'com.apple.voice.compact.en-GB.Daniel' }),
      v('Karen', 'en-AU'),
      v('Daniel (Enhanced)', 'en-GB', { voiceURI: 'com.apple.voice.enhanced.en-GB.Daniel' }),
      v('Laura', 'sk-SK', { default: true }),
    ];
    expect(pickVoice(voices)?.name).toBe('Daniel (Enhanced)');
    const premium = v('Zoe (Premium)', 'en-US', { voiceURI: 'com.apple.voice.premium.en-US.Zoe' });
    expect(pickVoice([...voices, premium])?.name).toBe('Zoe (Premium)');
    // Without enhanced voices: British first, then American, then other English.
    expect(pickVoice(voices.slice(0, 3))?.name).toBe('Daniel');
    expect(pickVoice([voices[0]!, voices[2]!])?.name).toBe('Samantha');
    expect(pickVoice([voices[2]!])?.name).toBe('Karen');
  });

  it('never picks a network voice, a joke voice or another language', () => {
    expect(voiceScore(v('Google UK English Female', 'en-GB', { localService: false }))).toBe(-Infinity);
    expect(voiceScore(v('Microsoft Libby Online (Natural)', 'en-GB', { localService: false }))).toBe(
      -Infinity,
    );
    for (const joke of ['Bad News', 'Bubbles', 'Zarvox', 'Whisper', 'Albert', 'Fred'])
      expect(voiceScore(v(joke, 'en-US')), joke).toBe(-Infinity);
    expect(voiceScore(v('Laura', 'sk-SK'))).toBe(-Infinity);
    expect(pickVoice([v('Laura', 'sk-SK'), v('Bubbles', 'en-US')])).toBeNull();
    expect(pickVoice([])).toBeNull();
  });

  it('picks the best real voice that Safari and Chrome on a Mac list', () => {
    // English voices as WebKit on macOS reports them (name|lang|voiceURI).
    const safari = [
      'Daniel|en-GB|com.apple.voice.super-compact.en-GB.Daniel',
      'Samantha|en-US|com.apple.voice.compact.en-US.Samantha',
      'Daniel|en-GB|com.apple.voice.compact.en-GB.Daniel',
      'Karen|en-AU|com.apple.voice.super-compact.en-AU.Karen',
      'Albert|en-US|com.apple.speech.synthesis.voice.Albert',
      'Wobble|en-US|com.apple.speech.synthesis.voice.Deranged',
      'Superstar|en-US|com.apple.speech.synthesis.voice.Princess',
    ].map((line) => {
      const [name, lang, voiceURI] = line.split('|') as [string, string, string];
      return { ...v(name, lang), voiceURI };
    });
    expect(pickVoice(safari)?.voiceURI).toBe('com.apple.voice.compact.en-GB.Daniel');
    // Chrome lists the old Eloquence voices under longer names.
    const chrome = [
      'Eddy (English (United Kingdom))|en-GB',
      'Rocko (English (United States))|en-US',
      'Bad News|en-US',
      'Daniel|en-GB',
      'Samantha|en-US',
    ].map((line) => v(...(line.split('|') as [string, string])));
    expect(pickVoice(chrome)?.name).toBe('Daniel');
  });

  it('accepts Android style language tags and ranks robotic voices low', () => {
    expect(voiceScore(v('English United Kingdom', 'en_GB'))).toBeGreaterThan(0);
    expect(
      pickVoice([v('Rocko', 'en-US', { voiceURI: 'com.apple.eloquence.en-US.Rocko' }), v('Moira', 'en-IE')])
        ?.name,
    ).toBe('Moira');
  });
});
