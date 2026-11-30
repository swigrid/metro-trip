import { describe, expect, it } from 'vitest';
import { buttonGroup, phrase } from '../src/audio/phrases';
import {
  CANCEL_GAP_S,
  DEBOUNCE_S,
  GROUP_GAP_S,
  Narrator,
  Occasional,
  REPEAT_GAP_S,
  type SpeechOut,
} from '../src/audio/speech';
import { CRUISE_SPEED, TrainSim } from '../src/core/trainSim';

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

describe('Narrator: buttons tapped again and again', () => {
  const STOP = phrase('control', 'stop')!;
  const GO = phrase('control', 'go')!;
  const control = { group: buttonGroup('control') };
  const camera = { group: buttonGroup('camera') };

  /** The game with its stop button: the train obeys every tap, the voice decides what to say (as Game.onStop). */
  const withTrain = () => {
    const t = setup();
    const sim = new TrainSim();
    for (let i = 0; i < 600; i++) sim.update(1 / 60, null, 0);
    const tap = () => {
      const held = sim.toggleHold();
      if (held || !sim.dwelling) t.n.say(held ? STOP : GO, control);
    };
    /** Advance both the train and the voice. */
    const run = (seconds: number) => {
      for (let s = 0; s < seconds; s += 1 / 60) {
        sim.update(1 / 60, null, 0);
        t.n.update(1 / 60);
      }
    };
    return { ...t, sim, tap, run };
  };

  it('the very first word after the start is said: no cooldown before anything was said', () => {
    for (const opts of [control, camera, {}]) {
      const { out, n, run } = setup();
      n.say(STOP, opts);
      run(DEBOUNCE_S + 0.05);
      expect(out.texts).toEqual([STOP]);
    }
  });

  it('a word tapped while iOS is still unlocking the sound is said once it is unlocked', () => {
    const { out, n, run } = setup();
    out.ready = false;
    n.say('Side view', camera);
    run(0.6);
    expect(out.texts).toEqual([]);
    out.ready = true;
    run(0.1);
    expect(out.texts).toEqual(['Side view']);
  });

  it('a burst of stop/go taps says one word, whole, and nothing when it ends', () => {
    const { out, sim, tap, run } = withTrain();
    for (let i = 0; i < 10; i++) {
      tap();
      run(0.25);
    }
    expect(out.texts).toEqual([STOP]);
    // Never cut off by the taps that followed it.
    expect(out.cancels).toBe(0);
    out.finish();
    run(10);
    // No word for the state the tapping ended in, and no series of words afterwards.
    expect(out.texts).toEqual([STOP]);
    // Ten taps: the train goes on, as the last tap said.
    expect(sim.held).toBe(false);
    expect(sim.speed).toBeCloseTo(CRUISE_SPEED, 1);
  });

  it('the train ends as the last tap left it, quietly', () => {
    const { out, sim, tap, run } = withTrain();
    for (let i = 0; i < 7; i++) {
      tap();
      run(0.2);
    }
    expect(out.texts).toHaveLength(1);
    expect(sim.held).toBe(true);
    out.finish();
    run(3);
    expect(sim.speed).toBe(0);
    expect(out.texts).toHaveLength(1);
  });

  it('taps within the debounce name the last choice, said as soon as the first would have been', () => {
    const { out, n, run } = setup();
    n.say(STOP, control);
    run(DEBOUNCE_S / 2);
    n.say(GO, control);
    run(DEBOUNCE_S / 2 + 0.02);
    expect(out.texts).toEqual([GO]);
  });

  it('after the cooldown the buttons speak again, even the same word', () => {
    const { out, n, run } = setup();
    n.say(STOP, control);
    run(0.5);
    out.finish();
    n.say(GO, control);
    run(GROUP_GAP_S - 0.8);
    expect(out.texts).toEqual([STOP]);
    run(0.6);
    n.say(STOP, control);
    run(0.5);
    expect(out.texts).toEqual([STOP, STOP]);
  });

  it('keeps tapping for long: a word now and then, never cut off, none after the end', () => {
    const { out, sim, tap, run } = withTrain();
    const taps = 60;
    for (let i = 0; i < taps; i++) {
      tap();
      run(0.25);
      out.finish();
    }
    const said = out.texts.length;
    expect(said).toBeGreaterThanOrEqual(2);
    expect(said).toBeLessThanOrEqual(Math.ceil((taps * 0.25) / GROUP_GAP_S) + 1);
    expect(out.cancels).toBe(0);
    run(10);
    expect(out.texts).toHaveLength(said);
    expect(sim.held).toBe(false);
  });

  it('a camera word is not cut off by another camera, but another button may cut in', () => {
    const { out, n, run } = setup();
    n.say('Side view', camera);
    run(0.5);
    n.say('In the cab', camera);
    n.say('From above', camera);
    run(1);
    expect(out.texts).toEqual(['Side view']);
    expect(out.cancels).toBe(0);
    n.say(STOP, control);
    run(DEBOUNCE_S + CANCEL_GAP_S + 0.05);
    expect(out.cancels).toBe(1);
    expect(out.texts).toEqual(['Side view', STOP]);
  });

  it('station prompts and tapped things keep their own rules', () => {
    const { out, n, run } = setup();
    n.say(STOP, control);
    run(0.5);
    // The automatic "Let's go!" after a stop is not held back, it waits for the word to end.
    n.say(GO, { ...control, polite: true });
    run(0.5);
    expect(out.texts).toEqual([STOP]);
    out.finish();
    run(0.1);
    expect(out.texts).toEqual([STOP, GO]);
    out.finish();
    n.say('Open the doors!', { polite: true });
    run(0.1);
    out.finish();
    n.say('A cow');
    run(0.5);
    expect(out.texts).toEqual([STOP, GO, 'Open the doors!', 'A cow']);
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
