/**
 * Our own train designs: four metro trains whose colours nod to the Prague
 * metro lines (green, yellow, red) and four old-fashioned steam trains. None
 * of them copies a real vehicle, livery or logo.
 */
export type NoseShape = 'round' | 'wedge' | 'flat' | 'bullet';
export type ChimneyShape = 'stack' | 'balloon' | 'capped' | 'bell';

/** One blast of a horn or whistle: when it starts, how long it sounds and its notes (Hz). */
export interface Blast {
  at: number;
  len: number;
  notes: readonly number[];
}

/**
 * How a train sounds its horn, synthesised in Web Audio. Metro trains have an
 * electric two-tone horn, steam trains a steam whistle; every set its own.
 */
export interface HornSound {
  kind: 'horn' | 'whistle';
  blasts: readonly Blast[];
  /** Horn: brightness of the reed (filter Hz). Whistle: how breathy it is (0..1). */
  tone: number;
}

interface SetBase {
  id: string;
  cars: number;
  horn: HornSound;
}

export interface MetroSet extends SetBase {
  kind: 'metro';
  body: number;
  /** Front mask / lower body colour. */
  accent: number;
  stripe: number;
  roof: number;
  doors: number;
  skirt: number;
  nose: NoseShape;
}

export interface SteamSet extends SetBase {
  kind: 'steam';
  boiler: number;
  smokebox: number;
  cab: number;
  roof: number;
  /** Bands, dome and lining. */
  trim: number;
  wheels: number;
  coach: number;
  /** Lower panels of the coaches. */
  coachLower: number;
  coachRoof: number;
  chimney: ChimneyShape;
  /** A separate coal tender (otherwise a tank engine). */
  tender: boolean;
  cowcatcher: boolean;
  /** Driving wheels per side: two big ones with a leading bogie, or three smaller ones. */
  drivers: 2 | 3;
}

export type TrainSet = MetroSet | SteamSet;

export const TRAIN_SETS: readonly TrainSet[] = [
  {
    id: 'green',
    kind: 'metro',
    body: 0xeef1f4,
    accent: 0x1f9d55,
    stripe: 0x1f9d55,
    roof: 0xc8cfd7,
    doors: 0x1f9d55,
    skirt: 0x2c3545,
    nose: 'round',
    cars: 3,
    // Steady major third.
    horn: { kind: 'horn', tone: 1900, blasts: [{ at: 0, len: 0.8, notes: [349, 440] }] },
  },
  {
    id: 'yellow',
    kind: 'metro',
    body: 0xc9ced6,
    accent: 0xf6c218,
    stripe: 0xf6c218,
    roof: 0x9aa3ad,
    doors: 0xf6c218,
    skirt: 0x2c3545,
    nose: 'wedge',
    cars: 3,
    // High-low "ta-tu".
    horn: {
      kind: 'horn',
      tone: 2300,
      blasts: [
        { at: 0, len: 0.34, notes: [494] },
        { at: 0.36, len: 0.55, notes: [392] },
      ],
    },
  },
  {
    id: 'red',
    kind: 'metro',
    body: 0xd7362c,
    accent: 0xf7f7f2,
    stripe: 0xf7f7f2,
    roof: 0xb7bec6,
    doors: 0xf7f7f2,
    skirt: 0x30333a,
    nose: 'bullet',
    cars: 3,
    // Deep minor third.
    horn: { kind: 'horn', tone: 1400, blasts: [{ at: 0, len: 0.95, notes: [277, 330] }] },
  },
  {
    id: 'blue',
    kind: 'metro',
    body: 0x2459a8,
    accent: 0xf2e4c4,
    stripe: 0xf2e4c4,
    roof: 0x8f99a6,
    doors: 0xf2e4c4,
    skirt: 0x23262d,
    nose: 'flat',
    cars: 4,
    // Two short toots.
    horn: {
      kind: 'horn',
      tone: 2100,
      blasts: [
        { at: 0, len: 0.24, notes: [415, 523] },
        { at: 0.32, len: 0.6, notes: [415, 523] },
      ],
    },
  },
  {
    id: 'steam-green',
    kind: 'steam',
    boiler: 0x1f6b3a,
    smokebox: 0x26272b,
    cab: 0x1f6b3a,
    roof: 0x26272b,
    trim: 0xd4a537,
    wheels: 0xc0392b,
    coach: 0xf1e6c8,
    coachLower: 0x1f6b3a,
    coachRoof: 0x5a5f66,
    chimney: 'stack',
    tender: true,
    cowcatcher: false,
    drivers: 3,
    cars: 4,
    // Bright three-chime whistle, one long blast.
    horn: { kind: 'whistle', tone: 0.35, blasts: [{ at: 0, len: 1.3, notes: [440, 554, 659] }] },
  },
  {
    id: 'steam-red',
    kind: 'steam',
    boiler: 0xc63a2e,
    smokebox: 0x2b2b2e,
    cab: 0x9a6a3c,
    roof: 0x2b2b2e,
    trim: 0xf2c230,
    wheels: 0xf2c230,
    coach: 0xd9a441,
    coachLower: 0x8a2a1f,
    coachRoof: 0x6a3a2a,
    chimney: 'balloon',
    tender: true,
    cowcatcher: true,
    drivers: 2,
    cars: 4,
    // Deep, hooting two-chime whistle: short and long.
    horn: {
      kind: 'whistle',
      tone: 0.55,
      blasts: [
        { at: 0, len: 0.4, notes: [294, 370] },
        { at: 0.52, len: 1.0, notes: [294, 370] },
      ],
    },
  },
  {
    id: 'steam-blue',
    kind: 'steam',
    boiler: 0x2f6db5,
    smokebox: 0x24262b,
    cab: 0x2f6db5,
    roof: 0x24262b,
    trim: 0xe8e2d0,
    wheels: 0xd63a2e,
    coach: 0x8fc1e8,
    coachLower: 0x2f6db5,
    coachRoof: 0x4a5260,
    chimney: 'capped',
    tender: false,
    cowcatcher: false,
    drivers: 3,
    cars: 4,
    // Little tank engine: shrill single-note "peep-peep-peeep".
    horn: {
      kind: 'whistle',
      tone: 0.25,
      blasts: [
        { at: 0, len: 0.2, notes: [988] },
        { at: 0.28, len: 0.2, notes: [988] },
        { at: 0.56, len: 0.5, notes: [988] },
      ],
    },
  },
  {
    id: 'steam-black',
    kind: 'steam',
    boiler: 0x2a2c31,
    smokebox: 0x151619,
    cab: 0x2a2c31,
    roof: 0x151619,
    trim: 0xc9302c,
    wheels: 0xc9302c,
    coach: 0x8a5a33,
    coachLower: 0x5e3a20,
    coachRoof: 0x3a3d44,
    chimney: 'bell',
    tender: true,
    cowcatcher: false,
    drivers: 2,
    cars: 5,
    // Mellow minor chord with a rising "scoop".
    horn: { kind: 'whistle', tone: 0.45, blasts: [{ at: 0, len: 1.1, notes: [587, 698, 880] }] },
  },
];

export const TRAIN_IDS = TRAIN_SETS.map((t) => t.id);

export const trainSet = (id: string): TrainSet => TRAIN_SETS.find((t) => t.id === id) ?? TRAIN_SETS[0]!;
