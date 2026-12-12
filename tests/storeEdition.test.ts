import { describe, expect, it } from 'vitest';
import { numberWords, pickLang } from '../src/ui/i18n';
import { gateNumber, GateTask } from '../src/ui/parentGate';
import { PARENT_TEXTS } from '../src/ui/parentTexts';
import { keyButton, keyFrame } from '../src/input/keyboard';
import { BTN, PadReader } from '../src/input/gamepad';
import { defaultSave, parseSave, type SaveData } from '../src/core/save';
import { mergeSaves } from '../src/core/saveMerge';

describe('the parent texts', () => {
  it('pick the device language: Slovak, Czech, else English', () => {
    expect(pickLang(['sk-SK', 'en-US'])).toBe('sk');
    expect(pickLang(['cs'])).toBe('cs');
    expect(pickLang(['de-DE', 'cs-CZ'])).toBe('cs');
    expect(pickLang(['de-DE', 'fr'])).toBe('en');
    expect(pickLang(['en-GB'])).toBe('en');
    expect(pickLang([])).toBe('en');
  });

  it('have every text in all three languages', () => {
    const keys = (o: object) => Object.keys(o).sort();
    expect(keys(PARENT_TEXTS.cs)).toEqual(keys(PARENT_TEXTS.sk));
    expect(keys(PARENT_TEXTS.en)).toEqual(keys(PARENT_TEXTS.sk));
    for (const l of ['sk', 'cs', 'en'] as const)
      for (const [name, hint] of Object.values(PARENT_TEXTS[l].feature)) {
        expect(name.length).toBeGreaterThan(3);
        expect(hint.length).toBeGreaterThan(40);
      }
  });

  it('write two-digit numbers in words', () => {
    expect(numberWords(47, 'sk')).toBe('štyridsaťsedem');
    expect(numberWords(47, 'cs')).toBe('čtyřicet sedm');
    expect(numberWords(47, 'en')).toBe('forty-seven');
    expect(numberWords(21, 'sk')).toBe('dvadsaťjeden');
    expect(numberWords(21, 'cs')).toBe('dvacet jedna');
    expect(numberWords(99, 'en')).toBe('ninety-nine');
    expect(numberWords(50, 'sk')).toBe('päťdesiat');
    expect(() => numberWords(7, 'en')).toThrow();
  });
});

describe('the parental gate', () => {
  it('asks for a two-digit number that is not round and has two different digits', () => {
    for (let i = 0; i < 200; i++) {
      const n = gateNumber();
      expect(n).toBeGreaterThanOrEqual(21);
      expect(n).toBeLessThanOrEqual(99);
      expect(n % 10).not.toBe(0);
      expect(n % 11).not.toBe(0);
    }
  });

  it('opens only for the right digits, and starts over after wrong ones', () => {
    const g = new GateTask(() => 0.33);
    const [a, b] = String(g.n).split('').map(Number);
    expect(g.press(b)).toBe(false);
    expect(g.press(a)).toBe(false);
    expect(g.wrong).toBe(true);
    expect(g.typed).toBe('');
    expect(g.press(a)).toBe(false);
    expect(g.press('erase')).toBe(false);
    expect(g.typed).toBe('');
    expect(g.press(a)).toBe(false);
    expect(g.press(b)).toBe(true);
  });

  it('gives a child tapping at random no better than about one chance in a hundred', () => {
    let opened = 0;
    for (let i = 0; i < 4000; i++) {
      const g = new GateTask();
      if (g.press(Math.floor(Math.random() * 10)) || g.press(Math.floor(Math.random() * 10))) opened++;
    }
    expect(opened / 4000).toBeLessThan(0.03);
  });
});

describe('the keyboard as a controller', () => {
  it('maps keys to the buttons of the standard layout', () => {
    expect(keyButton({ key: 'ArrowLeft', code: 'ArrowLeft' })).toBe(BTN.left);
    expect(keyButton({ key: 'Enter', code: 'Enter' })).toBe(BTN.south);
    expect(keyButton({ key: ' ', code: 'Space' })).toBe(BTN.south);
    expect(keyButton({ key: 'Escape', code: 'Escape' })).toBe(BTN.east);
    // Letters by their place on the keyboard, whatever the layout.
    expect(keyButton({ key: 'y', code: 'KeyA' })).toBe(BTN.north);
    expect(keyButton({ key: 'x', code: 'KeyX' })).toBeNull();
  });

  it('acts like a controller: a key acts once when it goes down', () => {
    const r = new PadReader();
    const held = new Set<number>([BTN.south]);
    expect(r.read(keyFrame(held), 0.016)).toEqual(['confirm']);
    expect(r.read(keyFrame(held), 0.016)).toEqual([]);
    held.clear();
    held.add(BTN.right);
    expect(r.read(keyFrame(held), 0.016)).toEqual(['right']);
  });
});

describe('putting two saves together', () => {
  const TRAINS = ['green', 'yellow', 'red', 'blue'];
  const save = (patch: Partial<SaveData>): SaveData =>
    parseSave(JSON.stringify({ ...defaultSave('meadow'), ...patch }), 'meadow', TRAINS);

  it('keeps everything earned on either side and this device’s own choices', () => {
    const mine = save({
      stickers: ['cow', 'sheep'],
      visited: ['meadow', 'sea'],
      stations: 9,
      worldStations: { meadow: 5, sea: 4 },
      trainId: 'red',
      settings: { ...defaultSave('meadow').settings, volume: 0.3 },
    });
    const other = save({
      stickers: ['sheep', 'dolphin'],
      visited: ['meadow', 'mountains', 'city'],
      unlocked: ['meadow', 'mountains', 'sea', 'city'],
      stations: 14,
      worldStations: { meadow: 2, mountains: 12 },
      trains: ['tram'],
      trainId: 'blue',
    });
    const m = mergeSaves(mine, other);
    expect([...m.stickers].sort()).toEqual(['cow', 'dolphin', 'sheep']);
    expect([...m.visited].sort()).toEqual(['city', 'meadow', 'mountains', 'sea']);
    expect(m.unlocked).toContain('city');
    expect(m.stations).toBe(14);
    expect(m.worldStations).toEqual({ meadow: 5, sea: 4, mountains: 12 });
    expect(m.trains).toEqual(other.trains);
    expect(m.trainId).toBe('red');
    expect(m.settings.volume).toBe(0.3);
    // Merging is safe to repeat and the result still reads as a valid save.
    expect(mergeSaves(m, other)).toEqual(m);
    expect(parseSave(JSON.stringify(m), 'meadow', TRAINS)).toEqual(m);
  });
});
