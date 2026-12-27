import { describe, expect, it, vi } from 'vitest';
import { MeshBasicMaterial, type Mesh } from 'three';
import type { StickerId } from '../src/core/album';
import { DECAL_GEO } from '../src/render/decals';
import { buildTrain } from '../src/render/detailTrains';
import { ALL_SETS, stickerSlots } from '../src/render/trainSets';
import { detailedIcon, trainSidePicture } from '../src/ui/trainArt';

// (The stickers' pictures need a canvas; here a plain material stands in.)
vi.mock('../src/render/decals', async (load) => ({
  ...(await load<Record<string, unknown>>()),
  decalMaterial: () => new MeshBasicMaterial(),
}));

const STICKERS: StickerId[] = ['cow', 'duck', 'tractor', 'sheep'];

describe('the pictures of the detailed trains', () => {
  it('draw every train, with no letters', () => {
    for (const t of ALL_SETS) {
      const icon = detailedIcon(t);
      expect(icon.startsWith('<svg'), t.id).toBe(true);
      expect(icon, t.id).not.toMatch(/<text/);
      const pic = trainSidePicture(t, STICKERS).svg;
      expect(pic, t.id).not.toMatch(/<text/);
    }
  });

  it('give every drawing its own clip id (the same train is on the page more than once)', () => {
    const ids: string[] = [];
    for (let k = 0; k < 3; k++)
      for (const t of ALL_SETS) {
        const icon = detailedIcon(t);
        const own = [...icon.matchAll(/<clipPath id="([^"]+)"/g)].map((m) => m[1]!);
        // Its clip-path points at its own clip.
        for (const m of icon.matchAll(/clip-path="url\(#([^)]+)\)"/g)) expect(own, t.id).toContain(m[1]);
        ids.push(...own);
      }
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // One train per test, built once (a detailed train takes a while to build on a slow machine).
  for (const t of ALL_SETS)
    it(`${t.id}: put the stickers on the same cars and places as the model`, () => {
      const model = buildTrain(t, true);
      const withDoors = model.cars.filter((c) => c.doors);
      for (let n = 1; n <= STICKERS.length; n++) {
        const ids = STICKERS.slice(0, n);
        const slots = stickerSlots(t, n);
        expect(slots.length, t.id).toBe(n);
        // The model: the stickers (both sides) on the cars with doors, at the slots' places.
        model.putStickers(ids);
        const found: { car: number; x: number }[] = [];
        withDoors.forEach((c, k) =>
          c.group.children.forEach((o) => {
            const m = o as Mesh;
            if (m.isMesh && m.geometry === DECAL_GEO && m.position.z > 0)
              found.push({ car: k, x: Math.round(m.position.x * 100) / 100 });
          }),
        );
        const want = slots.map((s) => ({ car: s.car, x: Math.round(s.x * 100) / 100 }));
        const key = (a: { car: number; x: number }) => `${a.car}:${a.x}`;
        expect(found.map(key).sort(), `${t.id} ${n}`).toEqual(want.map(key).sort());
        // Off again for the next count.
        for (const c of model.cars)
          for (const o of [...c.group.children]) if ((o as Mesh).geometry === DECAL_GEO) c.group.remove(o);
        // The picture: the stickers left to right in the same order as along the train from its front.
        const spots = trainSidePicture(t, ids).spots;
        expect(spots.length, t.id).toBe(n);
        const along = slots.map((s, i) => ({ i, d: s.car * 10 - s.x }));
        const byModel = [...along].sort((a, b) => a.d - b.d).map((a) => a.i);
        const byPicture = spots
          .map((s, i) => ({ i, x: s.x }))
          .sort((a, b) => a.x - b.x)
          .map((a) => a.i);
        expect(byPicture, `${t.id} ${n}`).toEqual(byModel);
        // No two stickers cover each other on the picture.
        for (let a = 0; a < spots.length; a++)
          for (let b = a + 1; b < spots.length; b++) {
            const p = spots[a]!;
            const q = spots[b]!;
            const apart = p.x + p.w <= q.x + 0.004 || q.x + q.w <= p.x + 0.004;
            expect(apart, `${t.id} ${n}: stickers ${a} and ${b}`).toBe(true);
          }
      }
      model.dispose();
    });
});
