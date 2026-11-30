import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SAVE_KEY, SaveStore, parseSave, type KeyValueStore } from '../src/core/save';

const memory = (): KeyValueStore & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
};
const TRAINS = ['green', 'yellow', 'red', 'blue'];

describe('save data', () => {
  it('falls back to defaults on empty or broken data', () => {
    for (const raw of [null, '', '{', '[]', '42', JSON.stringify({ visited: 'x', settings: 3 })]) {
      const d = parseSave(raw, 'meadow', TRAINS);
      expect(d.visited).toEqual(['meadow']);
      expect(d.trainId).toBe('green');
      expect(d.settings).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('sanitises unknown worlds, trains and out-of-range settings', () => {
    const d = parseSave(
      JSON.stringify({
        visited: ['sea', 'mars', 'sea'],
        trainId: 'rocket',
        settings: { volume: 7, playMinutes: 13, quality: 'ultra', voice: 'yes', voiceRate: 'fast' },
      }),
      'meadow',
      TRAINS,
    );
    expect(d.visited).toEqual(['meadow', 'sea']);
    expect(d.trainId).toBe('green');
    expect(d.settings).toEqual({
      volume: 1,
      playMinutes: 15,
      quality: 'auto',
      voice: true,
      voiceRate: 'normal',
    });
  });

  it('round-trips discoveries, train and settings', () => {
    const mem = memory();
    const a = new SaveStore(mem, 'meadow', TRAINS);
    expect(a.visit('city')).toBe(true);
    expect(a.visit('city')).toBe(false);
    a.setTrain('red');
    a.setTrain('nope');
    a.updateSettings({ playMinutes: 30, volume: 0.25, voice: false, voiceRate: 'slow' });
    const b = new SaveStore(mem, 'meadow', TRAINS);
    expect(b.data.visited).toEqual(['meadow', 'city']);
    expect(b.data.trainId).toBe('red');
    expect(b.data.settings).toMatchObject({ playMinutes: 30, volume: 0.25, voice: false, voiceRate: 'slow' });
    expect(JSON.parse(mem.map.get(SAVE_KEY)!).trainId).toBe('red');
  });

  it('speaks English words by default, also for saves from before the setting existed', () => {
    const old = parseSave(JSON.stringify({ settings: { volume: 0.5, playMinutes: 20 } }), 'meadow', TRAINS);
    expect(old.settings).toMatchObject({ volume: 0.5, voice: true, voiceRate: 'normal' });
    expect(DEFAULT_SETTINGS).toMatchObject({ voice: true, voiceRate: 'normal' });
  });

  it('clears discoveries but keeps the current world', () => {
    const s = new SaveStore(memory(), 'meadow', TRAINS);
    s.visit('sea');
    s.visit('city');
    s.clearDiscoveries('city');
    expect(s.data.visited).toEqual(['meadow', 'city']);
  });

  it('survives storage that throws', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => undefined,
    };
    const s = new SaveStore(broken, 'meadow', TRAINS);
    expect(() => s.visit('sea')).not.toThrow();
    expect(s.isVisited('sea')).toBe(true);
  });
});
