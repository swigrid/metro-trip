/**
 * Our own train designs. Colours nod to the three Prague metro lines
 * (green, yellow, red) without copying any real vehicle or logo.
 */
export type NoseShape = 'round' | 'wedge' | 'flat' | 'bullet';

export interface TrainSet {
  id: string;
  body: number;
  /** Front mask / lower body colour. */
  accent: number;
  stripe: number;
  roof: number;
  doors: number;
  skirt: number;
  nose: NoseShape;
  cars: number;
}

export const TRAIN_SETS: readonly TrainSet[] = [
  {
    id: 'green',
    body: 0xeef1f4,
    accent: 0x1f9d55,
    stripe: 0x1f9d55,
    roof: 0xc8cfd7,
    doors: 0x1f9d55,
    skirt: 0x2c3545,
    nose: 'round',
    cars: 3,
  },
  {
    id: 'yellow',
    body: 0xc9ced6,
    accent: 0xf6c218,
    stripe: 0xf6c218,
    roof: 0x9aa3ad,
    doors: 0xf6c218,
    skirt: 0x2c3545,
    nose: 'wedge',
    cars: 3,
  },
  {
    id: 'red',
    body: 0xd7362c,
    accent: 0xf7f7f2,
    stripe: 0xf7f7f2,
    roof: 0xb7bec6,
    doors: 0xf7f7f2,
    skirt: 0x30333a,
    nose: 'bullet',
    cars: 3,
  },
  {
    id: 'blue',
    body: 0x2459a8,
    accent: 0xf2e4c4,
    stripe: 0xf2e4c4,
    roof: 0x8f99a6,
    doors: 0xf2e4c4,
    skirt: 0x23262d,
    nose: 'flat',
    cars: 4,
  },
];

export const TRAIN_IDS = TRAIN_SETS.map((t) => t.id);

export const trainSet = (id: string): TrainSet => TRAIN_SETS.find((t) => t.id === id) ?? TRAIN_SETS[0]!;
