import { describe, expect, it } from 'vitest';
import { STICKERS } from '../src/core/album';
import { SaveStore, TRAIN_AT, trainsDue, type KeyValueStore } from '../src/core/save';
import { phrase } from '../src/audio/phrases';
import { ALL_WORLDS } from '../src/core/types';
import { SEEK_KINDS } from '../src/core/album';
import { WORLD_ICON } from '../src/ui/icons';

const memory = (): KeyValueStore => {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
};

describe('special trains come quickly at first', () => {
  it('the first after 2 stickers, the second after 4, then every 3, all 9 by 25', () => {
    expect(TRAIN_AT).toEqual([2, 4, 7, 10, 13, 16, 19, 22, 25]);
    expect([0, 1, 2, 3, 4, 6, 7, 21, 22, 25, 40].map(trainsDue)).toEqual([0, 0, 1, 1, 2, 2, 3, 7, 8, 9, 9]);
  });

  it('stickers from all over the album unlock trains one by one, each with its page', () => {
    const s = new SaveStore(memory(), 'meadow', ['green']);
    // A sticker from the sea, then one from the mountains: the mountains' page earned the first train.
    expect(s.addSticker('crab').unlocked).toEqual([]);
    expect(s.addSticker('snowman').unlocked).toEqual(['plough']);
    expect(s.addSticker('cow').unlocked).toEqual([]);
    // The fourth sticker, on the sea's page again: the sea's train.
    expect(s.addSticker('boat').unlocked).toEqual(['steam-seaside']);
    let unlocked = 2;
    for (const w of ALL_WORLDS)
      for (const id of STICKERS[w]) {
        unlocked += s.addSticker(id).unlocked.length;
        expect(s.data.trains.length).toBe(unlocked);
      }
    expect(s.data.trains).toHaveLength(9);
  });

  it('an album from before (full of stickers, few trains) gets the trains it earned, one after another', () => {
    const mem = memory();
    mem.setItem(
      'metro-na-vylete:v1',
      JSON.stringify({
        version: 2,
        visited: ['meadow'],
        stickers: ['cow', 'sheep', 'crab', 'boat', 'deer', 'fir', 'house'],
      }),
    );
    const s = new SaveStore(mem, 'meadow', ['green']);
    expect(s.data.trains).toEqual([]);
    // The next sticker (the 8th) brings the three trains 7 stickers had earned, in a row.
    expect(s.addSticker('car').unlocked).toEqual(['night', 'tram', 'plough']);
  });
});

describe('where a traveller goes, in a picture and a word', () => {
  it('every world has its place picture and a simple "To the …!" for the voice', () => {
    for (const w of ALL_WORLDS) {
      expect(WORLD_ICON[w]).toContain(`clipPath id="wp-${w}"`);
      // A place: "To the farm!", or a name of two words ("To the North Pole!").
      expect(phrase('dest', w)).toMatch(/^To the ([a-z]+|[A-Z][a-z]+ [A-Z][a-z]+)!$/);
    }
    expect(phrase('dest', 'mountains')).toBe('To the mountains!');
    expect(phrase('dest', 'meadow')).toBe('To the farm!');
  });

  it('the seek-and-find says what to find', () => {
    for (const k of SEEK_KINDS)
      expect(phrase('find', k)).toBe(`Find the ${phrase('tap', k)!.replace(/^An? /, '')}!`);
    expect(phrase('find', 'polarBear')).toBe('Find the polar bear!');
  });
});
