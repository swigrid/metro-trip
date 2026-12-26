import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { buildTrain } from '../src/render/detailTrains';
import { RAIL_TOP } from '../src/render/trackView';
import type { TrainBase, TrainTrack } from '../src/render/train';
import { ALL_SETS } from '../src/render/trainSets';
import { PREVIEW_SETS } from '../src/ukazka/sets';
import { collect, floating, overlaps } from './geometryAudit';

const TRACK: TrainTrack = {
  pointAt: (s, out = new Vector3()) => out.set(s, 0, 0),
  wireAt: (s, out) => out.set(s, RAIL_TOP + 5.1, 0),
  hasWire: () => true,
};

/**
 * The train standing on a straight track, seen from close by (its near look, inside shown) or from
 * far away (its far look), with its doors shut or open.
 */
function standing(id: string, o: { far?: boolean; doors?: number } = {}): TrainBase {
  const set = ALL_SETS.find((s) => s.id === id)!;
  const t = buildTrain(set, true);
  const cam = (t as unknown as { cam?: Vector3 }).cam;
  const frames = o.doors ? 40 : 3;
  for (let i = 0; i < frames; i++) {
    t.update({
      track: TRACK,
      // Centred on the origin (plane offsets stay small and exact).
      sFront: t.length / 2,
      dt: 1 / 30,
      time: i / 30,
      speed: 0,
      doors: o.doors ?? 0,
      doorSide: 1,
      night: 0,
      tunnel: 0,
    });
    const mid = t.cars[Math.floor(t.cars.length / 2)]!.group.position;
    cam?.copy(mid).add(o.far ? new Vector3(0, 60, 80) : new Vector3(0, 2, 6));
  }
  return t;
}

describe('the detailed trains have no flaws in their geometry', () => {
  const poses = [
    { name: 'close by', far: false, doors: 0, air: true },
    { name: 'doors open', far: false, doors: 1, air: false },
    { name: 'far away', far: true, doors: 0, air: true },
  ];
  for (const p of PREVIEW_SETS)
    for (const pose of poses) {
      it(`${p.id}, ${pose.name}: no faces of different colours over each other in one plane${pose.air ? ', no parts in the air' : ''}`, () => {
        const t = standing(p.id, pose);
        const { tris, parts } = collect(t.group);
        expect(tris.length).toBeGreaterThan(500);
        const flicker = overlaps(tris);
        const xs = t.cars.map((c) => c.group.position.x);
        const y0 = t.cars[0]!.group.position.y;
        const carOf = (x: number) =>
          xs.reduce((bi, cx, i) => (Math.abs(cx - x) < Math.abs(xs[bi]! - x) ? i : bi), 0);
        // (Open doors step out from the body on their runners: they may stand off it.)
        const air = pose.air ? floating(tris, parts, carOf) : [];
        if (flicker.length || air.length) {
          // Where, in the car's own coordinates (x along the car from its middle).
          const local = (a: [number, number, number]) => {
            const k = carOf(a[0]);
            return `car${k} x${(a[0] - xs[k]!).toFixed(3)} y${(a[1] - y0).toFixed(3)} z${a[2].toFixed(3)}`;
          };
          const lines = [
            ...flicker.map(
              (f) => `flicker ${f.where.join('/')} ${f.paints.join('/')} ${local(f.at)} area ${f.area}`,
            ),
            ...air.map((f) => `air ${f.where} ${local(f.at)} size ${f.size.join('x')} tris ${f.tris}`),
          ];
          console.warn(
            `${p.id} (${pose.name}): ${flicker.length} flicker, ${air.length} air\n${lines.join('\n')}`,
          );
        }
        expect(flicker, `${p.id}: faces in one plane`).toEqual([]);
        expect(air, `${p.id}: parts in the air`).toEqual([]);
        t.dispose();
      }, 120000);
    }
});
