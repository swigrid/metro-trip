import { describe, expect, it } from 'vitest';
import { PHRASEBOOK, buttonGroup, phrase } from '../src/audio/phrases';
import { ALL_WORLDS } from '../src/core/types';
import { SURPRISES } from '../src/core/christmas';
import { ENABLED_WORLDS } from '../src/core/worlds';
import { CAM_MODES } from '../src/render/cameraRig';
import type { TapKind } from '../src/render/tappables';
import { ALL_SETS, SPECIAL_SETS, TRAIN_SETS } from '../src/render/trainSets';

/**
 * Every tappable thing (kept in step with TapKind by the type check below)
 * except the trains: ours answers with its horn and no word, one coming the
 * other way with its horn and its name (the train phrases).
 */
const TAP_KINDS = [
  'cow',
  'duck',
  'sheep',
  'windmill',
  'balloon',
  'snowman',
  'chalet',
  'deer',
  'boat',
  'lighthouse',
  'seagull',
  'crab',
  'house',
  'car',
  'fireworks',
  'camel',
  'cactus',
  'pyramid',
  'parrot',
  'monkey',
  'frog',
  'umbrella',
  'crane',
  'ship',
  'tug',
  'person',
  'tree',
  'cloud',
  'crossing',
  'signal',
  'tractor',
  'eagle',
  'dolphin',
  'helicopter',
  'jeep',
  'elephant',
  'seaplane',
  'butterfly',
  'sledge',
  'snowBlower',
  'kite',
  'rabbit',
  'surfer',
  'whale',
  'bigWheel',
  'airship',
  'waterfall',
  'sleigh',
  'polarBear',
  'reindeer',
  'elf',
  'gingerbread',
  'workshop',
  'xmasTree',
  'skater',
  'gingerbreadMan',
  'viaduct',
  'falls',
  'mountain',
  'skyscraper',
  'puddle',
  'liftBridge',
] as const satisfies readonly TapKind[];
// Fails to compile when a new TapKind is not listed above (a present says what was in it, see TOY).
type Missing = Exclude<TapKind, 'train' | 'oncoming' | 'present' | (typeof TAP_KINDS)[number]>;
const allListed: [Missing] extends [never] ? true : Missing = true;

/** Plain English: letters, spaces and a little punctuation, no Slovak diacritics. */
const ENGLISH = /^[A-Z][A-Za-z' -]*[a-z][!?]?$/;

describe('English phrasebook', () => {
  it('names every special train and says thank you', () => {
    for (const t of SPECIAL_SETS) expect(phrase('train', t.id), t.id).toMatch(ENGLISH);
    expect(phrase('train', 'plough')).toBe('Snowplough');
    expect(phrase('passenger', 'thanks')).toBe('Thank you!');
    expect(phrase('passenger', 'hooray')).toBe('Hooray!');
  });

  it('names every train set, metro and steam, by its colour', () => {
    for (const t of TRAIN_SETS) {
      const p = phrase('train', t.id);
      expect(p, t.id).toMatch(ENGLISH);
      const colour = t.id.replace('steam-', '');
      expect(p!.toLowerCase()).toContain(colour);
      expect(p!.toLowerCase().includes('steam'), t.id).toBe(t.kind === 'steam');
    }
    expect(phrase('train', 'green')).toBe('Green train');
    expect(phrase('train', 'steam-black')).toBe('Black steam train');
    expect(Object.keys(PHRASEBOOK.train).sort()).toEqual(ALL_SETS.map((t) => t.id).sort());
  });

  it('names every world, including all the enabled ones', () => {
    for (const w of [...ALL_WORLDS, ...ENABLED_WORLDS]) expect(phrase('world', w), w).toMatch(ENGLISH);
    expect(phrase('world', 'harbor')).toBe('Harbour');
    expect(phrase('world', 'city')).toBe('City at night');
  });

  it('has a word for every thing a child can tap', () => {
    expect(allListed).toBe(true);
    for (const k of TAP_KINDS) expect(phrase('tap', k), k).toMatch(ENGLISH);
    expect(Object.keys(PHRASEBOOK.tap).sort()).toEqual([...TAP_KINDS].sort());
    expect(phrase('tap', 'cow')).toBe('A cow');
    expect(phrase('tap', 'umbrella')).toBe('An umbrella');
  });

  it('names the four cameras, the junction directions and the controls', () => {
    for (const m of CAM_MODES) expect(phrase('camera', m), m).toMatch(ENGLISH);
    expect(phrase('camera', 'cab')).toBe('In the cab');
    expect(phrase('junction', 'left')).toBe('Left!');
    expect(phrase('junction', 'right')).toBe('Right!');
    expect(phrase('junction', 'straight')).toBe('Straight on!');
    expect(phrase('control', 'go')).toBe("Let's go!");
    expect(phrase('control', 'stop')).toBe('Stop!');
    // Horn and sparks speak for themselves: no word for them.
    expect(Object.keys(PHRASEBOOK.control)).toEqual(['go', 'stop']);
    expect(Object.values(PHRASEBOOK).flatMap((g) => Object.values(g))).not.toContain('Toot toot!');
  });

  it('has the station and travel words', () => {
    // The door prompts at a station and what a tap on the door button does.
    expect(PHRASEBOOK.station).toEqual({
      openDoors: 'Open the doors!',
      doorsOpening: 'Doors opening',
      closeDoors: 'Close the doors!',
      doorsClosing: 'Doors closing',
    });
    expect(Object.values(PHRASEBOOK.travel)).toEqual(['Tunnel!', 'Bridge!']);
  });

  it('every phrase is short, English and non-empty', () => {
    for (const [group, words] of Object.entries(PHRASEBOOK))
      for (const [item, text] of Object.entries(words)) {
        expect(text, `${group}.${item}`).toMatch(ENGLISH);
        // Three words, four with a name of two ("To the North Pole!", "Find the polar bear!").
        expect(text.split(' ').length, `${group}.${item}`).toBeLessThanOrEqual(4);
      }
  });

  it('names what jumps out of a present and lets Santa say his "Ho ho ho!"', () => {
    for (const toy of SURPRISES) expect(phrase('toy', toy), toy).toBe(phrase('sticker', toy));
    expect(phrase('santa', 'hohoho')).toBe('Ho ho ho!');
    expect(phrase('world', 'christmas')).toBe('Merry Christmas!');
    expect(phrase('dest', 'christmas')).toBe('To the North Pole!');
    expect(phrase('train', 'steam-christmas')).toBe('Christmas train');
  });

  it('returns null for an unknown event instead of a wrong word', () => {
    expect(phrase('train', 'rocket')).toBeNull();
    expect(phrase('train', 'toString')).toBeNull();
  });

  it('the buttons speak in groups; station prompts and the rest keep their own rules', () => {
    for (const g of ['control', 'camera', 'train', 'junction'] as const) expect(buttonGroup(g)).toBe(g);
    for (const g of ['station', 'world', 'travel', 'tap'] as const) expect(buttonGroup(g)).toBeUndefined();
  });
});
