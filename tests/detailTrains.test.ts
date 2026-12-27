import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { buildTrain, DETAILED_STEAM } from '../src/render/detailTrains';
import { DetailedMetro } from '../src/render/metroDetail';
import { SteamTrain } from '../src/render/steamTrain';
import { RAIL_TOP } from '../src/render/trackView';
import type { TrainBase, TrainTrack, TrainUpdate } from '../src/render/train';
import { ALL_SETS } from '../src/render/trainSets';
import { PREVIEW_SETS } from '../src/ukazka/sets';

/** A straight track along x under a wire. */
const TRACK: TrainTrack = {
  pointAt: (s, out = new Vector3()) => out.set(s, 0, 0),
  wireAt: (s, out) => out.set(s, RAIL_TOP + 5.1, 0),
  hasWire: () => true,
};

function ride(t: TrainBase, frames: number, doors = 0): void {
  for (let i = 0; i < frames; i++) {
    const u: TrainUpdate = {
      track: TRACK,
      sFront: 40 + i * 0.2,
      dt: 1 / 30,
      time: i / 30,
      speed: doors ? 0 : 6,
      doors,
      doorSide: 1,
      night: 0,
      tunnel: 0,
    };
    t.update(u);
  }
}

describe('the detailed trains of the design preview', () => {
  it('cover every electric train and the steam pattern', () => {
    for (const p of PREVIEW_SETS) {
      const set = ALL_SETS.find((s) => s.id === p.id)!;
      expect(set, p.id).toBeTruthy();
      const t = buildTrain(set, true);
      expect(t instanceof DetailedMetro || DETAILED_STEAM.includes(set.id), p.id).toBe(true);
      t.dispose();
    }
  });

  it('keep what the game relies on: length, doors, pantographs, the camera door frame', () => {
    for (const p of PREVIEW_SETS) {
      const set = ALL_SETS.find((s) => s.id === p.id)!;
      const today = buildTrain(set, false);
      const fresh = buildTrain(set, true);
      expect(fresh.length, p.id).toBe(today.length);
      expect(fresh.cars.length, p.id).toBe(today.cars.length);
      expect(fresh.doorS(100), p.id).toEqual(today.doorS(100));
      expect(fresh.doorFrame, p.id).toEqual(today.doorFrame);
      expect(fresh.electric, p.id).toBe(today.electric);
      expect(fresh.pantographCount, p.id).toBe(today.pantographCount);
      expect(fresh.cars.filter((c) => c.doors).length, p.id).toBe(today.cars.filter((c) => c.doors).length);
      today.dispose();
      fresh.dispose();
    }
  });

  it('ride, open and close their doors, raise the pantographs to the wire, smoke, wear stickers', () => {
    for (const p of PREVIEW_SETS) {
      const set = ALL_SETS.find((s) => s.id === p.id)!;
      const t = buildTrain(set, true);
      ride(t, 40);
      if (t instanceof DetailedMetro) expect(t.pantographsUp, p.id).toBe(true);
      if (t instanceof SteamTrain) expect(t.smoke.alive, p.id).toBeGreaterThan(0);
      // Sparks fly where a pantograph meets the wire: right above the head.
      for (let i = 0; i < t.pantographCount; i++) {
        const c = t.contactPoint(i, TRACK, 48);
        expect(c.y, p.id).toBeCloseTo(RAIL_TOP + 5.1, 3);
      }
      ride(t, 10, 1);
      ride(t, 10, 0);
      expect(() => t.putStickers(['cow', 'snowman'])).not.toThrow();
      t.flashLights();
      expect(t.flashing).toBe(true);
      t.dispose();
    }
  });
});
