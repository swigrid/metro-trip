/**
 * Our own train designs: four metro trains whose colours nod to the Prague
 * metro lines (green, yellow, red) and four old-fashioned steam trains, there
 * from the start, and nine special trains a full album page unlocks in the
 * depot (see core/album.ts), the last the Christmas express every train turns
 * into in the Christmas world. None of them copies a real vehicle, livery or logo.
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

/**
 * Extras of a special electric train: an old tram (clerestory roof, one round
 * lamp), a snowplough (plough blade, amber beacon), a night train (stars,
 * windows always lit) and a rainbow train (every car its own colour).
 */
export type MetroStyle = 'tram' | 'plough' | 'night' | 'rainbow';

export interface MetroSet extends SetBase {
  kind: 'metro';
  style?: MetroStyle;
  /** Body colour of each car (the rainbow train); otherwise every car is `body`. */
  carBodies?: readonly number[];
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
  /** A band of this colour along the coaches' windows (the seaside train). */
  coachBand?: number;
  /**
   * The Christmas express (our own design): a big black engine with a large
   * head lamp and a bell, a long row of coaches with their windows always
   * lit and a string of lights along the roofs, plenty of steam.
   */
  express?: boolean;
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

/**
 * The Christmas express every train turns into in the Christmas world (our
 * own design, no film's train: no lettering, own colours): a big black
 * engine, a tender and five night-blue coaches with warm lit windows.
 */
export const EXPRESS: SteamSet = {
  id: 'steam-christmas',
  kind: 'steam',
  express: true,
  boiler: 0x1c1d22,
  smokebox: 0x34373f,
  cab: 0x1c1d22,
  roof: 0x2a2c33,
  trim: 0xc8ced6,
  wheels: 0xb5302a,
  coach: 0x24477e,
  coachLower: 0x14284a,
  coachRoof: 0x9aa3ad,
  chimney: 'stack',
  tender: true,
  cowcatcher: true,
  drivers: 2,
  cars: 7,
  // A deep, long chime whistle: "whoo... whoooo".
  horn: {
    kind: 'whistle',
    tone: 0.55,
    blasts: [
      { at: 0, len: 0.45, notes: [311, 392, 466] },
      { at: 0.6, len: 1.3, notes: [311, 392, 466] },
    ],
  },
};

/** Special trains, unlocked one by one by full album pages (see core/album.ts PAGE_TRAIN). */
export const SPECIAL_SETS: readonly TrainSet[] = [
  {
    id: 'tram',
    kind: 'metro',
    style: 'tram',
    body: 0xc8362d,
    accent: 0xf4e6c4,
    stripe: 0xf4e6c4,
    roof: 0x5b4a3a,
    doors: 0x8a2a22,
    skirt: 0x2b2b2e,
    nose: 'round',
    cars: 2,
    // A bright two-stroke "ding-ding" like a tram's bell.
    horn: {
      kind: 'horn',
      tone: 3200,
      blasts: [
        { at: 0, len: 0.16, notes: [1047, 1319] },
        { at: 0.28, len: 0.3, notes: [1047, 1319] },
      ],
    },
  },
  {
    id: 'plough',
    kind: 'metro',
    style: 'plough',
    body: 0xf28c28,
    accent: 0x26282e,
    stripe: 0xffd23f,
    roof: 0x6b7480,
    doors: 0x26282e,
    skirt: 0x26282e,
    nose: 'flat',
    cars: 3,
    // Deep, strong single note: the plough clears the way.
    horn: { kind: 'horn', tone: 1200, blasts: [{ at: 0, len: 1.1, notes: [233, 294] }] },
  },
  {
    id: 'steam-seaside',
    kind: 'steam',
    boiler: 0x2bb3c0,
    smokebox: 0x26272b,
    cab: 0x2bb3c0,
    roof: 0xf7f7f2,
    trim: 0xf7f7f2,
    wheels: 0xe0453a,
    coach: 0xf7f7f2,
    coachLower: 0x2bb3c0,
    coachRoof: 0xe0453a,
    coachBand: 0xe0453a,
    chimney: 'balloon',
    tender: false,
    cowcatcher: false,
    drivers: 3,
    cars: 4,
    // Cheerful rising "toot-toot".
    horn: {
      kind: 'whistle',
      tone: 0.3,
      blasts: [
        { at: 0, len: 0.3, notes: [659, 831] },
        { at: 0.4, len: 0.6, notes: [784, 988] },
      ],
    },
  },
  {
    id: 'night',
    kind: 'metro',
    style: 'night',
    body: 0x1d2a5a,
    accent: 0xf2c94c,
    stripe: 0xf2c94c,
    roof: 0x2c3566,
    doors: 0x2c3566,
    skirt: 0x15182a,
    nose: 'bullet',
    cars: 4,
    // Soft, low chord: not to wake anybody.
    horn: { kind: 'horn', tone: 1000, blasts: [{ at: 0, len: 1.0, notes: [262, 330, 392] }] },
  },
  {
    id: 'steam-gold',
    kind: 'steam',
    boiler: 0xd4a537,
    smokebox: 0x3a2a1a,
    cab: 0x8a3b26,
    roof: 0x3a2a1a,
    trim: 0xfff1c0,
    wheels: 0x8a3b26,
    coach: 0xe8cf8a,
    coachLower: 0x8a3b26,
    coachRoof: 0x5e3a20,
    chimney: 'bell',
    tender: true,
    cowcatcher: true,
    drivers: 2,
    cars: 4,
    horn: { kind: 'whistle', tone: 0.4, blasts: [{ at: 0, len: 1.2, notes: [523, 659, 784] }] },
  },
  {
    id: 'steam-jungle',
    kind: 'steam',
    boiler: 0x2f7a35,
    smokebox: 0x2b2b2e,
    cab: 0x7a5236,
    roof: 0x2f7a35,
    trim: 0xf2c230,
    wheels: 0xf2c230,
    coach: 0xb5d16a,
    coachLower: 0x7a5236,
    coachRoof: 0x2f7a35,
    chimney: 'stack',
    tender: true,
    cowcatcher: true,
    drivers: 3,
    cars: 4,
    horn: {
      kind: 'whistle',
      tone: 0.5,
      blasts: [
        { at: 0, len: 0.25, notes: [392, 494] },
        { at: 0.32, len: 0.25, notes: [392, 494] },
        { at: 0.64, len: 0.6, notes: [440, 554] },
      ],
    },
  },
  {
    id: 'steam-harbour',
    kind: 'steam',
    boiler: 0x23395b,
    smokebox: 0x1a1d24,
    cab: 0x23395b,
    roof: 0xd8342b,
    trim: 0xd8342b,
    wheels: 0xd8342b,
    coach: 0xf7f7f2,
    coachLower: 0x23395b,
    coachRoof: 0xd8342b,
    chimney: 'capped',
    tender: true,
    cowcatcher: false,
    drivers: 2,
    cars: 4,
    // A deep ship-like hoot.
    horn: { kind: 'whistle', tone: 0.6, blasts: [{ at: 0, len: 1.4, notes: [196, 247] }] },
  },
  {
    id: 'rainbow',
    kind: 'metro',
    style: 'rainbow',
    body: 0xe8453c,
    carBodies: [0xe8453c, 0xf39c12, 0xf6c218, 0x2ea84f, 0x2e86de],
    accent: 0xffffff,
    stripe: 0xffffff,
    roof: 0xdfe4ea,
    doors: 0xffffff,
    skirt: 0x2c3545,
    nose: 'round',
    cars: 5,
    // A happy run up the scale.
    horn: {
      kind: 'horn',
      tone: 2400,
      blasts: [
        { at: 0, len: 0.16, notes: [523] },
        { at: 0.18, len: 0.16, notes: [659] },
        { at: 0.36, len: 0.45, notes: [784] },
      ],
    },
  },
  EXPRESS,
];

/** Every train: those there from the start, then the special ones. */
export const ALL_SETS: readonly TrainSet[] = [...TRAIN_SETS, ...SPECIAL_SETS];

/** The trains there from the start (they also come the other way). */
export const TRAIN_IDS = TRAIN_SETS.map((t) => t.id);
export const SPECIAL_IDS = SPECIAL_SETS.map((t) => t.id);
export const ALL_TRAIN_IDS = ALL_SETS.map((t) => t.id);

export const trainSet = (id: string): TrainSet => ALL_SETS.find((t) => t.id === id) ?? TRAIN_SETS[0]!;

/**
 * A train in the colours the child painted it in the workshop: the body (a
 * metro's body, a steam train's boiler, cab and coaches) and the stripe (a
 * metro's stripes, doors and front mask, a steam train's trim and lower panels).
 */
export function paintedSet(set: TrainSet, body: number | null, stripe: number | null): TrainSet {
  if (body === null && stripe === null) return set;
  if (set.kind === 'metro') {
    const out: MetroSet = { ...set };
    if (body !== null) {
      out.body = body;
      delete out.carBodies;
    }
    if (stripe !== null) out.stripe = out.accent = out.doors = stripe;
    return out;
  }
  const out: SteamSet = { ...set };
  if (body !== null) out.boiler = out.cab = out.coach = body;
  if (stripe !== null) out.trim = out.coachLower = stripe;
  return out;
}

/**
 * Where the stickers go on the detailed trains, the same on the model and on
 * the workshop's picture: sticker `i` on car-with-doors `car` (0 = the first;
 * a steam train's coaches), `x` metres along it from its middle (+ towards the
 * front). One sticker per car first, in the middle; when there are more
 * stickers than cars, a car takes a second one (a metro in an end bay, a
 * coach to either side of its middle).
 */
export function stickerSlots(set: TrainSet, count: number): { car: number; x: number }[] {
  const cars = set.kind === 'metro' ? set.cars : set.cars - 1 - (set.tender ? 1 : 0);
  if (cars < 1) return [];
  const per = Array.from({ length: cars }, () => 0);
  for (let i = 0; i < count; i++) per[i % cars]!++;
  const out: { car: number; x: number }[] = [];
  for (let i = 0; i < count; i++) {
    const car = i % cars;
    const nth = Math.floor(i / cars);
    let x = 0;
    if (per[car]! > 1) {
      if (set.kind === 'metro') x = nth === 0 ? 0 : car === cars - 1 && cars > 1 ? 2.5 : -2.5;
      else x = nth === 0 ? 1.2 : -1.2;
    }
    out.push({ car, x });
  }
  return out;
}
