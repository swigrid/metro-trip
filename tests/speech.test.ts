import { describe, expect, it } from 'vitest';
import {
  CANCEL_GAP_S,
  DEBOUNCE_S,
  Narrator,
  Occasional,
  REPEAT_GAP_S,
  type SpeechOut,
} from '../src/audio/speech';

/** A clip player that records what it was asked to do; phrases end when the test says so. */
class FakeOut implements SpeechOut {
  ready = true;
  /** Phrases without a recording. */
  missing = new Set<string>();
  spoken: { text: string }[] = [];
  cancels = 0;
  private done: (() => void) | null = null;

  has(text: string): boolean {
    return !this.missing.has(text);
  }

  speak(text: string, done: () => void): void {
    this.spoken.push({ text });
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
  it('says a tapped word after a short debounce', () => {
    const { out, n, run } = setup();
    n.say('A cow');
    run(DEBOUNCE_S / 2);
    expect(out.texts).toEqual([]);
    run(DEBOUNCE_S);
    expect(out.texts).toEqual(['A cow']);
  });

  it('a phrase without a recording is not said at all, nothing else steps in', () => {
    const { out, n, run } = setup();
    out.missing.add('A unicorn');
    n.say('A unicorn');
    run(1);
    expect(out.texts).toEqual([]);
    expect(n.speaking).toBe(false);
    n.say('A cow');
    n.say('A unicorn');
    run(1);
    // The missing one does not cancel the word that has a clip.
    expect(out.texts).toEqual(['A cow']);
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
    n.say('Black steam train', { delay: 1.3 });
    run(1.2);
    expect(out.texts).toEqual([]);
    run(0.2);
    expect(out.texts).toEqual(['Black steam train']);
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
    n.say('Black steam train', { delay: 1 });
    n.say('Tunnel!', { polite: true });
    run(1.5);
    expect(out.texts).toEqual(['Black steam train']);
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
    n.say('Bridge!', { polite: true });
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
    expect(o.allow('bridge', 0)).toBe(false);
    r = 0;
    expect(o.allow('bridge', 10)).toBe(false);
    expect(o.allow('bridge', 60)).toBe(true);
  });
});
