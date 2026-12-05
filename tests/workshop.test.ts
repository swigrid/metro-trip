import { describe, expect, it } from 'vitest';
import { phrase } from '../src/audio/phrases';
import { duskEnv, DUSK_MAX } from '../src/core/dusk';
import { parseSave, SaveStore, type KeyValueStore } from '../src/core/save';
import { WORLDS } from '../src/core/worlds';
import {
  DEFAULT_STATION,
  isMyStationPiece,
  PAINT_COLORS,
  paintTrain,
  parsePaint,
  parseStation,
  peelOff,
  placeItem,
  removeItem,
  STATION_ITEMS,
  STATION_SLOTS,
  stationBuilt,
  stickOn,
  TRAIN_STICKERS,
} from '../src/core/workshop';
import { paintedSet, trainSet, type MetroSet, type SteamSet } from '../src/render/trainSets';

const memory = (): KeyValueStore => {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
};
const TRAINS = ['green', 'yellow', 'steam-red'];

describe('the workshop: painting a train and its stickers', () => {
  it('paints the body and the stripe, each on its own', () => {
    let p = paintTrain(undefined, 'body', 'red');
    expect(p).toEqual({ body: 'red', stickers: [] });
    p = paintTrain(p, 'stripe', 'yellow');
    p = paintTrain(p, 'body', 'blue');
    expect(p).toEqual({ body: 'blue', stripe: 'yellow', stickers: [] });
  });

  it('takes at most four stickers; a fifth pushes the oldest off; a tap peels one off', () => {
    let p = stickOn(undefined, 'cow');
    for (const id of ['duck', 'crab', 'monkey'] as const) p = stickOn(p, id);
    expect(p.stickers).toEqual(['cow', 'duck', 'crab', 'monkey']);
    p = stickOn(p, 'tractor');
    expect(p.stickers).toHaveLength(TRAIN_STICKERS);
    expect(p.stickers).toEqual(['duck', 'crab', 'monkey', 'tractor']);
    p = peelOff(p, 1);
    expect(p.stickers).toEqual(['duck', 'monkey', 'tractor']);
  });

  it("a painted metro and steam train ride in the child's colours", () => {
    const metro = paintedSet(trainSet('rainbow'), 0xff0000, 0x00ff00) as MetroSet;
    expect(metro.body).toBe(0xff0000);
    expect(metro.carBodies).toBeUndefined();
    expect([metro.stripe, metro.accent, metro.doors]).toEqual([0x00ff00, 0x00ff00, 0x00ff00]);
    const steam = paintedSet(trainSet('steam-red'), 0x123456, null) as SteamSet;
    expect([steam.boiler, steam.cab, steam.coach]).toEqual([0x123456, 0x123456, 0x123456]);
    expect(steam.trim).toBe((trainSet('steam-red') as SteamSet).trim);
    // Unpainted: the very same set.
    expect(paintedSet(trainSet('green'), null, null)).toBe(trainSet('green'));
  });

  it('every colour and every platform thing has its English word', () => {
    for (const c of PAINT_COLORS) expect(phrase('colour', c), c).toMatch(/^[A-Z][a-z]+$/);
    for (const it of STATION_ITEMS) expect(phrase('item', it), it).toBeTruthy();
    expect(phrase('night', 'goodNight')).toBe('Good night!');
  });
});

describe("the workshop: the child's own station", () => {
  it('takes things in its places, the oldest going when it is full, and a tap takes one away', () => {
    let st = DEFAULT_STATION;
    expect(stationBuilt(st)).toBe(false);
    for (const it of ['bench', 'flowers', 'lamp', 'tree', 'cat', 'dog', 'cat'] as const)
      st = placeItem(st, it);
    expect(st.items).toHaveLength(STATION_SLOTS);
    expect(st.items[0]).toBe('flowers');
    st = removeItem(st, 0);
    expect(st.items[0]).toBe('lamp');
    expect(stationBuilt(st)).toBe(true);
  });

  it('turns up at about every third station', () => {
    let own = 0;
    for (let seed = 0; seed < 3000; seed++) if (isMyStationPiece(seed)) own++;
    expect(own / 3000).toBeCloseTo(1 / 3, 1);
  });
});

describe('the workshop: saving', () => {
  it('keeps the paint and the station across a restart, and forgets them when starting over', () => {
    const mem = memory();
    const a = new SaveStore(mem, 'meadow', TRAINS);
    a.setPaint('green', stickOn(paintTrain(undefined, 'body', 'pink'), 'cow'));
    a.setStation(placeItem({ roof: 'arch', color: 'blue', items: [] }, 'cat'));
    const b = new SaveStore(mem, 'meadow', TRAINS);
    expect(b.data.paint.green).toEqual({ body: 'pink', stickers: ['cow'] });
    expect(b.data.station).toEqual({ roof: 'arch', color: 'blue', items: ['cat'] });
    b.setPaint('green', undefined);
    expect(new SaveStore(mem, 'meadow', TRAINS).data.paint).toEqual({});
    b.setPaint('yellow', paintTrain(undefined, 'stripe', 'red'));
    b.resetProgress('meadow');
    expect(b.data.paint).toEqual({});
    expect(b.data.station).toBeNull();
  });

  it('a save from before the workshop loads without paint or station; rubbish is ignored', () => {
    const old = parseSave(JSON.stringify({ version: 2, trainId: 'green' }), 'meadow', TRAINS);
    expect(old.paint).toEqual({});
    expect(old.station).toBeNull();
    expect(old.settings.features.workshop).toBe(true);
    const bad = parseSave(
      JSON.stringify({
        paint: {
          green: {
            body: 'gold',
            stripe: 'red',
            stickers: ['cow', 'unicorn', 'duck', 'crab', 'monkey', 'frog'],
          },
          rocket: { body: 'red' },
        },
        station: { roof: 'tower', color: 'red', items: ['cat', 'dragon', 'bench'] },
      }),
      'meadow',
      TRAINS,
    );
    expect(bad.paint).toEqual({ green: { stripe: 'red', stickers: ['duck', 'crab', 'monkey', 'frog'] } });
    expect(bad.station).toEqual({ roof: 'peak', color: 'red', items: ['cat', 'bench'] });
    expect(parsePaint(null)).toBeNull();
    expect(parseStation('x')).toBeNull();
  });
});

describe('the end of the day', () => {
  it('dusk darkens any world step by step towards the night and keeps its weather', () => {
    const snow = WORLDS.mountains.env;
    expect(duskEnv(snow, 0)).toEqual(snow);
    const half = duskEnv(snow, 0.5);
    const full = duskEnv(snow, 1);
    expect(half.sunIntensity).toBeLessThan(snow.sunIntensity);
    expect(full.sunIntensity).toBeLessThan(half.sunIntensity);
    expect(full.night).toBeCloseTo(DUSK_MAX, 5);
    expect(full.snow).toBe(snow.snow);
    // The sky goes dark blue.
    expect(full.skyTop.b).toBeGreaterThan(full.skyTop.r);
    expect(full.skyTop.r + full.skyTop.g + full.skyTop.b).toBeLessThan(
      snow.skyTop.r + snow.skyTop.g + snow.skyTop.b,
    );
  });
});
