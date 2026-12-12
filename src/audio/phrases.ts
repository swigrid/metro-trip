/*
 * Every English word the game says, in one place. Each game event has a key
 * (`group.item`, e.g. `tap.cow`), so a phrase can be reworded here or later
 * replaced by a recording stored under the same key.
 */
import type { CamMode } from '../render/cameraRig';
import type { TapKind } from '../render/tappables';
import type { WorldId } from '../core/types';
import type { SeekKind, StickerId } from '../core/album';
import type { PaintColor, StationItem } from '../core/workshop';
import type { MomentId } from '../core/scenic';

/** The train sets the child can pick (by train set id). */
const TRAIN: Record<string, string> = {
  green: 'Green train',
  yellow: 'Yellow train',
  red: 'Red train',
  blue: 'Blue train',
  'steam-green': 'Green steam train',
  'steam-red': 'Red steam train',
  'steam-blue': 'Blue steam train',
  'steam-black': 'Black steam train',
  // Special trains, unlocked by stickers in the album.
  tram: 'Old tram',
  plough: 'Snowplough',
  'steam-seaside': 'Seaside train',
  night: 'Night train',
  'steam-gold': 'Golden train',
  'steam-jungle': 'Jungle train',
  'steam-harbour': 'Harbour train',
  rainbow: 'Rainbow train',
  'steam-christmas': 'Christmas train',
};

/** Said when the train rolls into another world. */
const WORLD: Record<WorldId, string> = {
  meadow: 'Meadow and river',
  mountains: 'Mountains and snow',
  sea: 'Sea and beach',
  city: 'City at night',
  desert: 'Desert',
  jungle: 'Jungle',
  harbor: 'Harbour',
  rainbow: 'Rainbow',
  christmas: 'Merry Christmas!',
};

/**
 * Where a traveller wants to go, said when they get on and when the child
 * taps their badge: the place in the world's picture (a parent says the same
 * in Slovak: "ujo ide do hôr", "k moru", "na farmu").
 */
const DEST: Record<WorldId, string> = {
  meadow: 'To the farm!',
  mountains: 'To the mountains!',
  sea: 'To the sea!',
  city: 'To the city!',
  desert: 'To the desert!',
  jungle: 'To the jungle!',
  harbor: 'To the harbour!',
  rainbow: 'To the rainbow!',
  christmas: 'To the North Pole!',
};

/** A tap on the seek-and-find's cloud: what to look for. */
const FIND: Record<SeekKind, string> = {
  tractor: 'Find the tractor!',
  eagle: 'Find the eagle!',
  dolphin: 'Find the dolphin!',
  helicopter: 'Find the helicopter!',
  jeep: 'Find the jeep!',
  elephant: 'Find the elephant!',
  seaplane: 'Find the seaplane!',
  butterfly: 'Find the butterfly!',
  polarBear: 'Find the polar bear!',
};

/**
 * Every thing a child can tap. The train itself answers with its horn only:
 * effects that speak for themselves (horn, sparks) get no word. A train
 * coming the other way sounds its horn and is then named like the child's
 * own trains (TRAIN above).
 */
const TAP: Record<Exclude<TapKind, 'train' | 'oncoming' | 'present'>, string> = {
  cow: 'A cow',
  duck: 'A duck',
  sheep: 'A sheep',
  windmill: 'A windmill',
  balloon: 'A balloon',
  snowman: 'A snowman',
  chalet: 'A cabin',
  deer: 'A deer',
  boat: 'A boat',
  lighthouse: 'A lighthouse',
  seagull: 'A seagull',
  crab: 'A crab',
  house: 'A house',
  car: 'A car',
  fireworks: 'Fireworks!',
  camel: 'A camel',
  cactus: 'A cactus',
  pyramid: 'A pyramid',
  parrot: 'A parrot',
  monkey: 'A monkey',
  frog: 'A frog',
  umbrella: 'An umbrella',
  crane: 'A crane',
  ship: 'A ship',
  tug: 'A tugboat',
  // Passengers on the platform wave back.
  person: 'Hello!',
  tree: 'A tree',
  cloud: 'A cloud',
  // Only when tapped: a train riding over a crossing says nothing.
  crossing: 'Level crossing',
  // A light signal shows green after a tap (in the driver mode a red one lets the train go).
  signal: 'Green light!',
  // The seek-and-find: things that come along the line now and then.
  tractor: 'A tractor',
  eagle: 'An eagle',
  dolphin: 'A dolphin',
  helicopter: 'A helicopter',
  jeep: 'A jeep',
  elephant: 'An elephant',
  seaplane: 'A seaplane',
  butterfly: 'A butterfly',
  // What grows in the favourite world.
  sledge: 'A sledge',
  snowBlower: 'A snow blower',
  kite: 'A kite',
  rabbit: 'A rabbit',
  surfer: 'Surfing!',
  whale: 'A whale',
  bigWheel: 'A big wheel',
  airship: 'An airship',
  waterfall: 'A waterfall',
  // The Christmas world. A present says what jumped out of it (see TOY), Santa's sleigh "Ho ho ho!" first.
  sleigh: 'A sleigh',
  polarBear: 'A polar bear',
  reindeer: 'A reindeer',
  elf: 'An elf',
  gingerbread: 'A gingerbread house',
  workshop: "Santa's workshop",
  xmasTree: 'A Christmas tree',
  skater: 'Skating!',
  gingerbreadMan: 'A gingerbread man',
  viaduct: 'Viaduct!',
  falls: 'Waterfall!',
  mountain: 'A mountain',
  skyscraper: 'A skyscraper',
  puddle: 'A puddle',
  liftBridge: 'Bridge!',
};

/**
 * The big moments of the worlds (core/scenic.ts): the word said once while
 * its film shot runs, the thing it is built round.
 */
/** The rainbow's word, as on its sticker ("Rainbow" alone is the rain world's name). */
const STICKER_RAINBOW = 'A rainbow';

const SCENIC: Record<MomentId, string> = {
  valley: TAP.viaduct,
  loop: 'Round and round!',
  cliff: 'Lighthouse!',
  river: 'Bridge!',
  canyon: 'A canyon',
  falls: TAP.falls,
  lift: TAP.ship,
  arch: STICKER_RAINBOW,
};

/** What jumps out of a present when the child unwraps it (the toys of the Christmas album page). */
const TOY = {
  teddy: 'A teddy bear',
  ball: 'A ball',
  toyTrain: 'A toy train',
  jackInBox: 'A jack-in-the-box',
} as const;

/**
 * Santa's sleigh: he calls "Ho ho ho!" (a deeper voice, see voice.json), and
 * after a tap the narrator names one of these in turn.
 */
const SANTA = {
  hohoho: 'Ho ho ho!',
  santa: 'Santa Claus!',
  reindeer: 'Reindeer!',
  presents: 'Lots of presents!',
} as const;

/** The driver mode: the train stops at a red signal, or before a junction, and waits for the child. */
const DRIVER = {
  redLight: 'Red light!',
  leftOrRight: 'Left or right?',
} as const;

/** Album stickers: the word said when a sticker lands in the album and when it is tapped there. */
const STICKER: Record<StickerId, string> = {
  cow: TAP.cow,
  sheep: TAP.sheep,
  duck: TAP.duck,
  windmill: TAP.windmill,
  snowman: TAP.snowman,
  chalet: TAP.chalet,
  deer: TAP.deer,
  fir: TAP.tree,
  lighthouse: TAP.lighthouse,
  boat: TAP.boat,
  crab: TAP.crab,
  seagull: TAP.seagull,
  house: TAP.house,
  car: TAP.car,
  fireworks: TAP.fireworks,
  crossing: TAP.crossing,
  camel: TAP.camel,
  cactus: TAP.cactus,
  pyramid: TAP.pyramid,
  palm: 'A palm tree',
  monkey: TAP.monkey,
  parrot: TAP.parrot,
  frog: TAP.frog,
  flower: 'A flower',
  ship: TAP.ship,
  tug: TAP.tug,
  crane: TAP.crane,
  container: 'A container',
  rainbow: 'A rainbow',
  umbrella: TAP.umbrella,
  cloud: TAP.cloud,
  balloon: TAP.balloon,
  tractor: TAP.tractor,
  eagle: TAP.eagle,
  dolphin: TAP.dolphin,
  helicopter: TAP.helicopter,
  jeep: TAP.jeep,
  elephant: TAP.elephant,
  seaplane: TAP.seaplane,
  butterfly: TAP.butterfly,
  teddy: TOY.teddy,
  ball: TOY.ball,
  toyTrain: TOY.toyTrain,
  jackInBox: TOY.jackInBox,
  polarBear: TAP.polarBear,
};

/** The workshop: the colours to paint a train or a roof with, said when picked. */
const COLOUR: Record<PaintColor, string> = {
  red: 'Red',
  orange: 'Orange',
  yellow: 'Yellow',
  green: 'Green',
  blue: 'Blue',
  purple: 'Purple',
  pink: 'Pink',
  white: 'White',
  black: 'Black',
  brown: 'Brown',
};

/** The workshop: the things to put on one's own station. */
const ITEM: Record<StationItem, string> = {
  bench: 'A bench',
  flowers: 'Flowers',
  lamp: 'A lamp',
  tree: 'A tree',
  cat: 'A cat',
  dog: 'A dog',
};

/** The end of the day: the train goes to sleep in the depot. */
const NIGHT = {
  goodNight: 'Good night!',
} as const;

/** A traveller who got to their world waves and gives the child a sticker. */
const PASSENGER = {
  thanks: 'Thank you!',
  /** A friend from the favourite world got to the world it wanted to see (lure.ts). */
  hooray: 'Hooray!',
} as const;

const CAMERA: Record<CamMode, string> = {
  chase: 'Behind the train',
  side: 'Side view',
  cab: 'In the cab',
  bird: 'From above',
};

/** Junction buttons, by the way the chosen track goes. */
const JUNCTION: Record<'left' | 'right' | 'straight', string> = {
  left: 'Left!',
  right: 'Right!',
  straight: 'Straight on!',
};

const CONTROL = {
  go: "Let's go!",
  stop: 'Stop!',
} as const;

/**
 * At a station the train waits for the child: a prompt when a door button
 * appears (and now and then again), and the words for what the tap does.
 */
const STATION = {
  openDoors: 'Open the doors!',
  doorsOpening: 'Doors opening',
  closeDoors: 'Close the doors!',
  doorsClosing: 'Doors closing',
} as const;

/** Said only now and then while riding, so they do not get tiring. */
const TRAVEL = {
  tunnel: 'Tunnel!',
  bridge: 'Bridge!',
} as const;

export const PHRASEBOOK = {
  train: TRAIN,
  world: WORLD,
  dest: DEST,
  find: FIND,
  tap: TAP,
  camera: CAMERA,
  junction: JUNCTION,
  control: CONTROL,
  station: STATION,
  travel: TRAVEL,
  sticker: STICKER,
  passenger: PASSENGER,
  driver: DRIVER,
  colour: COLOUR,
  item: ITEM,
  night: NIGHT,
  toy: TOY,
  santa: SANTA,
  scenic: SCENIC,
} as const;

type Book = typeof PHRASEBOOK;
export type PhraseGroup = keyof Book;
export type PhraseItem<G extends PhraseGroup> = keyof Book[G] & string;
export type TravelWord = PhraseItem<'travel'>;

/**
 * Words of buttons a child taps again and again (stop and go, cameras, train
 * sets, junction). Each of these groups speaks once and then stays quiet a
 * moment (see `Narrator`); station prompts, worlds, travel words and tapped
 * things keep their own rules.
 */
const BUTTON_GROUPS: ReadonlySet<PhraseGroup> = new Set<PhraseGroup>([
  'control',
  'camera',
  'train',
  'junction',
]);

/** The Narrator's button group of a phrase group, or `undefined` when it has none. */
export const buttonGroup = (group: PhraseGroup): PhraseGroup | undefined =>
  BUTTON_GROUPS.has(group) ? group : undefined;

/** The phrase for a game event, or `null` when there is none (an unknown train id). */
export function phrase<G extends PhraseGroup>(group: G, item: PhraseItem<G>): string | null {
  const words = PHRASEBOOK[group] as Readonly<Record<string, string>>;
  return Object.hasOwn(words, item) ? words[item]! : null;
}

/**
 * File name (without extension) of the recorded clip of a phrase, in
 * `src/audio/voice/`: "Let's go!" becomes "lets-go".
 */
export const clipName = (text: string): string =>
  text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Every phrase the game can say, each once (`scripts/generate-voice.mjs` records them). */
export function allPhrases(): string[] {
  const out = new Set<string>();
  for (const words of Object.values(PHRASEBOOK) as Readonly<Record<string, string>>[])
    for (const text of Object.values(words)) out.add(text);
  return [...out];
}
