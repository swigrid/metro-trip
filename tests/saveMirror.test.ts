import { describe, expect, it } from 'vitest';
import { combineSaves } from '../src/native/saveMirror';
import { defaultSave } from '../src/core/save';

const raw = (patch: object) => JSON.stringify({ ...defaultSave('meadow'), ...patch });

describe('the app puts the saves of the web view, the device and iCloud together', () => {
  it('starts a new game when there is no save anywhere', () => {
    expect(combineSaves([null, undefined, ''])).toBeNull();
  });

  it('keeps the web view’s save when it is the only one', () => {
    const web = raw({ stickers: ['cow'], stations: 3 });
    const out = JSON.parse(combineSaves([web, null, null])!);
    expect(out.stickers).toEqual(['cow']);
    expect(out.stations).toBe(3);
  });

  it('brings the progress back when the system dropped the web view’s data', () => {
    const kept = raw({ stickers: ['cow', 'sheep'], trains: ['tram'], trainId: 'tram' });
    const out = JSON.parse(combineSaves([null, kept, null])!);
    expect(out.stickers).toEqual(['cow', 'sheep']);
    expect(out.trainId).toBe('tram');
  });

  it('does not let an empty fresh save decide the train, and adds what another device earned', () => {
    const fresh = raw({});
    const kept = raw({ stickers: ['cow'], trains: ['tram'], trainId: 'tram' });
    const cloud = raw({ stickers: ['dolphin'], stations: 20 });
    const out = JSON.parse(combineSaves([fresh, kept, cloud])!);
    expect(out.trainId).toBe('tram');
    expect([...out.stickers].sort()).toEqual(['cow', 'dolphin']);
    expect(out.stations).toBe(20);
  });
});
