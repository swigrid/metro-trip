import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  DEFAULT_FEATURES,
  SAVE_KEY,
  SAVE_VERSION,
  SaveStore,
  parseSave,
  type KeyValueStore,
} from '../src/core/save';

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
      features: { ...DEFAULT_FEATURES },
      mode: 'trip',
    });
  });

  it('round-trips discoveries, train and settings', () => {
    const mem = memory();
    const a = new SaveStore(mem, 'meadow', TRAINS);
    expect(a.visit('city')).toBe(true);
    expect(a.visit('city')).toBe(false);
    a.setTrain('red');
    a.setTrain('nope');
    a.updateSettings({ playMinutes: 30, volume: 0.25, voice: false });
    const b = new SaveStore(mem, 'meadow', TRAINS);
    expect(b.data.visited).toEqual(['meadow', 'city']);
    expect(b.data.trainId).toBe('red');
    expect(b.data.settings).toMatchObject({ playMinutes: 30, volume: 0.25, voice: false });
    expect(JSON.parse(mem.map.get(SAVE_KEY)!).trainId).toBe('red');
  });

  it('the words come back on for saves from the device-voice days, once', () => {
    // 0.3.0 and 0.4.0: the device's speech voice, its speed and name; 0.5.0 to 0.7.0 kept only the switch.
    const saves = [
      { visited: ['meadow'], trainId: 'green', settings: { volume: 0.8, voice: false, voiceRate: 'slow' } },
      {
        visited: ['meadow', 'sea'],
        trainId: 'red',
        settings: { volume: 0.8, voice: false, voiceRate: 'normal', voiceName: 'Daniel' },
      },
      { visited: ['meadow'], trainId: 'green', settings: { volume: 0.8, quality: 'auto', voice: false } },
      { visited: ['meadow'], trainId: 'green', settings: { volume: 0.8, voice: true, voiceRate: 'slow' } },
    ];
    for (const old of saves) {
      const mem = memory();
      mem.map.set(SAVE_KEY, JSON.stringify(old));
      const a = new SaveStore(mem, 'meadow', TRAINS);
      expect(a.data.settings.voice, JSON.stringify(old)).toBe(true);
      // Everything else is kept.
      expect(a.data.trainId).toBe(old.trainId);
      expect(a.data.visited).toEqual(old.visited);
      expect(a.data.settings.volume).toBe(0.8);
      // From now on the parent's choice holds.
      a.updateSettings({ voice: false });
      const saved = JSON.parse(mem.map.get(SAVE_KEY)!);
      expect(saved).toMatchObject({ version: SAVE_VERSION, settings: { voice: false } });
      expect(saved.settings).not.toHaveProperty('voiceRate');
      expect(new SaveStore(mem, 'meadow', TRAINS).data.settings.voice).toBe(false);
    }
  });

  it('speaks English words by default, also for saves from before the setting existed', () => {
    const old = parseSave(JSON.stringify({ settings: { volume: 0.5, playMinutes: 20 } }), 'meadow', TRAINS);
    expect(old.settings).toMatchObject({ volume: 0.5, voice: true });
    expect(DEFAULT_SETTINGS).toMatchObject({ voice: true });
  });

  it('clears discoveries but keeps the current world', () => {
    const s = new SaveStore(memory(), 'meadow', TRAINS);
    s.visit('sea');
    s.visit('city');
    s.clearDiscoveries('city');
    expect(s.data.visited).toEqual(['meadow', 'city']);
  });

  it('keeps the album, the unlocked trains and the parent switches across a restart', () => {
    const mem = memory();
    const a = new SaveStore(mem, 'meadow', TRAINS);
    expect(a.addSticker('cow')).toEqual({ fresh: true, full: false, unlocked: [] });
    expect(a.addSticker('cow')).toEqual({ fresh: false, full: false, unlocked: [] });
    // Two stickers: the first special train, that of the page the sticker went onto.
    expect(a.addSticker('sheep')).toEqual({ fresh: true, full: false, unlocked: ['tram'] });
    expect(a.addSticker('duck').unlocked).toEqual([]);
    // Four: the second, of the page with most stickers still without its train (the first of equals).
    expect(a.addSticker('windmill')).toEqual({ fresh: true, full: false, unlocked: ['plough'] });
    // The page is full: its train is there already.
    expect(a.addSticker('tractor')).toEqual({ fresh: true, full: true, unlocked: [] });
    expect(a.hasTrain('tram')).toBe(true);
    expect(a.hasTrain('steam-seaside')).toBe(false);
    a.setTrain('steam-seaside');
    expect(a.data.trainId).toBe('green');
    a.setTrain('tram');
    a.setFeature('passengers', false);
    const b = new SaveStore(mem, 'meadow', TRAINS);
    expect(b.data.stickers.sort()).toEqual(['cow', 'duck', 'sheep', 'tractor', 'windmill']);
    expect(b.data.trains).toEqual(['tram', 'plough']);
    expect(b.data.newTrains).toEqual(['tram', 'plough']);
    expect(b.data.trainId).toBe('tram');
    expect(b.data.settings.features.passengers).toBe(false);
    b.seenTrains();
    expect(new SaveStore(mem, 'meadow', TRAINS).data.newTrains).toEqual([]);
  });

  it('loads a save from before the album (0.9) with an empty album and every switch on', () => {
    const v09 = JSON.stringify({
      version: 2,
      visited: ['meadow', 'sea', 'city'],
      trainId: 'red',
      settings: { playMinutes: 20, volume: 0.5, quality: 'auto', voice: false },
    });
    const d = parseSave(v09, 'meadow', TRAINS);
    expect(d).toMatchObject({
      visited: ['meadow', 'sea', 'city'],
      trainId: 'red',
      stickers: [],
      trains: [],
      newTrains: [],
      settings: { playMinutes: 20, volume: 0.5, voice: false, features: { passengers: true } },
    });
  });

  it('ignores unknown stickers and trains, and a special train that is not unlocked', () => {
    const d = parseSave(
      JSON.stringify({
        stickers: ['cow', 'unicorn', 'cow', 7],
        trains: ['tram', 'rocket', 'green'],
        newTrains: ['tram', 'plough'],
        trainId: 'plough',
        settings: { features: { passengers: 'no' } },
      }),
      'meadow',
      TRAINS,
    );
    expect(d.stickers).toEqual(['cow']);
    expect(d.trains).toEqual(['tram']);
    expect(d.newTrains).toEqual(['tram']);
    expect(d.trainId).toBe('green');
    expect(d.settings.features.passengers).toBe(true);
    expect(parseSave(JSON.stringify({ trains: ['tram'], trainId: 'tram' }), 'meadow', TRAINS).trainId).toBe(
      'tram',
    );
  });

  it('starts over: no stickers, no special trains, only the worlds of now; settings stay', () => {
    const s = new SaveStore(memory(), 'meadow', TRAINS);
    for (const id of ['cow', 'sheep', 'duck', 'windmill', 'tractor'] as const) s.addSticker(id);
    s.setTrain('tram');
    s.visit('sea');
    s.visit('city');
    s.updateSettings({ volume: 0.3 });
    s.setFeature('passengers', false);
    s.resetProgress('city');
    expect(s.data).toMatchObject({
      stickers: [],
      trains: [],
      newTrains: [],
      trainId: 'green',
      visited: ['meadow', 'city'],
      settings: { volume: 0.3, features: { passengers: false } },
    });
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
