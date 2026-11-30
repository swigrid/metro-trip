import { describe, expect, it } from 'vitest';
import { hornPlan } from '../src/audio/audio';
import { parseSave } from '../src/core/save';
import { TRAIN_IDS, TRAIN_SETS, trainSet } from '../src/render/trainSets';

const metro = TRAIN_SETS.filter((t) => t.kind === 'metro');
const steam = TRAIN_SETS.filter((t) => t.kind === 'steam');

describe('train sets', () => {
  it('has four metro trains and four steam trains with unique ids', () => {
    expect(metro).toHaveLength(4);
    expect(steam).toHaveLength(4);
    expect(new Set(TRAIN_IDS).size).toBe(TRAIN_IDS.length);
  });

  it('gives every steam train its own colour and chimney', () => {
    const s = steam.map((t) => (t.kind === 'steam' ? t : null)!);
    expect(new Set(s.map((t) => t.boiler)).size).toBe(4);
    expect(new Set(s.map((t) => t.chimney)).size).toBe(4);
    // Long enough to look like a train, short enough for every platform (46 m).
    for (const t of s) expect(t.cars).toBeGreaterThanOrEqual(4);
    for (const t of s) expect(t.cars).toBeLessThanOrEqual(5);
  });

  it('remembers a chosen steam train', () => {
    const saved = parseSave(JSON.stringify({ trainId: 'steam-red' }), 'meadow', TRAIN_IDS);
    expect(saved.trainId).toBe('steam-red');
    expect(trainSet('steam-red').kind).toBe('steam');
  });
});

describe('every train has its own horn', () => {
  it('each set sounds different', () => {
    const sounds = TRAIN_SETS.map((t) => JSON.stringify(t.horn));
    expect(new Set(sounds).size).toBe(TRAIN_SETS.length);
  });

  it('metro trains have an electric two-tone horn', () => {
    for (const t of metro) {
      expect(t.horn.kind).toBe('horn');
      const notes = new Set(t.horn.blasts.flatMap((b) => b.notes));
      expect(notes.size, t.id).toBe(2);
    }
  });

  it('steam trains have a steam whistle with breath', () => {
    for (const t of steam) {
      expect(t.horn.kind).toBe('whistle');
      const plan = hornPlan(t.horn);
      expect(
        plan.voices.some((v) => v.voice === 'breath'),
        t.id,
      ).toBe(true);
      expect(
        plan.voices.some((v) => v.voice === 'pipe'),
        t.id,
      ).toBe(true);
    }
  });

  it('is a real blast: audible, not a beep, and over within two seconds', () => {
    for (const t of TRAIN_SETS) {
      const plan = hornPlan(t.horn);
      const longest = Math.max(...t.horn.blasts.map((b) => b.len));
      expect(longest, t.id).toBeGreaterThanOrEqual(0.4);
      expect(plan.duration, t.id).toBeLessThan(2);
      for (const v of plan.voices) {
        expect(v.freq).toBeGreaterThan(200);
        expect(v.freq).toBeLessThan(1200);
        expect(v.gain).toBeGreaterThan(0);
        expect(v.gain).toBeLessThanOrEqual(1.6);
      }
    }
  });
});
