/*
 * Friends from the favourite world who ride along to see another world
 * (core/lure.ts). Each is the world's own animal (or snowman) from the
 * scenery, about a traveller's size, with a little backpack in the
 * traveller's bag colour: the child can tell it is off on a trip.
 */
import type { Group } from 'three';
import type { FriendKind } from '../core/lure';
import type { TravellerLook } from '../core/passengers';
import type { GeoBuilder } from './kit';
import * as P from './props';
import { reindeer } from './xmasProps';

interface Shape {
  /** Scale of the scenery model to about a traveller's size. */
  s: number;
  build: (b: GeoBuilder) => void;
  /** The backpack (in the model's own units): its middle and size. */
  bag: { x: number; y: number; w: number; h: number; d: number };
}

const SHAPES: Record<FriendKind, Shape> = {
  sheep: { s: 1, build: P.sheep, bag: { x: -0.25, y: 1.72, w: 0.5, h: 0.42, d: 0.6 } },
  snowman: { s: 0.5, build: P.snowman, bag: { x: -0.82, y: 2.25, w: 0.5, h: 0.9, d: 0.8 } },
  crab: { s: 2, build: P.crab, bag: { x: -0.1, y: 0.62, w: 0.36, h: 0.26, d: 0.4 } },
  dog: {
    s: 1.5,
    build: (b) => P.stationItem(b, b, 'dog'),
    bag: { x: -0.2, y: 0.62, w: 0.3, h: 0.34, d: 0.4 },
  },
  camel: { s: 0.55, build: P.camel, bag: { x: -0.95, y: 1.95, w: 0.4, h: 0.6, d: 0.95 } },
  monkey: { s: 0.82, build: P.monkey, bag: { x: -0.48, y: 1.0, w: 0.32, h: 0.6, d: 0.5 } },
  cat: {
    s: 1.7,
    build: (b) => P.stationItem(b, b, 'cat'),
    bag: { x: -0.08, y: 0.55, w: 0.28, h: 0.2, d: 0.34 },
  },
  duck: { s: 1.6, build: (b) => P.duck(b), bag: { x: -0.25, y: 0.78, w: 0.36, h: 0.3, d: 0.44 } },
  reindeer: { s: 0.7, build: reindeer, bag: { x: -0.4, y: 1.75, w: 0.6, h: 0.45, d: 0.9 } },
};

/** A friend facing +x (like a traveller), standing at the origin. */
export function makeFriend(look: TravellerLook & { friend: FriendKind }): Group {
  const shape = SHAPES[look.friend];
  return P.makeObject((b) =>
    P.placed(b, { x: 0, z: 0, s: shape.s }, (bb) => {
      shape.build(bb);
      const { x, y, w, h, d } = shape.bag;
      bb.box(w, h, d, look.bag, { x, y });
      // A flap on top and the straps over the shoulders.
      bb.box(w * 1.05, h * 0.25, d * 1.02, look.hat, { x, y: y + h * 0.42 });
      for (const z of [-1, 1])
        bb.box(w * 0.5, h * 0.18, d * 0.12, look.bag, { x: x + w * 0.6, y, z: (z * d) / 3 });
    }),
  );
}
