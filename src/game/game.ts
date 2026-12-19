import type { Color, Object3D } from 'three';
import {
  BackSide,
  Box3,
  BufferGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Frustum,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Sphere,
  Timer,
  Vector3,
  WebGLRenderer,
} from 'three';
import { AudioEngine } from '../audio/audio';
import { buttonGroup, phrase, type PhraseGroup, type PhraseItem, type TravelWord } from '../audio/phrases';
import { Narrator, Occasional, type SayOptions } from '../audio/speech';
import { CLIPS, ClipVoice } from '../audio/voice';
import { sectionInsulators } from '../core/catenary';
import { APPROACH_M, SHOT_AFTER_M, SHOT_AHEAD_M, type CrossingTrain } from '../core/crossing';
import { fieldPoints, worldAt, type FieldPoint, type FieldSource } from '../core/groundField';
import {
  frontS,
  ModelPool,
  oncomingLine,
  OncomingPlanner,
  OncomingTraffic,
  tailS,
  type Oncoming,
  type TrafficEvent,
} from '../core/oncoming';
import { inRange, type Piece } from '../core/path';
import { JUNCTION_SHOW, Route, type Branch, type RemoveReason } from '../core/route';
import { SaveStore, type Features, type Quality, type RideMode } from '../core/save';
import {
  ALL_STICKERS,
  isStickerId,
  PAGE_TRAIN,
  SEEK,
  stickerFor,
  stickerWorld,
  trainPage,
  travellerStickers,
  type SeekKind,
  type StickerId,
} from '../core/album';
import { SeekPlanner } from '../core/seek';
import {
  DEFAULT_STATION,
  PAINT,
  paintTrain,
  peelOff,
  stationBuilt,
  stickOn,
  type MyStation,
} from '../core/workshop';
import { Workshop } from '../ui/workshop';
import { LANE_M, SEEK_MOTION, SEEK_ROOM, SeekView } from '../render/seekThings';
import { Passengers, travellerLook, type Rider, type TravellerLook } from '../core/passengers';
import {
  favouriteWorld,
  FRIEND,
  FRIEND_CHANCE,
  friendDest,
  friendHome,
  grownThings,
  growth,
  pullWeight,
} from '../core/lure';
import { Rng } from '../core/rng';
import { PlaySession } from '../core/session';
import { TrainSim, type Gate, type SimEvent } from '../core/trainSim';
import { WorldTransition } from '../core/transition';
import type { WorldId } from '../core/types';
import { ENABLED_WORLDS, START_WORLD } from '../core/worlds';
import { duskEnv } from '../core/dusk';
import {
  CAM_MODES,
  CameraRig,
  focusDoors,
  type CamMode,
  type DoorFocus,
  type SeekFocus,
} from '../render/cameraRig';
import { nextInDirection, type PadAction, type PadKind } from '../input/gamepad';
import { PadInput } from '../input/padInput';
import { FocusNav, type NavDir } from '../ui/focusNav';
import { PadHints } from '../ui/padHints';
import { ModePicker } from '../ui/modePicker';
import type { BigPrompt } from '../ui/hud';
import { CarFleet } from '../render/cars';
import type { CrossingFocus, CrossingView } from '../render/crossingView';
import { screenFrame } from '../render/framing';
import { GroundField } from '../render/groundField';
import { makeGroundTexture, MAT, MAT_TIME } from '../render/materials';
import { lighthouseBeamMaterial } from '../render/decor';
import { PieceView, pieceFits } from '../render/pieceView';
import { fadeTemplates } from '../render/fade';
import { SiteMap } from '../core/site';
import { boundsOf, outOfSight, Recycler, type Leftover } from '../render/recycler';
import { Sky } from '../render/sky';
import { Sparks } from '../render/sparks';
import { TapRegistry, type TapKind, type Tappable } from '../render/tappables';
import {
  routeTrack,
  secondTrack,
  TrainModel,
  trainLength,
  type TrainBase,
  type TrainLook,
  type TrainTrack,
} from '../render/train';
import { SteamTrain } from '../render/steamTrain';
import type { SignalView } from '../render/signalView';
import { ALL_SETS, paintedSet, TRAIN_IDS, TRAIN_SETS, trainSet } from '../render/trainSets';
import { Weather } from '../render/weather';
import { Fx } from '../render/fx';
import { JunctionView } from '../render/junctionView';
import { PLATFORM_Y } from '../render/structures';
import { Hud, type JunctionChoice, type JunctionSide } from '../ui/hud';
import { ParentMenu, type ParentState } from '../ui/parentMenu';
import { SleepOverlay } from '../ui/sleepOverlay';
import { iconFor, TrainPicker } from '../ui/trainPicker';
import { Album } from '../ui/album';
import { RewardsUi } from '../ui/rewards';
import { STICKER_ART } from '../ui/stickers';
import { RecordingStore } from '../audio/recordings';
import { MUSIC_BOX } from '../audio/carols';
import { hasWire, supportPositions } from '../core/catenary';
import {
  DROP_PRESENTS,
  ELVES_FIRST_S,
  ELVES_GAP_S,
  Every,
  MAX_PRESENTS,
  SHOWER_PRESENTS,
  SLEIGH_FIRST_S,
  SLEIGH_GAP_S,
  surpriseFor,
  type Surprise,
} from '../core/christmas';
import { reachable, WORLDS } from '../core/worlds';
import { worldShown } from '../core/save';
import { outward, SECOND_SIDE } from '../core/doubleTrack';
import { PLATFORM_BACK_M } from '../render/structures';
import { EXPRESS } from '../render/trainSets';
import { xmasSamples, XMAS_TRAIN_S } from '../render/xmasDecor';
import { ElfRace, Present, Sleigh, Swirl, Trail, type Frame } from '../render/xmasShow';
import { Film, FILM_S, type FilmCue } from '../render/film';
import { HOLE_MAT, cutGround } from '../render/terrain';
import { momentSamples, WATERFALL_MAT } from '../render/scenic/common';
import type { MomentId } from '../core/scenic';
import '../render/real/worlds';
import { REAL_ON } from '../render/real/flags';
import { LAND, RealWorld } from '../render/real';
import { AHEAD_OWNER, aheadSegments } from '../render/real/field';
import { isReal } from '../render/real/flags';

export interface GameOptions {
  /** Low-cost rendering for automated tests. */
  e2e?: boolean;
  seed?: number;
  /** Start in another world (debugging and screenshots). */
  world?: WorldId;
  /** Start right away in this mode, without the start screen (tests, debugging). */
  mode?: RideMode;
  /** Flat land and no big moments (the e2e tests' seeds were written for that line). */
  flat?: boolean;
}

const GROUND_TILE = 30;
/** The ground plane: its size and grid (cells of 15 m, so a 30 m step lands vertices on vertices). */
const GROUND_SIZE = 900;
const GROUND_CELLS = 60;
/**
 * Milliseconds per frame spent building new track and scenery. Every slice
 * is small, so even on an older iPad a junction never costs a frame.
 */
const BUILD_BUDGET_MS = 3;
/** The camera's tunnel view starts this far before the portal and ends this far behind the last car (metres). */
const TUNNEL_SHOT_AHEAD = 20;
const TUNNEL_SHOT_BEHIND = 12;
/** Seconds a newly shown piece takes to claim its land for its world. */
const LAND_FADE_S = 2.5;
/** The parent's recorded announcement for a station is loaded this far before it (metres). */
const STATION_PREFETCH_M = 150;
/** The door button shows a moment after the chime, once the camera has turned to the doors. */
const DOOR_BUTTON_AFTER_S = 0.15;
/**
 * When the play time is over and nobody taps the door button even after this
 * many reminders, the metro goes to sleep right at the station (it never moves
 * on its own there, and an abandoned iPad must not stay awake all night).
 */
const SLEEP_AT_STATION_REMINDERS = 2;
/** Tunnel, bridge and spark words: each gets a chance at most once per this many seconds... */
const TRAVEL_COOLDOWN_S = 60;
const TRAVEL_CHANCE = 0.4;
/** ...and only after this many seconds without any other word. */
const TRAVEL_QUIET_S = 12;
/** Trains coming the other way: no spot light of their own (lights cost every material), halos instead. */
const ONCOMING_LOOK: TrainLook = { headlight: false, halos: true };
/** The trains there from the start that are steam trains (they come the other way in the Christmas world). */
const STEAM_IDS = TRAIN_SETS.filter((t) => t.kind === 'steam').map((t) => t.id);
/** Built models of trains coming the other way, kept for the next ones: one of every set. */
const ONCOMING_POOL = TRAIN_SETS.length;
/** The model of the next train coming the other way is built this many seconds before it is due. */
const ONCOMING_PREPARE_S = 12;
/** Sparks of a train coming the other way are heard only this close (metres). */
const ONCOMING_SPARK_HEARD_M = 35;
/** The bubble with a traveller's destination floats this high over their feet (metres). */
const BUBBLE_UP = 2.75;
/** The traveller waits this far out from the door and this far beside it (metres), not in the way. */
const TRAVELLER_OUT = 1.3;
const TRAVELLER_ASIDE = 0.95;
/** A sticker leaves a waving traveller's hand at this height (metres). */
const HAND_UP = 2.2;
/** The end of the day: dusk falls over this long on the way home (seconds). */
const DUSK_S = 25;
/** Asleep in the depot: the train's lights go out, then the hall's, "Good night!", the night sky (seconds). */
const TRAIN_OFF_S = 2;
const HALL_OFF_S = 3.4;
const GOOD_NIGHT_S = 4.6;
const SLEEP_SKY_S = 6.5;
/** The night sky covers everything by then: drawing stops (seconds). */
const SLEEP_DRAW_S = 13;
/** The driver mode: the front of the train stops this far before a red signal and before a junction (metres). */
const SIGNAL_STOP_M = 9;
const JUNCTION_STOP_M = 16;
/** The camera keeps a red signal in the picture from this far before it (metres). */
const SIGNAL_SHOT_M = 60;
/** The controller's focus on a thing in the scene fades after this long without a press (seconds). */
const THING_FOCUS_S = 6;
/** The seek-and-find: a finger shows how to tap the thing once it has been in sight this long (s)... */
const SEEK_HAND_S = 3;
/** ...sparkles round it this often (s)... */
const SEEK_SPARKLE_S = 1.3;
/**
 * ...and the camera brings it into the picture from this far ahead (metres)
 * until it is this far behind the train's tail, or this long after it was found (s).
 */
const SEEK_SHOT_AHEAD = 85;
const SEEK_SHOT_BEHIND = 6;
const SEEK_SHOT_AFTER_S = 1.6;
/** The thing comes no nearer than this to a level crossing, so the two shots never meet (metres). */
const SEEK_CROSSING_M = 130;
/** Things farther than this from the camera are not offered to the controller's focus (metres). */
const THING_FOCUS_FAR = 110;
/** A crossing's bell is heard in full up to this far from the camera, and fades out by `BELL_FAR` (metres). */
const BELL_NEAR = 30;
const BELL_FAR = 120;
/** The change into the Christmas express (or back): how long, and when the trains swap behind the sparkle. */
const CHANGE_S = 2.8;
const CHANGE_SWAP_S = 1.05;
/** The train changes this far past where the overhead wire ends (its pantograph has folded down). */
const CHANGE_PAST_WIRE_M = 5;
/** Sleigh bells are heard as far as this from the camera (metres). */
const SLEIGH_HEARD_M = 150;

const tmpV = new Vector3();
const tmpM = new Matrix4();
const rgb = (c: { r: number; g: number; b: number }, out: Color) => out.setRGB(c.r, c.g, c.b, 'srgb');

interface DebugState {
  s: number;
  speed: number;
  world: WorldId;
  junctionsPassed: number;
  junctionVisible: boolean;
  choice: Branch;
  held: boolean;
  phase: string;
  fps: number;
  pixelRatio: number;
  drawCalls: number;
  triangles: number;
  pieces: number;
  tappables: number;
  menuOpen: boolean;
  session: string;
  train: string;
  electric: boolean;
  /** Smoke and steam puffs in the air. */
  smoke: number;
  horns: number;
  /** The English phrase said last and how many recorded clips are loaded. */
  said: string;
  /** The Narrator's own clock (seconds): its pauses are counted in game frames. */
  voiceClock: number;
  voiceClips: number;
  fov: number;
  /** The camera could fit the train, the track ahead and the junction. */
  shotFits: boolean;
  /** The view the child picked and the one on screen (`doors` at a station). */
  cam: CamMode;
  view: string;
  /** The door button on screen ('open', 'close' or null), how far the doors are open (0..1). */
  doorPrompt: string | null;
  doors: number;
  reminders: number;
  /** Passengers at the current station are all in (or out). */
  boarded: boolean;
  /** Switches in the scene: the one ahead and those passed but still in sight. */
  junctions: number;
  /** Track and switches the train has left that wait until they are out of sight. */
  leftovers: number;
  /** How far sky, fog, light and weather have blended into the current world (0..1). */
  blend: number;
  /** Whose land lies 120 m behind the train and 80 m ahead of it (the ground field). */
  landBehind: WorldId | null;
  landAhead: WorldId | null;
  /** Fastest the camera moved relative to the train since the last reset (m/s): a jump would be a burst. */
  camRate: number;
  /** Slowest frame (JavaScript time, ms) and slowest slice of building track (ms) since the last reset. */
  maxFrameMs: number;
  maxStepMs: number;
  maxCommitMs: number;
  /** Trains coming the other way: where they are, how far from ours, whether they greeted and flash now. */
  oncoming: {
    id: number;
    set: string;
    s: number;
    dist: number;
    speed: number;
    greeted: boolean;
    flashing: boolean;
    /** Times it flashed its lights since it appeared, and the brightest its lamp halos glowed (0..1). */
    flashes: number;
    peakGlow: number;
  }[];
  /** Horns of trains coming the other way: sounded (counted by the game) and actually played (sound on). */
  otherHorns: number;
  otherHornsPlayed: number;
  greetings: number;
  answers: number;
  /** Seconds until the next train coming the other way is due. */
  oncomingDue: number;
  /** Level crossings in the scene: their state, and the cars on their road. */
  crossings: {
    piece: number;
    kind: string;
    road: string;
    /** Route distance of the crossing. */
    s: number;
    phase: string;
    /** How far the barriers are down (0..1) and which lamp is lit (0, 1 or null). */
    barrier: number;
    lamp: number | null;
    /** Trains holding the crossing, times it has warned. */
    trains: number;
    warnings: number;
    cars: number;
    /** Cars standing at the stop line or queueing behind it, and cars on the tracks. */
    waiting: number;
    onTracks: number;
    /** Cars that drove over the tracks so far. */
    crossed: number;
  }[];
  /** Strokes of crossing bells rung near the camera, and actually played (sound on). */
  bells: number;
  bellsPlayed: number;
  /** Times the camera turned to a level crossing. */
  crossingShots: number;
  /** Cars drawn at crossings. */
  cars: number;
  /** Travellers riding along (where they want to go), and the bubble over one waiting on the platform. */
  riders: { id: number; dest: WorldId; friend: string | null; gift: string | null }[];
  bubble: WorldId | null;
  /** Luring into other worlds (lure.ts): the gap shown in the bubble, stations per world, the favourite... */
  bubbleGap: string | null;
  worldStations: Partial<Record<WorldId, number>>;
  favourite: WorldId | null;
  /** ...worlds peeking out behind the junction buttons, who waits at the next station, happy friends... */
  peeking: WorldId[];
  waitingAhead: string | null;
  friendsHappy: number;
  /** ...and what has grown in the scene (kinds, each once). */
  grown: string[];
  /** Stickers in the album, special trains unlocked, and what the album and the depot show. */
  stickers: string[];
  trainsUnlocked: string[];
  newTrains: string[];
  albumOpen: boolean;
  albumPage: WorldId;
  depotOpen: boolean;
  /** Stickers given and trains unlocked since the start (celebrations). */
  stickersGiven: number;
  celebrations: number;
  /** The parent's switches. */
  features: Features;
  /** How far ahead the train's front stops at the next station (metres), if one is planned. */
  stationAhead: number | null;
  /** The mode, the start screen, the gate the train waits at and the next one (driver mode). */
  mode: RideMode;
  modePicker: boolean;
  gate: string | null;
  gateHints: number;
  nextGate: { kind: string; ahead: number } | null;
  /** Light signals in the scene and what they show. */
  signals: { piece: number; s: number; aspect: string }[];
  prompt: string | null;
  /** The seek-and-find thing coming now (and if found), things found, worlds open and stations served. */
  seek: {
    kind: string;
    found: boolean;
    ahead: number;
    onScreen: boolean;
    /** The ring on it, the finger showing how to tap it, the arrow from its cloud. */
    marked: boolean;
    hand: boolean;
    pointing: boolean;
    /** Where it is on screen (CSS pixels). */
    screen: { x: number; y: number };
  } | null;
  seekAsked: number;
  seeksFound: number;
  openWorlds: WorldId[];
  stationsServed: number;
  worldsOpened: number;
  /** The workshop: open, which page, the chosen train's paint, the child's station. */
  workshopOpen: boolean;
  workshopPage: string;
  paint: { body?: string; stripe?: string; stickers: string[] } | null;
  myStation: MyStation | null;
  /** Stations in the scene that are the child's own, and whether the train stands at one. */
  ownStations: number;
  atOwnStation: boolean;
  /** The end of the day: how far dusk has fallen (0..1), seconds asleep in the depot (-1 awake). */
  dusk: number;
  asleepFor: number;
  /** The game controller in use (its kind), the thing its focus is on, presses so far, things tapped. */
  pad: PadKind | null;
  thingFocus: string | null;
  padActions: number;
  tapped: number;
  /** Frames drawn so far (tests wait for the game to have seen an input). */
  frames: number;
  /**
   * The big moments of the worlds (core/scenic.ts): the one whose film runs
   * now, how many films so far, the moments on the route ahead and words said.
   */
  scenic: {
    film: MomentId | null;
    films: number;
    passed: number;
    ahead: { id: MomentId; world: string; s: number; filmS: number }[];
    words: number;
    rumble: number;
    squeal: number;
  };
  /** The Christmas world: the express, the change into it, Santa's sleigh, presents, the elves, carols. */
  xmas: {
    express: boolean;
    change: 'express' | 'own' | null;
    changes: number;
    sleigh: boolean;
    sleighFlights: number;
    sleighLoops: number;
    presents: { landed: boolean; opened: boolean; ahead: number }[];
    presentsOpened: number;
    toys: string[];
    elves: boolean;
    elfRaces: number;
    carols: number;
    bells: number;
    pantographsUp: boolean;
    trainLength: number;
    /** The film shot along the express: running now (always the whole of it), how many so far, taps during them. */
    film: 'full' | null;
    films: number;
    filmTaps: number;
  };
}

/** A switch or a piece the train has left, waiting until it is out of sight. */
type Left = Leftover & { view?: PieceView };

/** A train coming the other way as it is drawn. */
interface OncomingView {
  train: Oncoming;
  model: TrainBase;
  track: TrainTrack;
  tap: Tappable;
  nextSpark: number;
}

function localStorageOrNull(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export class Game {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(56, 16 / 10, 0.3, 1200);
  private readonly rig: CameraRig;
  private readonly hemi = new HemisphereLight(0xffffff, 0x556644, 1.2);
  private readonly sun = new DirectionalLight(0xffffff, 2.4);
  private readonly ground: Mesh;
  private readonly sky: Sky;
  private readonly weather: Weather;
  private readonly sparks: Sparks;
  private readonly fx: Fx;
  private junction: { id: number; s: number; view: JunctionView } | null = null;
  private readonly recycler = new Recycler<Left>();
  /** Pieces the route no longer has but that are still in sight. */
  private readonly leftViews = new Set<PieceView>();
  private readonly groundField = new GroundField();
  private readonly fieldCache = new Map<Piece, { x: number; z: number }[]>();
  private fieldNow: FieldPoint[] = [];
  /** What the ground field was last built from: the pieces, and where the train was. */
  private fieldSig = 0;
  private readonly fieldAt = new Vector3(Infinity, 0, 0);
  /** Live and left-behind pieces, for keeping scenery off every track in sight (rebuilt when they change). */
  private tracks: Piece[] | null = null;
  private readonly camRel = new Vector3();
  /** Fastest the camera moved relative to the train since the last reset (m/s). */
  private camRate = 0;
  private maxFrameMs = 0;
  /** The longest the route took to plan the next junction's branches (ms; performance checks). */
  private maxCommitMs = 0;
  private lookBack = false;
  /** Tests and screenshots: the camera looks at the nearest thing of this kind (see `aimAt`). */
  private inspect: TapKind | null = null;
  private doorSide = 0;
  private readonly audio = new AudioEngine();
  private readonly voice = new ClipVoice(this.audio);
  private readonly narrator = new Narrator(this.voice);
  private readonly travelWords = new Occasional<TravelWord>(TRAVEL_COOLDOWN_S, TRAVEL_CHANCE);
  /** Station whose recorded announcement was loaded last, and whether the train is in a tunnel or on a bridge. */
  private prefetchedStation = -1;
  private inTunnel = false;
  private onBridge = false;
  private sampleWord = 0;
  private readonly taps = new TapRegistry();
  private readonly hud: Hud;
  private readonly save: SaveStore;
  private readonly sim = new TrainSim(0);
  private readonly session: PlaySession;
  private readonly transition = new WorldTransition(START_WORLD);
  private readonly views = new Map<number, PieceView>();
  private route!: Route;
  /** The route as the track our train runs on. */
  private ownTrack!: TrainTrack;
  private train!: TrainBase;
  /** Trains coming the other way on the second track, and their models. */
  private traffic!: OncomingTraffic;
  private readonly oncoming = new Map<number, OncomingView>();
  private readonly oncomingPool = new ModelPool<TrainBase>(ONCOMING_POOL, (m) => m.dispose());
  /** Pieces the train has passed that are still in the scene (a train coming the other way runs on along them). */
  private readonly behind: Piece[] = [];
  /** Every piece whose track is in the scene. */
  private readonly shown = new Set<Piece>();
  private readonly oncomingBox = new Box3();
  private otherHorns = 0;
  /** Every car at every level crossing (instanced). */
  private readonly fleet = new CarFleet();
  /** What stands where on the ground around the line, shared by every piece (see core/site.ts). */
  private readonly site = new SiteMap();
  /** The camera's view this frame: a car comes and goes only outside it (or deep in the fog). */
  private readonly view = new Frustum();
  private readonly viewSphere = new Sphere();
  private fogFar = 300;
  private bells = 0;
  private crossingShots = 0;
  /** The crossing the camera shows now, if any. */
  private crossingShown: CrossingView | null = null;
  private trainTap: Tappable | null = null;
  private readonly timer = new Timer();
  private doors = 0;
  private doorTarget = 0;
  private nextSpark = 3;
  private lastPantoS: number[] = [];
  private time = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private fps = 60;
  private pixelRatio: number;
  private maxPixelRatio: number;
  private readonly picker: TrainPicker;
  private readonly album: Album;
  /** The workshop in the depot, and whether the train's paint changed while it was open. */
  private readonly workshop: Workshop;
  private repaint = false;
  private readonly rewards: RewardsUi;
  /** Travellers with a destination riding along, and the one getting on at this station. */
  private readonly passengers: Passengers;
  private boardingRider: Rider | null = null;
  /** The junction's buttons were showing last frame. */
  private junctionShown = false;
  /** The station whose traveller was offered a ride already (one chance per stop). */
  private offeredAt = -1;
  private readonly rewardRng: Rng;
  private stickersGiven = 0;
  private celebrations = 0;
  /** Train unlocks waiting for their celebration (one at a time). */
  private readonly unlockQueue: string[] = [];
  private celebrating = false;
  private readonly parentMenu: ParentMenu;
  /** A game controller: its input, the drawn hints, the focus in menus and on things in the scene. */
  private readonly pad: PadInput;
  private readonly padHints: PadHints;
  private readonly navs: {
    album: FocusNav;
    depot: FocusNav;
    parent: FocusNav;
    mode: FocusNav;
    workshop: FocusNav;
  };
  private readonly thingRing: HTMLDivElement;
  private thingFocus: Tappable | null = null;
  /** How the train goes (trip or driver), the start screen, and the start the train waits for. */
  private mode: RideMode;
  private readonly modePicker: ModePicker;
  private startGate: Gate | null = null;
  private gateId = 0;
  /** Worlds the route may lead into now (the Route keeps this very array), and those just opened. */
  private readonly openWorlds: WorldId[] = [];
  private readonly freshWorlds: WorldId[] = [];
  /** The seek-and-find: when the next thing comes, and the one coming now. */
  private readonly seekPlanner: SeekPlanner;
  private seekThing: {
    view: SeekView;
    tp: Tappable;
    s: number;
    world: WorldId;
    found: boolean;
    /** Seconds it has been in sight (a finger shows how to tap it after SEEK_HAND_S). */
    sight: number;
    /** When it was found (game time): the camera stays on it a moment longer. */
    foundAt: number;
    /** Seconds to the next sparkle round it. */
    sparkle: number;
  } | null = null;
  private seeksFound = 0;
  /** Taps on the seek-and-find's cloud (what to find, which way). */
  private seekAsked = 0;
  /** Friends who reached the world they wanted to see (lure.ts), and a test's wish for a friend at the next station built. */
  private friendsHappy = 0;
  private friendNext = false;
  private worldsOpened = 0;
  private thingFocusLeft = 0;
  private padActions = 0;
  private tapped = 0;
  private frames = 0;
  private readonly sleepOverlay: SleepOverlay;
  private readonly recordings = new RecordingStore();
  private readonly clips = new Map<number, AudioBuffer>();
  private paused = false;
  /** Until then the horn is still sounding and more presses are ignored (performance.now, ms). */
  private hornUntil = 0;
  private horns = 0;
  private asleepFor = -1;
  /** How far dusk has fallen on the way home at the end of the day (0..1). */
  private dusk = 0;
  private slowFor = 0;
  /**
   * The Christmas world: Santa's sleigh, the presents lying about, the elves'
   * race, the whirl of sparks for the change into the Christmas express, and
   * when each comes next.
   */
  private sleigh!: Sleigh;
  private elves!: ElfRace;
  private swirl!: Swirl;
  private trail!: Trail;
  private readonly presents: Present[] = [];
  private readonly sleighPlan: Every;
  private readonly elvesPlan: Every;
  private readonly musicPlan: Every;
  private readonly xmasRng: Rng;
  private lastToy: Surprise | null = null;
  private readonly toys: string[] = [];
  private santaWord = 0;
  private carolNo = 0;
  private bellsLeft = 0;
  private sparkLeft = 0;
  private sleighFlights = 0;
  private sleighLoops = 0;
  private elfRaces = 0;
  private presentsOpened = 0;
  private xmasBells = 0;
  /** The Christmas express (kept ready), and the child's own train while the express is on the track. */
  private expressModel: TrainBase | null = null;
  private ownTrain: TrainBase | null = null;
  /** The change into the express or back while it lasts, and the view to go back to after it. */
  private change: { to: 'express' | 'own'; t: number; swapped: boolean } | null = null;
  private changes = 0;
  /** The right train is put on the track at once (a new ride, a new day), without the change. */
  private snapTrain = true;
  /**
   * The film shot along the express after every change into it
   * (render/film.ts), with black bars at the top and bottom; taps during it
   * whistle or ring the bell.
   */
  private readonly film = new Film();
  /** The film ran last frame (its cut back to the game's camera is no jump either). */
  private filmWas = false;
  private films = 0;
  private filmTaps = 0;
  /**
   * The big moments of the worlds: the piece whose film runs now, the pieces
   * that already had theirs, the words said once per moment and the film count.
   */
  private momentView: PieceView | null = null;
  private readonly momentFilmed = new Set<number>();
  private readonly momentSaid = new Set<string>();
  private momentFilms = 0;
  private momentWords = 0;
  /** How hollow the rumble of the train on a big viaduct is, and the squeal of its wheels in the loop (0..1). */
  private rumble = 0;
  private squeal = 0;
  private readonly letterbox: HTMLDivElement;
  private readonly filmQ = new Quaternion();
  private readonly rigQ = new Quaternion();
  private readonly rigEye = new Vector3();
  private readonly camRight = new Vector3();
  private readonly opts: GameOptions;
  private running = false;
  /** The realistic land, light and haze of the landscape preview (null in the game's own look). */
  private readonly real: RealWorld | null;
  /** Screenshots: the train stands where it is while everything else (the camera too) goes on. */
  private trainFrozen = false;
  /** The junction's branches the realistic land last guessed the line beyond (see field.ts's Ahead). */
  private realFrontier: unknown = undefined;

  constructor(
    private readonly container: HTMLElement,
    opts: GameOptions = {},
  ) {
    this.opts = opts;
    this.save = new SaveStore(localStorageOrNull(), START_WORLD, TRAIN_IDS);
    this.session = new PlaySession(this.save.data.settings.playMinutes);
    this.mode = opts.mode ?? this.save.data.settings.mode;
    const rewardSeed = (opts.seed ?? Math.floor(Math.random() * 1e9)) ^ 0x51ce7a;
    this.rewardRng = new Rng(rewardSeed);
    this.passengers = new Passengers(new Rng(rewardSeed ^ 0x3a7));
    this.passengers.enabled = this.save.data.settings.features.passengers;
    this.seekPlanner = new SeekPlanner(new Rng(rewardSeed ^ 0x5eec));
    this.xmasRng = new Rng(rewardSeed ^ 0xc4a5);
    this.sleighPlan = new Every(new Rng(rewardSeed ^ 0x51e1), SLEIGH_FIRST_S, SLEIGH_GAP_S);
    this.elvesPlan = new Every(new Rng(rewardSeed ^ 0xe1f5), ELVES_FIRST_S, ELVES_GAP_S);
    this.musicPlan = new Every(new Rng(rewardSeed ^ 0x3a5c), 3, { min: 32, max: 50 });
    this.refreshOpenWorlds();
    this.audio.setVolume(this.save.data.settings.volume);
    this.applyVoice();

    // The stencil buffer cuts valleys out of the ground plane (see terrain.ts).
    this.renderer = new WebGLRenderer({
      antialias: !opts.e2e,
      powerPreference: 'high-performance',
      stencil: true,
    });
    const dpr = window.devicePixelRatio || 1;
    this.maxPixelRatio = this.qualityCap(this.save.data.settings.quality, dpr);
    this.pixelRatio = this.maxPixelRatio;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = !opts.e2e && this.save.data.settings.quality !== 'low';
    this.renderer.shadowMap.type = PCFShadowMap;
    if (REAL_ON) {
      // Film-like light: highlights roll off instead of clipping; the land reaches far.
      this.renderer.toneMapping = NeutralToneMapping;
      this.renderer.toneMappingExposure = 1;
      this.camera.far = 3200;
    }
    container.prepend(this.renderer.domElement);

    this.scene.fog = new Fog(0xc4e6f7, 90, 270);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 });
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;
    if (REAL_ON) {
      this.sun.shadow.mapSize.set(2048, 2048);
      Object.assign(this.sun.shadow.camera, {
        left: -70,
        right: 70,
        top: 70,
        bottom: -70,
        near: 1,
        far: 400,
      });
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.radius = 3;
    }
    this.real = REAL_ON
      ? new RealWorld(this.renderer, this.scene, (x, z, r) => this.site.free(x, z, r))
      : null;

    const tex = makeGroundTexture();
    if (tex) {
      tex.repeat.set(GROUND_SIZE / GROUND_TILE, GROUND_SIZE / GROUND_TILE);
      MAT.ground.map = tex;
    }
    // The land of each world has a border in space: the ground field colours it per vertex.
    this.groundField.apply(MAT.ground);
    cutGround(MAT.ground);
    this.ground = new Mesh(
      new PlaneGeometry(GROUND_SIZE, GROUND_SIZE, GROUND_CELLS, GROUND_CELLS),
      MAT.ground,
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.sky = new Sky(this.scene);
    this.weather = new Weather(this.scene);
    this.scene.add(this.fleet.group);
    this.sparks = new Sparks(this.scene);
    this.fx = new Fx(this.scene);
    this.rig = new CameraRig(this.camera);
    this.sleigh = new Sleigh(this.scene, this.taps);
    this.elves = new ElfRace(this.scene, this.taps);
    this.swirl = new Swirl(this.scene, new Rng(rewardSeed ^ 0x5717));
    this.trail = new Trail(this.scene);

    this.hud = new Hud(container, ENABLED_WORLDS, {
      stop: () => this.onStop(),
      horn: () => this.honk(),
      camera: (m) => this.onCamera(m),
      junction: (side) => this.onJunction(side),
      door: () => this.onDoor(),
      anyTouch: () => this.unlockAudio(),
    });

    this.sleepOverlay = new SleepOverlay(this.hud.root);
    // Black bars at the top and bottom while the film shot runs (under the buttons).
    this.letterbox = document.createElement('div');
    this.letterbox.className = 'letterbox';
    this.letterbox.setAttribute('aria-hidden', 'true');
    this.hud.root.prepend(this.letterbox);
    this.picker = new TrainPicker(
      this.hud.root,
      ALL_SETS,
      this.save.data.trainId,
      trainPage,
      (id) => this.save.hasTrain(id),
      (id) => this.save.data.newTrains.includes(id),
      {
        pick: (id) => this.pickTrain(id),
        workshop: () => this.workshop.open('train'),
        locked: () => {
          this.unlockAudio();
          this.audio.clack();
        },
        opened: () => {
          this.unlockAudio();
          this.save.seenTrains();
          this.album.close();
        },
        closed: () => this.navs.depot.clear(),
      },
    );
    this.workshop = new Workshop(this.hud.root, {
      state: () => {
        const set = trainSet(this.save.data.trainId);
        return {
          base:
            set.kind === 'metro'
              ? { body: set.carBodies?.[0] ?? set.body, stripe: set.stripe, steam: false }
              : { body: set.boiler, stripe: set.coachLower, steam: true },
          paint: this.save.data.paint[set.id],
          have: this.save.data.stickers,
          station: this.save.data.station ?? DEFAULT_STATION,
        };
      },
      paint: (zone, color) => this.setPaint(paintTrain(this.currentPaint, zone, color)),
      stick: (id) => this.setPaint(stickOn(this.currentPaint, id)),
      peel: (i) => this.setPaint(peelOff(this.currentPaint, i)),
      clearTrain: () => this.setPaint(undefined),
      station: (st: MyStation) => this.save.setStation(st),
      clearStation: () => this.save.setStation(null),
      word: (group, id) => {
        if (group === 'colour') this.say('colour', id as never);
        else if (group === 'item') this.say('item', id as never);
        else this.say('sticker', id as never);
      },
      opened: () => {
        this.unlockAudio();
        this.picker.close();
        this.album.close();
      },
      closed: () => {
        this.navs.workshop.clear();
        // The train comes out of the workshop in its new colours.
        if (this.repaint) this.setTrain(this.save.data.trainId);
        this.repaint = false;
      },
    });
    this.picker.setWorkshop(this.save.data.settings.features.workshop);
    // The Christmas express waits in the depot only while the Christmas world is in the game.
    this.picker.hidden = (id) => {
      const w = trainPage(id);
      return !!w && !worldShown(w, this.save.data.settings.features);
    };
    this.album = new Album(
      this.hud.root,
      ENABLED_WORLDS,
      () => ({
        have: this.save.stickers,
        open: (w) => this.openWorlds.includes(w),
        shown: (w) => worldShown(w, this.save.data.settings.features),
        train: (w) => {
          const id = PAGE_TRAIN[w];
          return { icon: iconFor(trainSet(id)), unlocked: this.save.hasTrain(id) };
        },
      }),
      {
        sticker: (id) => this.say('sticker', id),
        train: (w) => {
          const id = PAGE_TRAIN[w];
          if (this.save.hasTrain(id)) this.say('train', id);
        },
        opened: () => {
          this.unlockAudio();
          this.picker.close();
        },
        closed: () => this.navs.album.clear(),
      },
    );
    this.rewards = new RewardsUi(
      this.hud.root,
      (dest) => {
        this.unlockAudio();
        this.say('dest', dest);
      },
      () => this.askSeek(),
    );
    this.parentMenu = new ParentMenu(container, ENABLED_WORLDS, {
      state: () => this.parentState(),
      setPlayMinutes: (m) => {
        this.save.updateSettings({ playMinutes: m });
        this.session.setLimit(m);
      },
      setVolume: (v) => {
        this.save.updateSettings({ volume: v });
        this.audio.setVolume(v);
        this.applyVoice();
      },
      setVoice: (on) => {
        this.save.updateSettings({ voice: on });
        this.applyVoice();
      },
      testVoice: () => this.sayVoiceSample(),
      setQuality: (q) => {
        this.save.updateSettings({ quality: q });
        this.applyQuality(q);
      },
      setFeature: (key, on) => this.setFeature(key, on),
      setMode: (m) => this.setMode(m),
      resetProgress: () => {
        const train = this.save.data.trainId;
        this.save.resetProgress(this.transition.world);
        this.refreshOpenWorlds();
        this.repaint = true;
        this.showWorlds(this.transition.world);
        if (this.save.data.trainId !== train || this.repaint) this.setTrain(this.save.data.trainId);
        this.repaint = false;
        this.picker.select(this.save.data.trainId);
        this.album.refresh();
      },
      newDay: () => this.newDay(),
      saveRecording: (w, blob) => this.recordings.put(w, blob),
      playRecording: async (w) => {
        this.unlockAudio();
        this.narrator.stop();
        const rec = await this.recordings.get(w);
        const buf = rec ? await this.audio.decodeClip(rec.blob) : null;
        if (buf) this.audio.playBuffer(buf);
      },
      deleteRecording: (w) => this.recordings.remove(w),
      opened: () => {
        this.paused = true;
        this.narrator.stop();
      },
      closed: () => {
        this.paused = false;
        this.timer.reset();
        this.navs.parent.clear();
      },
    });

    this.padHints = new PadHints([this.hud.root, container]);
    this.thingRing = document.createElement('div');
    this.thingRing.className = 'thing-focus';
    this.thingRing.hidden = true;
    this.thingRing.innerHTML = '<i></i>';
    this.hud.root.appendChild(this.thingRing);
    this.navs = {
      album: new FocusNav(
        () => [
          ...container.querySelectorAll<HTMLElement>(
            '.album .album-tab, .album-slot, .album-train, .album-close',
          ),
        ],
        () => container.querySelector<HTMLElement>('.album-tab[aria-selected="true"]'),
      ),
      depot: new FocusNav(
        () => [...container.querySelectorAll<HTMLElement>('.depot .pick, .depot .workshop-btn')],
        () => container.querySelector<HTMLElement>('.depot .pick[aria-pressed="true"]'),
      ),
      parent: new FocusNav(() => this.parentMenu.controls()),
      workshop: new FocusNav(
        () => this.workshop.buttons,
        () => this.hud.root.querySelector<HTMLElement>('.ws-colours .ws-colour'),
      ),
      mode: new FocusNav(
        () => this.modePicker.buttons,
        () => this.modePicker.lastButton,
      ),
    };
    this.pad = new PadInput({
      connected: (kind) => this.padConnected(kind),
      action: (a) => this.onPad(a),
      parentHold: (sec) => this.parentMenu.showHold(sec > 0 && !this.parentMenu.isOpen),
      parent: () => {
        if (this.parentMenu.isOpen) return;
        this.album.close();
        this.picker.close();
        void this.parentMenu.open();
      },
    });

    this.modePicker = new ModePicker(this.hud.root, (m) => this.modePicked(m));
    this.buildRoute(opts.seed ?? Math.floor(Math.random() * 1e9), opts.world ?? START_WORLD);
    this.setTrain(this.save.data.trainId);
    this.offerModes();
    this.warmUp();

    this.renderer.domElement.addEventListener('pointerdown', (e) => this.onPointer(e));
    window.addEventListener('resize', () => this.resize());
    // iOS reports the new size a moment after turning the phone.
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 350));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.audio.suspend();
        this.narrator.stop();
        this.wakeLock = null;
      } else {
        this.audio.resume();
        this.timer.reset();
      }
    });
    // Block pinch-zoom gestures in Safari.
    for (const ev of ['gesturestart', 'gesturechange', 'dblclick'])
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    this.resize();
    this.exposeDebug();
  }

  /**
   * Compile every shader the worlds can need before the ride starts, so a
   * world that shows up for the first time (its water, a lighthouse, the
   * rainbow, snow or rain) never stalls a frame at a junction. Hidden objects
   * are compiled too, so the weather and sky need nothing extra.
   */
  private warmUp(): void {
    const tri = new BufferGeometry();
    tri.setAttribute('position', new Float32BufferAttribute([0, -50, 0, 1, -50, 0, 0, -50, 1], 3));
    tri.setAttribute('color', new Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    tri.computeVertexNormals();
    // A transparent double-sided material is drawn in two passes, the back faces first.
    const beam = lighthouseBeamMaterial();
    const beamBack = lighthouseBeamMaterial();
    beamBack.side = BackSide;
    const samples = new Group();
    for (const m of [MAT.water, beam, beamBack, MAT.sceneryDouble, WATERFALL_MAT, HOLE_MAT, MAT.railWet])
      samples.add(new Mesh(tri, m));
    // The big moments' own materials (spray, the rainbow, puddles, snow and sand puffs...).
    samples.add(...momentSamples(tri));
    // New pieces come out of the haze with dithered twins of the shared materials (see fade.ts).
    for (const { base, fade } of fadeTemplates())
      samples.add(base === MAT.sleeper ? new InstancedMesh(tri, fade, 1) : new Mesh(tri, fade));
    samples.visible = false;
    // Every train that may come the other way is built now, so none has to be built during
    // the ride (that would cost a frame), and their materials (halos, smoke) are ready too.
    const models = TRAIN_IDS.filter((id) => !this.oncomingPool.has(id)).map((id) => ({
      id,
      model: this.buildOncoming(id),
    }));
    for (const { model } of models) {
      model.group.visible = model.effects.visible = false;
      samples.add(model.group, model.effects);
    }
    // The Christmas world: the lights on the masts, and the express every train turns into there.
    samples.add(...xmasSamples());
    this.expressModel ??= new SteamTrain(EXPRESS);
    if (this.train !== this.expressModel) {
      this.expressModel.group.visible = this.expressModel.effects.visible = false;
      samples.add(this.expressModel.group, this.expressModel.effects);
    }
    this.scene.add(samples);
    this.renderer.compile(this.scene, this.camera);
    this.scene.remove(samples);
    for (const { id, model } of models) {
      samples.remove(model.group, model.effects);
      this.oncomingPool.give(id, model);
    }
    if (this.train !== this.expressModel) {
      samples.remove(this.expressModel.group, this.expressModel.effects);
      this.expressModel.group.visible = this.expressModel.effects.visible = true;
    }
    tri.dispose();
    beam.dispose();
    beamBack.dispose();
  }

  private applyQuality(q: Quality): void {
    this.maxPixelRatio = this.qualityCap(q, window.devicePixelRatio || 1);
    this.setPixelRatio(this.maxPixelRatio);
    const shadows = !this.opts.e2e && q !== 'low';
    if (shadows !== this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = shadows;
      this.refreshMaterials();
    }
  }

  private applyVoice(): void {
    const st = this.save.data.settings;
    this.narrator.enabled = st.voice;
    this.narrator.volume = st.volume;
    if (!st.voice || st.volume <= 0) this.narrator.stop();
  }

  /** Say the English phrase for a game event (all phrases live in audio/phrases.ts). */
  private say<G extends PhraseGroup>(group: G, item: PhraseItem<G>, opts?: SayOptions): void {
    if (this.paused || this.session.state === 'asleep') return;
    this.narrator.say(phrase(group, item), { ...opts, group: buttonGroup(group) });
  }

  /** Tunnel, bridge, spark: only now and then, and only after a quiet while. */
  private travelWord(word: TravelWord): void {
    if (this.narrator.quietFor < TRAVEL_QUIET_S) return;
    if (this.travelWords.allow(word, this.time)) this.say('travel', word, { polite: true });
  }

  /** The parent menu's sample: the current train, then a few other words in turn. */
  private sayVoiceSample(): void {
    this.unlockAudio();
    const samples = [phrase('train', this.train.set.id), phrase('tap', 'cow'), phrase('control', 'go')];
    this.narrator.say(samples[this.sampleWord++ % samples.length]!);
  }

  private refreshMaterials(): void {
    this.scene.traverse((o) => {
      const m = (o as Mesh).material as { needsUpdate?: boolean } | undefined;
      if (m) m.needsUpdate = true;
    });
  }

  private async parentState(): Promise<ParentState> {
    const st = this.save.data.settings;
    return {
      playMinutes: st.playMinutes,
      volume: st.volume,
      quality: st.quality,
      voice: st.voice,
      features: { ...st.features },
      mode: this.mode,
      stickers: this.save.data.stickers.length,
      stickersAll: ALL_STICKERS.length,
      trains: this.save.data.trains.length,
      remaining: this.session.remaining,
      asleep: this.session.state === 'asleep',
      recorded: await this.recordings.list(),
      fps: Math.round(this.fps),
      pixelRatio: this.pixelRatio,
    };
  }

  private pickTrain(id: string): void {
    this.unlockAudio();
    this.setTrain(id);
    this.hornUntil = 0;
    // First the new train's horn or whistle, then its name.
    this.say('train', id, { delay: this.honk() });
    this.fx.sparkle(this.train.front.position.clone().add(new Vector3(0, 4, 0)));
  }

  /** Start a fresh day after the metro slept (or whenever the parent asks). */
  private newDay(): void {
    for (const v of this.views.values()) v.dispose(this.scene);
    this.views.clear();
    this.shown.clear();
    this.behind.length = 0;
    this.junction?.view.dispose(this.scene);
    this.junction = null;
    this.recycler.clear();
    this.site.clear();
    this.fieldCache.clear();
    this.fieldSig = 0;
    this.clips.clear();
    this.session.restart();
    this.asleepFor = -1;
    this.dusk = 0;
    this.doors = this.doorTarget = 0;
    this.sleepOverlay.hide();
    this.hud.root.classList.remove('asleep');
    this.picker.setVisible(true);
    this.album.setVisible(true);
    this.dropRiders();
    this.dropSeek();
    this.dropXmas();
    this.endFilm();
    this.buildRoute(Math.floor(Math.random() * 1e9), this.transition.world);
    this.hud.setStopped(false);
    void this.keepAwake(true);
    this.offerModes();
  }

  /** Keep the iPad screen awake while the metro rides (released when it sleeps). */
  private wakeLock: { release(): Promise<void> } | null = null;

  private async keepAwake(on: boolean): Promise<void> {
    const nav = navigator as Navigator & {
      wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> };
    };
    try {
      if (on && !this.wakeLock && nav.wakeLock && document.visibilityState === 'visible')
        this.wakeLock = await nav.wakeLock.request('screen');
      if (!on && this.wakeLock) {
        await this.wakeLock.release();
        this.wakeLock = null;
      }
    } catch {
      this.wakeLock = null;
    }
  }

  /**
   * The end of the day in the depot, a ritual without text: the train stands
   * in the hall, its lights go out with a click, then the hall's, a soft
   * "Good night!" and the lullaby, then the night sky with the moon and the
   * sleeping train.
   */
  private goodNight(t0: number, t1: number): void {
    const at = (t: number) => t0 < t && t1 >= t;
    if (at(TRAIN_OFF_S) || at(HALL_OFF_S)) this.audio.clack();
    if (at(GOOD_NIGHT_S) && this.save.data.settings.voice) this.narrator.say(phrase('night', 'goodNight'));
    if (at(GOOD_NIGHT_S + 1)) this.audio.lullaby();
    if (at(SLEEP_SKY_S)) this.sleepOverlay.show();
  }

  private fallAsleep(): void {
    void this.keepAwake(false);
    this.session.sleep();
    this.asleepFor = 0;
    this.hud.root.classList.add('asleep');
    this.hud.showJunction(null);
    this.picker.setVisible(false);
    this.album.setVisible(false);
    this.narrator.stop();
    this.rig.setMode('chase');
    this.hud.setCamera('chase');
    this.dusk = 1;
  }

  /** The day is over and nobody is tapping the doors: sleep where the train stands. */
  private sleepAtStation(): void {
    this.sim.asleep = true;
    this.doorTarget = 0;
    this.hud.showDoor(null);
    this.fallAsleep();
  }

  private qualityCap(q: Quality, dpr: number): number {
    if (this.opts.e2e) return 0.5;
    if (q === 'low') return 1;
    if (q === 'high') return Math.min(dpr, 2);
    return Math.min(dpr, 1.5);
  }

  // ---------- setup ----------

  private buildRoute(seed: number, startWorld: WorldId): void {
    for (const v of [...this.oncoming.values()]) this.releaseOncoming(v);
    this.traffic = new OncomingTraffic(new OncomingPlanner(seed ^ 0x2c1b3c6d, TRAIN_IDS), (id) =>
      trainLength(trainSet(id).cars),
    );
    this.traffic.avoid = this.save.data.trainId;
    const pending: Piece[] = [];
    let ready = false;
    this.route = new Route({
      seed,
      startWorld,
      worlds: this.openWorlds,
      isVisited: (w) => this.save.isVisited(w),
      stations: true,
      accept: (p, sib) => pieceFits(p, this.site, sib),
      wanted: () => [...this.passengers.destinations, ...this.freshWorlds],
      scenic: () => !this.opts.flat && this.save.data.settings.features.scenic,
      listener: {
        added: (p) => (ready ? this.addView(p) : pending.push(p)),
        removed: (p, why) => this.removeView(p, why),
        committed: (take, from, branch) => this.onCommit(take, from, branch),
      },
    });
    this.ownTrack = routeTrack(this.route);
    ready = true;
    for (const p of pending) this.addView(p);
    // Everything at the start is built right away (behind the first frame), its land already in place.
    for (const v of this.views.values()) {
      v.finish();
      v.age = LAND_FADE_S;
    }
    this.sim.reset(40);
    this.startGate = null;
    if (this.mode === 'driver') this.waitForStart();
    this.offeredAt = -1;
    this.hud.showDoor(null);
    this.prefetchedStation = -1;
    this.inTunnel = this.onBridge = false;
    this.transition.reset(startWorld);
    this.snapTrain = true;
    this.save.visit(startWorld);
    this.showWorlds(startWorld);
    this.album.show(startWorld);
  }

  private addView(piece: Piece): void {
    const side = piece.spec.side;
    const view = new PieceView(piece, {
      scene: this.scene,
      taps: this.taps,
      // Scenery keeps off the route and off track that is still in sight behind the train.
      livePieces: () =>
        (this.tracks ??= [...this.route.allPieces(), ...[...this.leftViews].map((v) => v.piece)]),
      side,
      fx: this.fx,
      site: this.site,
      ownStation: () => {
        const st = this.save.data.station;
        if (!this.save.data.settings.features.workshop || !stationBuilt(st)) return null;
        return { roof: st.roof, items: st.items, color: PAINT[st.color] };
      },
      travellerLook: (p, look) => this.waitingLook(p, look),
      relief: !this.opts.flat,
      grow: (world) =>
        this.save.data.settings.features.grow
          ? grownThings(world, growth(world, this.save.data.worldStations))
          : [],
    });
    this.views.set(piece.spec.id, view);
    this.shown.add(piece);
    this.tracks = null;
  }

  /**
   * The route forgot a piece. A branch the train did not take and track it has
   * left stay where they are (in their own world) until they are behind the
   * train and out of sight; only a candidate replaced ahead goes right away.
   */
  private removeView(piece: Piece, why: RemoveReason): void {
    const v = this.views.get(piece.spec.id);
    if (!v) return;
    this.views.delete(piece.spec.id);
    this.tracks = null;
    if (why === 'replaced' || !v.ready) {
      // A train coming the other way along a branch replaced ahead (the way home) goes with it.
      for (const o of [...this.oncoming.values()])
        if (o.train.line.has(piece)) {
          this.traffic.remove(o.train);
          this.releaseOncoming(o);
        }
      this.disposeView(v);
      return;
    }
    if (why === 'passed') this.behind.push(piece);
    // The unused branch: plain grey rails, drawn under the ones the train took where they overlap.
    if (why === 'dropped') v.setHighlight('off');
    this.leftViews.add(v);
    this.recycler.retire({
      view: v,
      bounds: v.bounds,
      s: why === 'dropped' ? piece.s0 : piece.s0 + piece.path.length,
      dispose: () => this.disposeView(v),
    });
  }

  private disposeView(v: PieceView): void {
    v.dispose(this.scene);
    this.leftViews.delete(v);
    this.shown.delete(v.piece);
    const i = this.behind.indexOf(v.piece);
    if (i >= 0) this.behind.splice(i, 1);
    this.fieldCache.delete(v.piece);
    this.tracks = null;
  }

  setTrain(id: string): void {
    if (!this.save.hasTrain(id)) id = this.save.data.trainId;
    const model = this.buildOwn(id);
    this.save.setTrain(id);
    if (this.traffic) this.traffic.avoid = id;
    // In the Christmas world the express stays on the track: the new train waits until the way out.
    if (this.train && this.train === this.expressModel) {
      this.ownTrain?.dispose();
      this.ownTrain = model;
      return;
    }
    this.train?.dispose();
    this.ownTrain = null;
    this.showModel(model);
  }

  /** The child's train: in the colours the child painted it, with the child's stickers (unless the workshop is off). */
  private buildOwn(id: string): TrainBase {
    const own = trainSet(id);
    const paint = this.save.data.settings.features.workshop ? this.save.data.paint[id] : undefined;
    const set = paintedSet(
      own,
      paint?.body ? PAINT[paint.body] : null,
      paint?.stripe ? PAINT[paint.stripe] : null,
    );
    const model = set.kind === 'steam' ? new SteamTrain(set) : new TrainModel(set);
    if (paint?.stickers.length) model.putStickers(paint.stickers);
    return model;
  }

  /** Put a train model on the track (the child's own, or the Christmas express). */
  private showModel(m: TrainBase): void {
    if (this.train) {
      this.scene.remove(this.train.group, this.train.effects);
      if (this.trainTap) this.taps.remove(this.trainTap);
    }
    this.train = m;
    for (const c of m.cars) c.group.scale.setScalar(1);
    if (m instanceof SteamTrain) m.growChimney(1);
    this.scene.add(m.group, m.effects);
    this.hud.setHorn(m.set.kind);
    this.trainTap = this.taps.add(m.group, 'train', { radius: 4, motion: 'none' });
    this.lastPantoS = [];
  }

  // ---------- input ----------

  private unlockAudio(): void {
    if (this.session.state !== 'asleep') void this.keepAwake(true);
    this.audio.unlock();
    this.voice.preload();
    if (this.audio.ready) this.hud.soundReady();
  }

  private onStop(): void {
    this.unlockAudio();
    // Nothing stops the train during the film shot: the big button rings the bell instead
    // (in the film of a world's big moment it sounds the horn).
    if (this.film.scenic) {
      this.honk();
      return;
    }
    if (this.film.active) return this.filmTap();
    // The driver mode: the train waits for a start, and the big round button is the go too.
    if (this.sim.gate?.kind === 'start') return this.go();
    const held = this.sim.toggleHold();
    this.hud.setStopped(held);
    // At a station the train waits for the doors anyway: no "Let's go!" before they close.
    if (held || !this.sim.dwelling) this.say('control', held ? 'stop' : 'go');
  }

  /** The child tapped the door button at a station: open the doors, or close them. */
  private onDoor(): void {
    this.unlockAudio();
    const gate = this.sim.gate?.kind;
    if (!this.sim.doorPrompt && gate === 'start') return this.go();
    if (!this.sim.doorPrompt && gate === 'signal') return this.greenLight();
    const prompt = this.sim.doorPrompt;
    const events = prompt === 'open' ? this.sim.openDoors() : prompt === 'close' ? this.sim.closeDoors() : [];
    for (const ev of events) this.onSimEvent(ev);
    this.hud.showDoor(this.sim.doorPrompt);
  }

  /**
   * The train's own horn or whistle (horn button, a tap on the train, a new
   * train), without a word. Returns how long it sounds. Presses while it still
   * sounds are ignored, so quick taps never cut it short and start it over.
   */
  private honk(): number {
    this.unlockAudio();
    const now = performance.now();
    if (now < this.hornUntil) return 0;
    this.horns++;
    const len = this.audio.playHorn(this.train.set.horn);
    this.pad.rumble(0.25, 0.6, Math.min(900, len * 1000));
    this.hornUntil = now + len * 1000;
    this.train.flashLights();
    if (this.train instanceof SteamTrain) this.train.blowWhistle(Math.max(0.35, len - 0.25));
    // A train coming the other way close by answers once ours has sounded.
    this.traffic.honked(this.train.front.position, len);
    return len;
  }

  /** A train coming the other way sounds its own horn or whistle and flashes its lights. */
  private otherHorn(v: OncomingView): number {
    const len = this.audio.playHorn(v.model.set.horn, 'other');
    v.model.flashLights();
    if (v.model instanceof SteamTrain) v.model.blowWhistle(Math.max(0.35, len - 0.25));
    this.otherHorns++;
    return len;
  }

  /**
   * The child tapped a train coming the other way: its horn, its lights, then
   * its name. The name follows the rules of any tapped thing, not the pause of
   * the train picker's buttons, which share the same words.
   */
  private tapOncoming(v: OncomingView): void {
    this.traffic.tapped(v.train);
    const len = this.otherHorn(v);
    if (this.paused || this.session.state === 'asleep') return;
    this.narrator.say(phrase('train', v.train.setId), { delay: len });
  }

  private onCamera(mode: CamMode): void {
    this.unlockAudio();
    this.rig.setMode(mode);
    this.hud.setCamera(mode);
    this.say('camera', mode);
  }

  private junctionSides(): Record<JunctionSide, Branch> | null {
    const c = this.route.candidates;
    if (!c?.turn) return null;
    const turnRight = c.turn.spec.bias > 0;
    return turnRight ? { left: 'straight', right: 'turn' } : { left: 'turn', right: 'straight' };
  }

  /** Which way the track goes from the upcoming junction on a branch. */
  private arrowOf(b: Branch): JunctionChoice['arrow'] {
    const turn = this.route.candidates?.turn;
    if (b === 'straight' || !turn) return 'straight';
    return turn.spec.bias > 0 ? 'right' : 'left';
  }

  private onJunction(side: JunctionSide): void {
    this.unlockAudio();
    const sides = this.junctionSides();
    if (!sides) return;
    const branch = sides[side];
    if (this.route.setChoice(branch)) {
      this.audio.clack();
      this.junction?.view.set(this.route.choice === 'turn');
    }
    if (this.route.choice === branch) this.say('junction', this.arrowOf(branch));
    // The driver mode: the child picked, the train rides on over the junction.
    if (this.sim.gate?.kind === 'junction') for (const ev of this.sim.releaseGate()) this.onSimEvent(ev);
    // The traveller who wants to go there is happy.
    const world = this.route.chosenCandidate()?.spec.world;
    if (branch === 'turn' && world && this.passengers.destinations.includes(world)) {
      this.rewards.cheer(world);
      this.audio.cheer();
    }
  }

  private onPointer(e: PointerEvent): void {
    this.unlockAudio();
    // During the film shot along the express a tap whistles or rings the bell; the shot goes on.
    // In the film of a world's big moment, taps work as ever.
    if (this.film.active && !this.film.scenic) return this.filmTap();
    const tp = this.taps.pick(
      e.clientX,
      e.clientY,
      this.renderer.domElement.getBoundingClientRect(),
      this.camera,
    );
    if (tp) this.tapThing(tp);
  }

  /** A thing in the scene was tapped (by a finger, or by the controller on the thing in focus). */
  private tapThing(tp: Tappable): void {
    this.tapped++;
    this.taps.trigger(tp);
    if (this.seekThing?.tp === tp) this.foundSeek();
    const other = tp.kind === 'oncoming' ? [...this.oncoming.values()].find((o) => o.tap === tp) : null;
    // A train's group stays at the origin: the sparkle goes over its first car.
    const over =
      tp.kind === 'train'
        ? this.train.front.position.clone()
        : other
          ? other.model.front.position.clone()
          : tp.obj.getWorldPosition(new Vector3());
    this.fx.sparkle(over.add(new Vector3(0, tp.radius + 0.5, 0)));
    if (tp.kind === 'oncoming') {
      if (other) this.tapOncoming(other);
    } else if (tp.kind === 'signal') {
      // A red signal the train waits at turns green; any other one just says its colour.
      const own = this.sim.gate?.kind === 'signal' && this.signalOf(this.sim.gate)?.group === tp.obj;
      if (own) this.greenLight();
      else {
        const len = this.audio.tap('signal');
        this.say('tap', 'signal', { delay: len });
      }
    } else if (tp.kind === 'crossing') {
      this.tappedCrossing(this.crossingOf(tp));
    } else if (tp.kind === 'train') {
      this.honk();
      if (this.train instanceof SteamTrain) this.train.puff(true);
      else this.spark(true, Math.floor(Math.random() * 4));
    } else if (tp.kind === 'sleigh') {
      this.tapSleigh();
    } else if (tp.kind === 'present') {
      this.unwrap(tp);
    } else if (tp === this.elves.tap) {
      this.elves.hooray();
      this.audio.cheer();
      this.say('tap', 'elf', { delay: 0.3 });
    } else if (tp.obj.userData.moment) {
      // A big moment's landmark: its sound, and its word only the first time (once per moment).
      const len = this.audio.tap(tp.kind);
      const key = `${this.momentOf(tp)}:${tp.kind}`;
      if (!this.momentSaid.has(key)) {
        this.momentSaid.add(key);
        this.momentWords++;
        this.say('tap', tp.kind, { delay: len });
      }
    } else if (tp.obj.userData.sneeze) {
      // A Christmas snowman sneezes its carrot nose off: "a... a... CHOO!", then its word.
      const len = this.audio.sneeze();
      this.say('tap', tp.kind as 'snowman', { delay: len });
    } else {
      // First the thing's own sound, then its English name.
      const len = this.audio.tap(tp.kind);
      this.say('tap', tp.kind, { delay: len });
    }
  }

  /** The level crossing a tappable belongs to. */
  private crossingOf(tp: Tappable): CrossingView | null {
    for (const v of [...this.views.values(), ...this.leftViews])
      if (v.crossing?.group === tp.obj) return v.crossing;
    return null;
  }

  /**
   * The child tapped a level crossing: its lamps flash (see CrossingView.tapped),
   * its bell rings (a knock on a field track's cross), then its English name.
   */
  private tappedCrossing(x: CrossingView | null): void {
    const len = this.audio.crossingTap(x?.state.equipment.bell ?? true);
    this.say('tap', 'crossing', { delay: len });
  }

  // ---------- game controller ----------

  private padConnected(kind: PadKind | null): void {
    this.padHints.set(kind);
    if (!kind) {
      this.navs.album.clear();
      this.navs.depot.clear();
      this.navs.parent.clear();
      this.setThingFocus(null);
    }
    this.hud.layoutChanged = true;
  }

  /** What a press on the controller does: in a menu it moves and presses its focus, else it plays. */
  private onPad(a: PadAction): void {
    this.padActions++;
    this.unlockAudio();
    const dir = a === 'left' || a === 'right' || a === 'up' || a === 'down' ? (a as NavDir) : null;
    if (this.modePicker.isOpen && !this.parentMenu.isOpen) {
      if (dir) this.navs.mode.move(dir);
      else if (a === 'confirm') this.navs.mode.press();
      return;
    }
    if (this.parentMenu.isOpen) {
      const nav = this.navs.parent;
      const f = nav.focused;
      if (dir && f instanceof HTMLInputElement && f.type === 'range' && (dir === 'left' || dir === 'right')) {
        f.value = String(Number(f.value) + (dir === 'left' ? -5 : 5));
        f.dispatchEvent(new Event('input'));
      } else if (dir) nav.move(dir);
      else if (a === 'confirm') nav.press();
      else if (a === 'horn') this.parentMenu.close();
      return;
    }
    if (this.workshop.isOpen) {
      if (dir) this.navs.workshop.move(dir);
      else if (a === 'confirm') this.navs.workshop.press();
      else if (a === 'horn') this.workshop.close();
      return;
    }
    if (this.album.isOpen) {
      if (dir) {
        this.navs.album.move(dir);
        this.album.keepOpen();
      } else if (a === 'confirm') this.navs.album.press();
      else if (a === 'horn' || a === 'album') this.album.close();
      else if (a === 'depot') this.picker.open();
      return;
    }
    if (this.picker.isOpen) {
      if (dir) {
        this.navs.depot.move(dir);
        this.picker.keepOpen();
      } else if (a === 'confirm') this.navs.depot.press();
      else if (a === 'horn' || a === 'depot') this.picker.close();
      else if (a === 'album') this.album.open();
      return;
    }
    if (this.session.state === 'asleep') return;
    // During the film shot the controller's buttons whistle or ring the bell (cameras still change).
    if (
      this.film.active &&
      !this.film.scenic &&
      a !== 'camPrev' &&
      a !== 'camNext' &&
      a !== 'album' &&
      a !== 'depot'
    )
      return this.filmTap();
    switch (a) {
      case 'confirm':
        // The station doors or the driver mode's go and red signal first, then going again
        // after stop, else the thing in focus.
        if (this.bigPrompt()) this.onDoor();
        else if (this.sim.held) this.onStop();
        else if (this.thingFocus) {
          this.tapThing(this.thingFocus);
          this.thingFocusLeft = THING_FOCUS_S;
        }
        // Nothing to tap yet, but something to find coming: what and which way.
        else if (this.rewards.seekShown) this.askSeek();
        break;
      case 'horn':
        this.honk();
        break;
      case 'stopGo':
        this.onStop();
        break;
      case 'album':
        this.album.open();
        break;
      case 'depot':
        this.picker.open();
        break;
      case 'camPrev':
      case 'camNext': {
        const i = CAM_MODES.indexOf(this.rig.mode);
        const n = CAM_MODES.length;
        this.onCamera(CAM_MODES[(i + (a === 'camNext' ? 1 : n - 1)) % n]!);
        break;
      }
      default:
        // A junction's buttons take left and right; otherwise the focus walks over things to tap.
        if ((a === 'left' || a === 'right') && this.hud.junctionShown) this.onJunction(a);
        else if (dir) this.moveThingFocus(dir);
        break;
    }
  }

  /** Things in the scene a controller can tap now: shown, on screen, not too far. */
  private thingsOnScreen(): { tp: Tappable; x: number; y: number; r: number }[] {
    const out: { tp: Tappable; x: number; y: number; r: number }[] = [];
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.camera.updateMatrixWorld();
    for (const tp of this.taps.list) {
      if (!tp.obj.visible || !tp.obj.parent) continue;
      let shown = true;
      for (let o: Object3D | null = tp.obj; o; o = o.parent) if (!o.visible) shown = false;
      if (!shown) continue;
      const p = this.thingCentre(tp, tmpV);
      const d = p.distanceTo(this.camera.position);
      if (d > THING_FOCUS_FAR) continue;
      p.project(this.camera);
      if (p.z > 1 || Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.95) continue;
      const x = rect.left + ((p.x + 1) / 2) * rect.width;
      const y = rect.top + ((1 - p.y) / 2) * rect.height;
      out.push({ tp, x, y, r: Math.max(18, (tp.radius / Math.max(d, 1)) * rect.height * 0.6) });
    }
    return out;
  }

  /** Where a thing is (a train's group stays at the origin: its first car). */
  private thingCentre(tp: Tappable, out: Vector3): Vector3 {
    if (tp.kind === 'train') return out.copy(this.train.front.position);
    if (tp.kind === 'oncoming') {
      const o = [...this.oncoming.values()].find((v) => v.tap === tp);
      if (o) return out.copy(o.model.front.position);
    }
    return tp.obj.getWorldPosition(out);
  }

  private moveThingFocus(dir: NavDir): void {
    const list = this.thingsOnScreen();
    if (!list.length) return this.setThingFocus(null);
    const boxes = list.map((t) => ({ left: t.x - t.r, right: t.x + t.r, top: t.y - t.r, bottom: t.y + t.r }));
    let from = list.findIndex((t) => t.tp === this.thingFocus);
    if (from < 0) {
      // Start from the thing nearest the middle of the screen.
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      from = list.reduce(
        (b, t, i) => (Math.hypot(t.x - cx, t.y - cy) < Math.hypot(list[b]!.x - cx, list[b]!.y - cy) ? i : b),
        0,
      );
      this.setThingFocus(list[from]!.tp);
      return;
    }
    this.setThingFocus(list[nextInDirection(boxes, from, dir)]!.tp);
  }

  private setThingFocus(tp: Tappable | null): void {
    this.thingFocus = tp;
    this.thingFocusLeft = tp ? THING_FOCUS_S : 0;
    this.thingRing.hidden = !tp;
  }

  /** The ring follows the thing in focus; it goes when the thing leaves the screen or after a while. */
  private updateThingFocus(dt: number): void {
    const tp = this.thingFocus;
    if (!tp) return;
    this.thingFocusLeft -= dt;
    if (this.thingFocusLeft <= 0 || !this.taps.list.includes(tp)) return this.setThingFocus(null);
    const p = this.toScreen(this.thingCentre(tp, tmpV));
    if (!p.on) return this.setThingFocus(null);
    this.thingRing.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
  }

  // ---------- the workshop ----------

  /** The chosen train's paint now. */
  private get currentPaint() {
    return this.save.data.paint[this.save.data.trainId];
  }

  private setPaint(p: ReturnType<typeof paintTrain> | undefined): void {
    this.save.setPaint(this.save.data.trainId, p);
    this.repaint = true;
  }

  // ---------- the two modes ----------

  /** The start screen with the two modes, unless the mode was given (tests). */
  private offerModes(): void {
    if (this.opts.mode) return;
    this.paused = true;
    this.modePicker.show(this.save.data.settings.mode);
  }

  private modePicked(m: RideMode): void {
    this.unlockAudio();
    this.setMode(m);
    this.paused = this.parentMenu.isOpen;
    this.timer.reset();
    this.navs.mode.clear();
  }

  /** The trip (everything by itself) or the driver (the train waits for the child at events). */
  private setMode(m: RideMode): void {
    this.mode = m;
    this.save.updateSettings({ mode: m });
    if (m === 'trip') {
      // Nothing waits for the child any more.
      for (const ev of this.sim.releaseGate()) this.onSimEvent(ev);
      this.startGate = null;
    } else if (!this.sim.dwelling && this.sim.stopped && !this.sim.held) this.waitForStart();
  }

  /** The train stands and waits for the child's go (the beginning of a ride, after a station). */
  private waitForStart(): void {
    this.startGate = { id: `start-${++this.gateId}`, kind: 'start', s: this.sim.s };
  }

  /** The next gate ahead in the driver mode: a start, a red signal or a junction. */
  private nextGate(): Gate | null {
    if (this.session.state === 'asleep') return null;
    // Nothing stops the train during the film shot.
    if (this.film.active && !this.sim.gate) return null;
    if (this.startGate && !this.sim.passed(this.startGate.id)) return this.startGate;
    const s = this.sim.s;
    let best: Gate | null = null;
    const consider = (g: Gate) => {
      if (this.sim.passed(g.id) || g.s < s - 2) return;
      if (!best || g.s < best.s) best = g;
    };
    const pieces = [...this.route.chain];
    const cand = this.route.chosenCandidate();
    if (cand) pieces.push(cand);
    for (const p of pieces)
      if (p.signalS !== undefined)
        consider({ id: `sig-${p.spec.id}`, kind: 'signal', s: p.s0 + p.signalS - SIGNAL_STOP_M });
    const j = this.route.junctionS;
    const c = this.route.candidates;
    if (j !== null && c?.turn && this.session.state === 'playing')
      consider({ id: `jn-${c.turn.spec.id}`, kind: 'junction', s: j - JUNCTION_STOP_M });
    return best;
  }

  /** What the big button at the bottom asks for now. */
  private bigPrompt(): BigPrompt | null {
    if (this.sim.doorPrompt) return this.sim.doorPrompt;
    const k = this.sim.gate?.kind;
    return k === 'start' ? 'go' : k === 'signal' ? 'signal' : null;
  }

  /** The train stopped at a gate: what the child sees and hears. */
  private atGate(g: Gate): void {
    if (g.kind === 'signal') {
      this.say('driver', 'redLight', { polite: true });
      // With a controller, its focus goes straight onto the signal.
      const sig = this.signalOf(g);
      const tp = sig && this.taps.list.find((t) => t.obj === sig.group);
      if (tp && this.pad.kind) this.setThingFocus(tp);
    } else if (g.kind === 'junction') this.say('driver', 'leftOrRight', { polite: true });
  }

  /** The child's go at a start. */
  private go(): void {
    for (const ev of this.sim.releaseGate()) this.onSimEvent(ev);
    this.hud.setStopped(false);
    this.steamHiss(1.8);
    this.say('control', 'go');
  }

  /** The child turned a red signal green: it shows green, and the train rides on. */
  private greenLight(): void {
    const g = this.sim.gate;
    const sig = g && this.signalOf(g);
    if (sig) {
      sig.setAspect('green');
      sig.flash();
    }
    const len = this.audio.tap('signal');
    this.say('tap', 'signal', { delay: len });
    for (const ev of this.sim.releaseGate()) this.onSimEvent(ev);
  }

  /** The signal of a signal gate. */
  private signalOf(g: Gate): SignalView | null {
    if (g.kind !== 'signal') return null;
    const id = Number(g.id.slice('sig-'.length));
    return (
      this.views.get(id)?.signal ?? [...this.leftViews].find((v) => v.piece.spec.id === id)?.signal ?? null
    );
  }

  /** Signals show red for the train in the driver mode until the child lets it go; otherwise green. */
  private paintSignals(): void {
    for (const v of this.views.values()) {
      if (!v.signal) continue;
      const red = this.mode === 'driver' && !this.sim.passed(`sig-${v.piece.spec.id}`);
      v.signal.setAspect(red ? 'red' : 'green');
    }
  }

  /** What the camera keeps in the picture besides the usual: a red signal, a seek-and-find thing coming by. */
  private extraInShot(sFront: number): Vector3[] | undefined {
    // (The seek-and-find has a shot of its own, see `seekFocus`.)
    return this.signalInShot(sFront);
  }

  /** The red signal the train comes up to or waits at, for the camera to keep in the picture. */
  private signalInShot(sFront: number): Vector3[] | undefined {
    if (this.mode !== 'driver') return undefined;
    const g = this.sim.gate?.kind === 'signal' ? this.sim.gate : null;
    const next = g ?? this.nextGate();
    if (!next || next.kind !== 'signal' || next.s - sFront > SIGNAL_SHOT_M) return undefined;
    const sig = this.signalOf(next);
    return sig ? [sig.head(), sig.position.clone()] : undefined;
  }

  // ---------- travellers and the album ----------

  /** The parent switched a new part of the game on or off. */
  private setFeature(key: keyof Features, on: boolean): void {
    this.save.setFeature(key, on);
    if (key === 'passengers') {
      this.passengers.enabled = on;
      if (!on) this.dropRiders();
    }
    if (key === 'seek' && !on) this.dropSeek();
    if (key === 'workshop') {
      this.picker.setWorkshop(on);
      this.setTrain(this.save.data.trainId);
    }
    if (key === 'unlockWorlds' || key === 'christmas') {
      this.refreshOpenWorlds();
      this.showWorlds(this.transition.world);
      this.album.refresh();
      this.picker.refresh();
    }
    // Without the Christmas world nobody wants to go there and nothing of it flies about.
    if (key === 'christmas' && !on) {
      this.route.replanClosed(this.sim.s);
      for (const r of [...this.passengers.riders])
        if (!this.openWorlds.includes(r.dest))
          this.passengers.riders.splice(this.passengers.riders.indexOf(r), 1);
      this.showRiders();
      if (this.transition.world !== 'christmas') this.dropXmas();
    }
  }

  // ---------- worlds that open one by one ----------

  /** The worlds the route may lead into (the Route holds this very array). */
  private refreshOpenWorlds(): void {
    const open = this.save.openWorlds(ENABLED_WORLDS);
    this.openWorlds.splice(0, this.openWorlds.length, ...open);
    for (let i = this.freshWorlds.length - 1; i >= 0; i--)
      if (!open.includes(this.freshWorlds[i]!) || this.save.isVisited(this.freshWorlds[i]!))
        this.freshWorlds.splice(i, 1);
  }

  /** The row of worlds: discovered ones bright, the one here ringed, the closed ones dark. */
  private showWorlds(current: WorldId): void {
    this.hud.setWorlds(
      (w) => this.save.isVisited(w),
      current,
      (w) => this.openWorlds.includes(w),
      (w) => worldShown(w, this.save.data.settings.features),
    );
  }

  /**
   * The child opened the doors at a station: one more station on the trip.
   * Every few stations a further world opens; its icon in the row lights up
   * and the next junctions lead there soon (a reward for riding, not skill).
   */
  private stationServed(here: WorldId): void {
    // Counted in every case (the favourite world, see lure.ts); a world opens only with the switch on.
    const w = this.save.stationServed(ENABLED_WORLDS, here, this.save.data.settings.features.unlockWorlds);
    if (!w) return;
    this.worldsOpened++;
    this.refreshOpenWorlds();
    if (!this.save.isVisited(w)) this.freshWorlds.push(w);
    this.showWorlds(this.transition.world);
    this.hud.openWorld(w);
    this.album.refresh();
    setTimeout(() => this.audio.discover(), 600);
    // Its name once "Doors opening" has started, waiting for it to end (only one word can wait).
    setTimeout(() => this.say('world', w, { polite: true }), 1500);
  }

  // ---------- the Christmas world ----------

  /** The train's frame for things that move with it (Santa's sleigh). */
  private trainFrame(sFront: number): Frame {
    return {
      front: this.route.pointAt(sFront),
      heading: this.route.headingAt(sFront),
      speed: this.sim.speed,
      length: this.train.length,
    };
  }

  /**
   * Which train belongs on the track where the front is now: the Christmas
   * express in a steam world past the end of the wire, the child's own train
   * everywhere else. When that changes, the change plays (or, at the start of
   * a ride, the right one is simply put there).
   */
  private updateChange(dt: number, sFront: number): void {
    const { piece, local } = this.route.locate(sFront);
    const steam = !!WORLDS[piece.spec.world].steam;
    const want = steam && !hasWire(piece, Math.max(0, local - CHANGE_PAST_WIRE_M)) ? 'express' : 'own';
    const express = this.expressModel!;
    const shown = this.train === express ? 'express' : 'own';
    if (this.snapTrain) {
      this.snapTrain = false;
      if (want !== shown) this.swapTrain(want);
      this.change = null;
      return;
    }
    if (!this.change && want !== shown) this.startChange(want);
    const c = this.change;
    if (!c) return;
    c.t += dt;
    const t = c.t;
    // The whirl winds round the whole train while it changes.
    this.swirl.update(
      dt,
      CHANGE_S,
      (d, out) => this.route.pointAt(sFront - d, out),
      this.route.headingAt(sFront - this.train.length / 2),
    );
    if (!c.swapped) {
      // The cars go one by one, from the last to the first, each in a twinkle.
      const n = this.train.cars.length;
      this.train.cars.forEach((car, i) => {
        const k = Math.min(1, Math.max(0, (t - 0.35 - ((n - 1 - i) / n) * 0.55) / 0.18));
        car.group.scale.setScalar(Math.max(0.001, 1 - k));
      });
      if (t >= CHANGE_SWAP_S) {
        c.swapped = true;
        this.swapTrain(c.to);
        for (const car of this.train.cars) car.group.scale.setScalar(0.001);
        if (this.train instanceof SteamTrain) this.train.growChimney(0);
        const mid = this.route.pointAt(sFront - this.train.length / 2).setY(3);
        this.fx.sparkle(mid);
        this.fx.sparkle(this.train.front.position.clone().setY(4));
        this.audio.treeLights();
        // Into the express: the whole film shot along it, every time.
        if (c.to === 'express' && this.session.state === 'playing') this.startFilm();
      }
      return;
    }
    // ...and the new train comes car by car from the front, each with a pop and a sparkle.
    const n = this.train.cars.length;
    this.train.cars.forEach((car, i) => {
      const k = Math.min(1, Math.max(0, (t - CHANGE_SWAP_S - 0.1 - (i / n) * 0.8) / 0.22));
      // Overshoots a little, like a jack-in-the-box.
      const s = k <= 0 ? 0.001 : k < 1 ? k * 1.18 : 1;
      if (k > 0 && car.group.scale.x <= 0.002)
        this.sparks.burst(
          tmpV.copy(car.group.position).setY(car.group.position.y + 2.5),
          false,
          false,
          'gold',
        );
      car.group.scale.setScalar(Math.max(0.001, s));
    });
    // The express's chimney grows out of the boiler and blows a big cloud of steam with a whistle.
    if (this.train instanceof SteamTrain && this.train === this.expressModel) {
      const g = Math.min(1, Math.max(0, (t - CHANGE_SWAP_S - 0.5) / 0.6));
      this.train.growChimney(g);
      if (g >= 1 && t - dt < CHANGE_SWAP_S + 1.1) {
        this.train.puff(true);
        this.train.letOffSteam(1.8);
        this.audio.steamHiss();
        this.hornUntil = 0;
        this.honk();
        this.audio.locoBell(2);
        this.say('train', EXPRESS.id, { delay: 1.6, polite: true });
      }
    }
    if (t >= CHANGE_S) {
      for (const car of this.train.cars) car.group.scale.setScalar(1);
      if (this.train instanceof SteamTrain) this.train.growChimney(1);
      this.change = null;
    }
  }

  /**
   * Our train is heard from where it is: to the left or right of the camera,
   * and louder when the camera is right beside the engine (the film shot).
   */
  private trainSound(front: Vector3): void {
    const cam = this.camera;
    const to = tmpV.copy(front).sub(cam.position);
    const d = Math.max(1, to.length());
    const right = this.camRight.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const pan = (to.dot(right) / d) * 0.8;
    const gain = this.film.active ? Math.min(1.7, Math.max(0.8, 14 / d)) : 1;
    this.audio.setTrainSpace(pan, gain);
  }

  /** The film shot along the express begins (the whole of it, at every way in). */
  private startFilm(): void {
    this.films++;
    this.film.start();
    this.letterbox.classList.add('on');
    // No words during the shot: the train and the music speak.
    this.narrator.stop();
    this.narrator.hold(FILM_S);
    this.hud.showJunction(null);
    this.setThingFocus(null);
  }

  private endFilm(): void {
    this.film.stop();
    this.momentView = null;
    this.letterbox.classList.remove('on');
  }

  /**
   * The big moment of a world (core/scenic.ts): once the front of the train
   * reaches the spot on its piece, the camera cuts to its film shot, and
   * glides back to the child's view after it. Once per moment, only while
   * riding on (never where the train waits), and the train never stops for it.
   */
  private checkMoment(sFront: number): void {
    if (this.film.active || this.change) return;
    if (!this.save.data.settings.features.scenic) return;
    const { piece, local } = this.route.locate(sFront);
    const m = piece.scenic;
    if (!m || this.momentFilmed.has(piece.spec.id)) return;
    if (local < m.filmS) return;
    // The train stood still there (the stop button) or came another way: no film for this one.
    this.momentFilmed.add(piece.spec.id);
    const view = this.views.get(piece.spec.id);
    if (!view?.moment || local > m.filmS + 12) return;
    if (this.session.state !== 'playing' || this.sim.dwelling || this.sim.held || this.sim.speed < 3) return;
    if (this.sim.gate || this.lookBack || this.inspect) return;
    this.momentFilms++;
    this.momentView = view;
    this.film.start(view.moment.film);
    this.letterbox.classList.add('on');
    this.hud.showJunction(null);
    this.setThingFocus(null);
  }

  /** A cue of a moment's film: its word (once per moment), roaring water, snow sliding off a roof. */
  private momentCue(cue: FilmCue): void {
    const v = this.momentView;
    const m = v?.piece.scenic;
    if (!v || !m) return;
    v.moment?.cue?.(cue);
    if (cue === 'word') {
      const key = `${v.piece.spec.id}:word`;
      if (this.momentSaid.has(key)) return;
      this.momentSaid.add(key);
      // The landmark's own word counts too: tapping it later stays quiet.
      const same: Partial<Record<MomentId, TapKind>> = {
        valley: 'viaduct',
        falls: 'falls',
        river: 'liftBridge',
        lift: 'liftBridge',
      };
      const k = same[m.id];
      if (k) this.momentSaid.add(`${v.piece.spec.id}:${k}`);
      this.momentWords++;
      this.narrator.stop();
      this.say('scenic', m.id, { delay: 0.9 });
    } else if (cue === 'roar') this.audio.waterRoar(2.5);
    else if (cue === 'avalanche') this.audio.avalanche();
    else if (cue === 'storm') this.audio.sandstorm();
    else if (cue === 'foghorn') this.audio.foghorn();
    else if (cue === 'bell') this.audio.liftBell();
  }

  /** The piece of the big moment a landmark belongs to. */
  private momentOf(tp: Tappable): number {
    for (const v of [...this.views.values(), ...this.leftViews])
      if (v.moment && v.group.getObjectById(tp.obj.id)) return v.piece.spec.id;
    return -1;
  }

  /**
   * The train on a big moment is heard: a hollow rumble on its tall viaduct,
   * its wheels squealing in the tight loop, and the waterfall roaring nearer
   * the camera.
   */
  private momentSound(dt: number, sFront: number): void {
    const { piece, local } = this.route.locate(sFront - 4);
    const scenic = !!piece.scenic;
    const onDeck = scenic && inRange(piece.viaduct, local, 1);
    const speed = Math.min(1, this.sim.speed / 10);
    this.rumble += ((onDeck ? speed : 0) - this.rumble) * Math.min(1, dt * 3);
    // How sharply the line bends under the train (radians per metre).
    const bend = scenic
      ? Math.abs(this.route.headingAt(sFront + 3) - this.route.headingAt(sFront - 3)) / 6
      : 0;
    const want = bend > 0.015 && this.sim.speed > 4 ? Math.min(1, (bend - 0.015) * 120) * speed : 0;
    this.squeal += (want - this.squeal) * Math.min(1, dt * 2);
    let roar = 0;
    for (const v of this.views.values()) {
      const at = v.moment?.roar;
      if (!at) continue;
      roar = Math.max(roar, Math.min(1, 40 / Math.max(10, this.camera.position.distanceTo(at))));
    }
    this.audio.scenic(this.rumble, this.squeal, roar);
  }

  /** A tap or a button during the film: the whistle, then the bell, in turn (the shot goes on). */
  private filmTap(): void {
    this.unlockAudio();
    if (this.filmTaps++ % 2 === 0) this.honk();
    else this.audio.locoBell(2);
  }

  /**
   * The camera of the film shot (the game's own camera keeps following the
   * train underneath, so the shot glides back into it at the end). Its cues:
   * the bell, steam, the firebox, the sleigh flying over, the whistle and
   * the music swelling.
   */
  private applyFilm(dt: number, sFront: number): void {
    const moment = this.momentView;
    const pose = this.film.update(dt, (a, right, up, out, frame) => {
      if (frame === 'piece' && moment) {
        // On the moment's own piece: its arc length, to the right, up from its formation.
        const path = moment.piece.path;
        path.pointAt(a, out);
        const h = path.headingAt(a);
        out.x += -Math.sin(h) * right;
        out.z += Math.cos(h) * right;
        out.y += up;
        return out;
      }
      const s = frame === 'mid' ? sFront - this.train.length / 2 + a : sFront + a;
      this.route.pointAt(s, out);
      const h = this.route.headingAt(s);
      out.x += -Math.sin(h) * right;
      out.z += Math.cos(h) * right;
      out.y += up;
      return out;
    });
    for (const cue of this.film.cues.splice(0)) {
      if (this.film.script.kind === 'scenic') {
        this.momentCue(cue);
        continue;
      }
      if (cue === 'bell') this.audio.locoBell(3);
      if (cue === 'hiss' && this.train instanceof SteamTrain) {
        this.audio.steamHiss();
        this.train.letOffSteam(1.5);
      }
      if (cue === 'high') {
        if (!this.sleigh.flying) {
          this.sleigh.fly(1);
          this.sleighFlights++;
          this.sleighPlan.done();
        }
        this.audio.carol('jingleBells', 0.09, true);
        setTimeout(() => {
          this.hornUntil = 0;
          if (this.film.active) this.honk();
        }, 1300);
      }
    }
    if (!pose) {
      this.endFilm();
      return;
    }
    if (pose.back > 0.3) this.letterbox.classList.remove('on');
    const cam = this.camera;
    this.rigEye.copy(cam.position);
    this.rigQ.copy(cam.quaternion);
    const rigFov = cam.fov;
    cam.position.copy(pose.eye);
    cam.lookAt(pose.look);
    this.filmQ.copy(cam.quaternion);
    if (pose.back > 0) {
      cam.position.lerp(this.rigEye, pose.back);
      cam.quaternion.slerpQuaternions(this.filmQ, this.rigQ, pose.back);
    }
    cam.fov = pose.fov + (rigFov - pose.fov) * pose.back;
    cam.updateProjectionMatrix();
    // (The game's camera puts its own field of view back the next frame.)
    if (pose.back >= 1) cam.fov = rigFov;
  }

  /** The change begins: the whirl and the magic sound (the camera flies up beside the train, see changeFocus). */
  private startChange(to: 'express' | 'own'): void {
    this.changes++;
    this.change = { to, t: 0, swapped: false };
    this.swirl.start(Math.max(this.train.length, this.expressModel!.length));
    this.audio.magic();
  }

  /**
   * While the train changes, the camera flies up to the side of the line
   * (as for the seek-and-find) with the whole train in the picture, the
   * express's engine and every coach, and back to the child's view after.
   */
  private changeFocus(sFront: number): SeekFocus | null {
    const c = this.change;
    if (!c || this.session.state !== 'playing' || this.sim.dwelling || this.lookBack) return null;
    const L = Math.max(this.train.length, this.expressModel!.length);
    const mid = this.route.pointAt(sFront - L / 2);
    const h = this.route.headingAt(sFront - L / 2);
    // A point beyond the second track: the camera goes to the other side, above the scenery.
    const lat = outward(SECOND_SIDE * 14);
    mid.x += -Math.sin(h) * lat;
    mid.z += Math.cos(h) * lat;
    mid.y += 2;
    return { at: mid, radius: L / 2 };
  }

  /** Put the express on the track (keeping the child's train), or the child's train back. */
  private swapTrain(to: 'express' | 'own'): void {
    const express = this.expressModel!;
    if (to === 'express') {
      if (this.train === express) return;
      this.ownTrain = this.train;
      this.showModel(express);
    } else {
      if (this.train !== express) return;
      const own = this.ownTrain ?? this.buildOwn(this.save.data.trainId);
      this.ownTrain = null;
      this.showModel(own);
    }
  }

  /** Nothing of the Christmas world flies about or lies around any more (a new day, switched off). */
  private dropXmas(): void {
    for (const p of this.presents) {
      if (this.thingFocus === p.tap) this.setThingFocus(null);
      p.dispose(this.scene, this.taps);
    }
    this.presents.length = 0;
    this.sleigh.t = -1;
    this.sleigh.group.visible = false;
    this.elves.t = -1;
    this.elves.group.visible = false;
    if (this.thingFocus === this.sleigh.tap || this.thingFocus === this.elves.tap) this.setThingFocus(null);
  }

  /**
   * The Christmas world goes on by itself: Santa's sleigh flies over now and
   * then and drops presents, the elves race the train, the music box plays a
   * carol now and then; presents left far behind go.
   */
  private updateXmas(dt: number, sFront: number): void {
    const here =
      this.transition.world === 'christmas' &&
      this.session.state === 'playing' &&
      this.save.data.settings.features.christmas;
    const frame = this.trainFrame(sFront);
    // (Not during the change and its film: the sleigh flies over in the film's high shot.)
    const busy = !!this.change || this.film.active;
    if (this.sleighPlan.update(dt, here, !this.sleigh.flying && !busy)) {
      this.sleigh.fly(this.xmasRng.sign());
      this.sleighPlan.done();
      this.sleighFlights++;
      this.audio.carol('jingleBells', 0.045);
    }
    this.sleigh.update(dt, frame, this.time);
    this.trail.update(dt, this.sleigh.position, this.sleigh.flying);
    for (const ev of this.sleigh.events.splice(0)) {
      if (ev === 'loop') this.say('santa', 'hohoho', { polite: true });
      if (ev === 'drop') this.dropPresents(DROP_PRESENTS, this.sleigh.position, sFront);
    }
    if (this.sleigh.flying) {
      // Jingle bells, louder the nearer it flies.
      this.bellsLeft -= dt;
      if (this.bellsLeft <= 0) {
        this.bellsLeft = 0.5;
        const d = this.camera.position.distanceTo(this.sleigh.position);
        if (this.audio.sleighBells(0.5, 1 - d / SLEIGH_HEARD_M) > 0) this.xmasBells++;
      }
    }
    // The elves come out of the snow beside the line and race the train.
    if (this.elvesPlan.update(dt, here && this.sim.speed > 4, !this.elves.racing && !busy)) {
      if (this.startElves(sFront)) this.elvesPlan.done();
      else this.elvesPlan.later();
    }
    this.elves.update(
      dt,
      sFront,
      this.sim.speed,
      (s, lat, out) => {
        this.route.pointAt(s, out);
        const h = this.route.headingAt(s);
        out.x += -Math.sin(h) * outward(lat);
        out.z += Math.cos(h) * outward(lat);
        return h;
      },
      this.time,
    );
    for (const ev of this.elves.events.splice(0)) {
      if (ev === 'burst') {
        this.fx.sparkle(this.elves.group.position.clone().setY(1.5));
        this.audio.whoosh();
      }
      if (ev === 'tumble') {
        this.fx.sparkle(this.elves.group.position.clone().setY(1));
        this.audio.tumble();
      }
      if (ev === 'gone' && this.thingFocus === this.elves.tap) this.setThingFocus(null);
    }
    // The presents fall, open, and go once they are far behind and out of sight.
    for (let i = this.presents.length - 1; i >= 0; i--) {
      const p = this.presents[i]!;
      p.update(dt, this.time);
      const behind = sFront - this.train.length - p.s;
      if (p.done || (behind > 30 && (!this.toScreen(p.centre).on || behind > 160))) {
        if (this.thingFocus === p.tap) this.setThingFocus(null);
        p.dispose(this.scene, this.taps);
        this.presents.splice(i, 1);
      }
    }
    // The express's chimney sends up golden sparks as it goes.
    if (this.train === this.expressModel && this.train instanceof SteamTrain && this.sim.speed > 2) {
      this.sparkLeft -= dt;
      if (this.sparkLeft <= 0) {
        this.sparkLeft = 0.35 + Math.random() * 0.5;
        this.sparks.burst(this.train.chimneyTop(tmpV), false, false, 'gold');
      }
    }
    // Now and then a carol on the music box, when nobody is talking.
    if (this.musicPlan.update(dt, here, this.narrator.quietFor > 2 && !this.audio.musicPlaying)) {
      this.musicPlan.done();
      this.audio.carol(MUSIC_BOX[this.carolNo++ % MUSIC_BOX.length]!, 0.04);
    }
  }

  /** Presents fall from `from` onto free spots beside the line ahead, or onto the next platform. */
  private dropPresents(n: number, from: Vector3, sFront: number): number {
    let made = 0;
    const stop = this.route.nextStop(sFront);
    const sv = stop?.kind === 'station' ? this.stationView(stop.pieceId) : undefined;
    const tracks = (this.tracks ??= [...this.route.allPieces(), ...[...this.leftViews].map((v) => v.piece)]);
    const trackGap = (x: number, z: number) => Math.min(...tracks.map((p) => p.path.distanceXZ(x, z)));
    const p = new Vector3();
    for (let k = 0; k < n && this.presents.length < MAX_PRESENTS; k++) {
      let at: Vector3 | null = null;
      let s = 0;
      // Some onto the platform of the station coming up, the rest into the snow beside the line.
      if (sv?.station && stop && stop.s - sFront < 170 && this.xmasRng.chance(0.5)) {
        const info = sv.station;
        const ds = this.xmasRng.pick([-15, -7, 4, 12]) + this.xmasRng.range(-1.5, 1.5);
        const local = info.centre + ds;
        sv.piece.path.pointAt(local, p);
        const h = sv.piece.path.headingAt(local);
        const lat = info.side * PLATFORM_BACK_M;
        at = new Vector3(p.x - Math.sin(h) * lat, p.y + PLATFORM_Y, p.z + Math.cos(h) * lat);
        s = sv.piece.s0 + local;
      }
      for (let tries = 0; !at && tries < 8; tries++) {
        s = sFront + 30 + k * 16 + this.xmasRng.range(0, 30);
        this.route.pointAt(s, p);
        const h = this.route.headingAt(s);
        const lat = outward(this.xmasRng.sign() * this.xmasRng.range(5.5, 9));
        const x = p.x - Math.sin(h) * lat;
        const z = p.z + Math.cos(h) * lat;
        if (trackGap(x, z) > 3.6 && this.site.free(x, z, 1.1) && !this.site.wet(x, z, 1))
          at = new Vector3(x, p.y, z);
      }
      if (!at) continue;
      const start = from.clone().add(new Vector3(this.xmasRng.range(-2, 2), -1, this.xmasRng.range(-2, 2)));
      this.presents.push(new Present(this.scene, this.taps, this.xmasRng, start, at, s));
      made++;
    }
    return made;
  }

  /** The child tapped Santa's sleigh: a loop the loop, "Ho ho ho!", and a shower of presents. */
  private tapSleigh(): void {
    if (!this.sleigh.loop()) return;
    this.sleighLoops++;
    this.narrator.say(phrase('santa', 'hohoho'));
    this.audio.sleighBells(2.4, 1);
    this.dropPresents(SHOWER_PRESENTS, this.sleigh.position, this.sim.s);
    // Then one of the words in turn: Santa, the reindeer, presents, the sleigh.
    const words = [
      ['santa', 'santa'],
      ['santa', 'reindeer'],
      ['santa', 'presents'],
      ['tap', 'sleigh'],
    ] as const;
    const [group, item] = words[this.santaWord++ % words.length]!;
    this.say(group, item as never, { delay: 1.7, polite: true });
  }

  /** The child tapped a present: it opens and a toy jumps out; one the album lacks flies into it. */
  private unwrap(tp: Tappable): void {
    const p = this.presents.find((q) => q.tap === tp);
    if (!p || !p.landed) return;
    const have = this.save.stickers;
    const toy = surpriseFor(have, this.xmasRng, this.lastToy);
    if (!p.unwrap(toy)) return;
    this.lastToy = toy;
    this.toys.push(toy);
    this.presentsOpened++;
    const len = this.audio.unwrap();
    setTimeout(() => this.audio.toy(toy), len * 900);
    const at = p.centre;
    this.fx.sparkle(at.clone().setY(at.y + 1));
    setTimeout(() => this.fx.sparkle(at.clone().setY(at.y + 2.2)), 350);
    this.say('toy', toy, { delay: len + 0.2 });
    if (!have.has(toy) && this.save.data.settings.features.passengers) {
      // Onto the Christmas page of the album, like a traveller's sticker.
      setTimeout(() => {
        const q = this.toScreen(at);
        const from = q.on ? q : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        this.rewards.flySticker(from.x, from.y, STICKER_ART[toy], this.album.button, () =>
          this.stickerLanded(toy),
        );
      }, 900);
    }
  }

  /** The elves burst out of the snow a little ahead, where their lane beside the line is free. */
  private startElves(sFront: number): boolean {
    const tracks = (this.tracks ??= [...this.route.allPieces(), ...[...this.leftViews].map((v) => v.piece)]);
    const j = this.route.junctionS ?? Infinity;
    const p = new Vector3();
    for (const lat of this.xmasRng.chance(0.5) ? [9, -9, 12, -12] : [-9, 9, -12, 12]) {
      let ok = true;
      for (let d = 18; d <= 150 && ok; d += 6) {
        const s = sFront + d;
        if (s > j - 10) break;
        this.route.pointAt(s, p);
        const h = this.route.headingAt(s);
        const x = p.x - Math.sin(h) * outward(lat);
        const z = p.z + Math.cos(h) * outward(lat);
        ok = this.site.free(x, z, 1.8) && !this.site.wet(x, z, 1.5);
        ok &&= Math.min(...tracks.map((q) => q.path.distanceXZ(x, z))) > 4;
      }
      if (!ok) continue;
      this.elves.start(sFront + 18, lat);
      this.elfRaces++;
      return true;
    }
    return false;
  }

  // ---------- the seek-and-find ----------

  /** Now and then the next thing comes along the line: find it a place ahead. */
  private updateSeek(dt: number, sFront: number): void {
    const on = this.save.data.settings.features.seek;
    const moving =
      on && !this.seekThing && this.session.state === 'playing' && this.sim.speed > 3 && !this.film.active;
    if (this.seekPlanner.update(dt, moving) && moving) {
      if (this.placeSeek(sFront)) this.seekPlanner.placed();
      else this.seekPlanner.later();
    }
    const t = this.seekThing;
    if (!t) return;
    t.view.update(dt, this.time);
    const p = this.toScreen(t.view.position);
    const inSight = p.on && !t.found && t.view.group.visible;
    this.rewards.seekInSight(inSight);
    // With a controller, its focus goes onto the thing when it comes in sight.
    if (inSight && this.pad.kind && !this.thingFocus) this.setThingFocus(t.tp);
    // In sight: a pulsing ring and sparkles round it (the controller's ring does instead), and
    // after a few seconds a finger shows how to tap it.
    t.sight = inSight ? t.sight + dt : 0;
    const padRing = this.thingFocus === t.tp;
    this.rewards.markSeek(p.x, p.y, inSight && !padRing, t.sight > SEEK_HAND_S);
    t.sparkle -= dt;
    if (inSight && t.sparkle <= 0) {
      t.sparkle = SEEK_SPARKLE_S;
      this.fx.sparkle(t.view.position);
    }
    // Gone by, behind the train and out of sight: it goes (and so does its bubble).
    const behind = sFront - this.train.length - t.s;
    if (behind > 30 && (!p.on || behind > 160)) this.dropSeek();
  }

  /**
   * A place for the thing ahead, where nothing stands in its way: beside the
   * line already laid, or beyond the junction on the branch picked now (if
   * the child picks the other one, it simply goes by out there).
   */
  private placeSeek(sFront: number): boolean {
    const j = this.route.junctionS ?? Infinity;
    const station = this.route.nextStop(sFront)?.s ?? Infinity;
    const ahead = [...this.route.chain, this.route.chosenCandidate()];
    const tracks = (this.tracks ??= [...this.route.allPieces(), ...[...this.leftViews].map((v) => v.piece)]);
    const trackGap = (x: number, z: number) => Math.min(...tracks.map((p) => p.path.distanceXZ(x, z)));
    const sides = this.rewardRng.chance(0.5) ? [1, -1] : [-1, 1];
    // Level crossings ahead: the camera flies to those, so the thing comes well away from them.
    const crossings = ahead
      .filter((p): p is Piece => !!p && p.crossingS !== undefined)
      .map((p) => p.s0 + p.crossingS!);
    for (let s = sFront + 95; s <= sFront + 200; s += 12) {
      // Not where the train stops at a station, nor right at the junction's switch, nor by a crossing.
      if (Math.abs(s - station) < 80 || Math.abs(s - j) < 20) continue;
      if (crossings.some((c) => Math.abs(s - c) < SEEK_CROSSING_M)) continue;
      const { piece, local } = this.route.locate(s);
      if (!ahead.includes(piece) || !this.views.get(piece.spec.id)?.ready) continue;
      // Not on a world's big moment: its film has the camera there.
      if (piece.scenic) continue;
      if (
        inRange(piece.tunnel, local, 20) ||
        inRange(piece.bridge, local, 10) ||
        inRange(piece.viaduct, local, 10)
      )
        continue;
      const kind: SeekKind = SEEK[piece.spec.world];
      const motion = SEEK_MOTION[kind];
      const room = SEEK_ROOM[kind];
      const p = piece.path.pointAt(local);
      const h = piece.path.headingAt(local);
      const fx = Math.cos(h);
      const fz = Math.sin(h);
      for (const side of sides)
        for (const lat of motion === 'water'
          ? [26, 34, 44]
          : motion === 'ground'
            ? [14, 18, 24]
            : [16, 22, 28]) {
          const x = p.x - fz * side * lat;
          const z = p.z + fx * side * lat;
          let ok: boolean;
          if (motion === 'ground') {
            ok = true;
            for (let k = 0; k <= LANE_M + 4 && ok; k += 4) {
              const qx = x + fx * k;
              const qz = z + fz * k;
              ok =
                this.site.free(qx, qz, room) && !this.site.wet(qx, qz, room) && trackGap(qx, qz) > room + 5;
            }
          } else if (motion === 'air') {
            // Nothing tall where it flies: no building, hill or mountain under its circle.
            ok =
              trackGap(x, z) > Math.min(room, lat) * 0.5 &&
              this.site.near(x, z, room + 2).every((d) => d.kind !== 'big' && d.kind !== 'tunnel');
          } else {
            ok =
              this.site.wet(x, z, room) &&
              this.site.wet(x + fx * 10, z + fz * 10, 3) &&
              this.site.wet(x - fx * 10, z - fz * 10, 3);
          }
          if (!ok) continue;
          const view = new SeekView(kind, new Vector3(x, 0, z), h);
          this.scene.add(view.group);
          const tp = this.taps.add(view.group, kind, {
            radius: view.radius,
            motion: motion === 'ground' ? 'jump' : 'none',
          });
          this.seekThing = {
            view,
            tp,
            s,
            world: piece.spec.world,
            found: false,
            sight: 0,
            foundAt: 0,
            sparkle: 0,
          };
          this.rewards.showSeek(STICKER_ART[kind]);
          this.audio.bubble();
          return true;
        }
    }
    return false;
  }

  /**
   * The child tapped the cloud (or pressed the controller's bottom button with
   * nothing else to do): the voice says what to find, and an arrow from the
   * cloud shows which way to look (to the thing, or to where it will come).
   */
  private askSeek(): void {
    const t = this.seekThing;
    if (!t || t.found) return;
    this.unlockAudio();
    this.seekAsked++;
    this.say('find', t.view.kind);
    const p = this.toScreen(t.view.position);
    if (p.on) this.rewards.pointSeek(p.x, p.y);
    else {
      // Off the picture: towards the side of the screen it lies on (ahead counts as up).
      const ahead = this.camera.getWorldDirection(new Vector3());
      const to = t.view.position.clone().sub(this.camera.position);
      const right = new Vector3().crossVectors(ahead, this.camera.up).normalize();
      const x = to.dot(right);
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.rewards.pointSeek(x > 0 ? w * 0.92 : w * 0.08, h * 0.45);
    }
  }

  /**
   * What the camera keeps in the picture for the seek-and-find: the thing,
   * from when it comes near until it has gone by the train, or a moment after
   * the child found it.
   */
  private seekFocus(sFront: number): SeekFocus | null {
    const t = this.seekThing;
    if (!t || this.session.state !== 'playing') return null;
    if (t.found && this.time - t.foundAt > SEEK_SHOT_AFTER_S) return null;
    const ahead = t.s - sFront;
    if (ahead > SEEK_SHOT_AHEAD || ahead < -this.train.length - SEEK_SHOT_BEHIND) return null;
    return { at: t.view.position.clone(), radius: t.view.radius };
  }

  /** The child tapped the thing: its sticker flies into the album. */
  private foundSeek(): void {
    const t = this.seekThing;
    if (!t || t.found) return;
    t.found = true;
    t.foundAt = this.time;
    this.seeksFound++;
    this.rewards.hideSeek(true);
    const p = this.toScreen(t.view.position);
    const from = p.on ? p : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const id = SEEK[t.world];
    this.rewards.flySticker(from.x, from.y, STICKER_ART[id], this.album.button, () => this.stickerLanded(id));
  }

  private dropSeek(): void {
    const t = this.seekThing;
    if (!t) return;
    this.seekThing = null;
    if (this.thingFocus === t.tp) this.setThingFocus(null);
    this.taps.remove(t.tp);
    t.view.dispose();
    if (!t.found) this.rewards.hideSeek(false);
  }

  /** Everyone leaves (a new day, travellers switched off). */
  private dropRiders(): void {
    this.passengers.clear();
    this.boardingRider = null;
    this.rewards.hideBubble();
    this.showRiders();
  }

  private showRiders(): void {
    this.rewards.setRiders(this.passengers.riders);
    this.hud.layoutChanged = true;
  }

  /**
   * The door button shows at a station: the traveller waiting there may want
   * to ride to another world. A bubble with that world pops up over them.
   */
  private offerRide(pieceId: number): void {
    if (this.offeredAt === pieceId) return;
    this.offeredAt = pieceId;
    const v = this.stationView(pieceId);
    const look = v?.travellerLook;
    if (!v || !look || !v.travellerOutside || this.session.state !== 'playing') return;
    const have = this.save.stickers;
    const f = this.save.data.settings.features;
    const here = v.piece.spec.world;
    const missing = (w: WorldId) => travellerStickers(w, f.seek).filter((id) => !have.has(id)).length;
    // Only where a junction from here can lead (the Christmas world from the mountains only).
    const open = this.openWorlds.filter((w) => w === here || reachable(w, here));
    let rider: Rider | null;
    if (look.friend) {
      // A friend from the favourite world: off to a world the child seldom rides in (only one friend at a time).
      if (!f.friend || this.passengers.friendAboard) return;
      const home = friendHome(look.friend);
      const dest = friendDest(home, here, open, this.save.data.worldStations, this.rewardRng);
      rider = dest ? this.passengers.board(here, look, [dest]) : null;
    } else
      rider = this.passengers.board(
        here,
        look,
        open,
        // Rather to a world whose page still lacks a traveller's sticker (much rather, with the pull on).
        (w) => missing(w) === 0,
        f.pull ? (w) => pullWeight(missing(w)) : undefined,
      );
    if (!rider) return;
    // With the pull on, the sticker they will bring is settled now: their bubble shows its gap.
    let gap: StickerId | null = null;
    if (f.pull) {
      rider.gift = stickerFor(rider.dest, have, this.rewardRng, f.seek);
      if (!have.has(rider.gift)) gap = rider.gift;
    }
    this.boardingRider = rider;
    this.rewards.showBubble(rider.dest, gap ? { id: gap, art: STICKER_ART[gap] } : null);
    this.audio.bubble();
  }

  /** Who waits at the next station ahead: a friend's kind, 'traveller', or null (none built yet). */
  private waitingAhead(): string | null {
    const stop = this.sim.stop ?? this.route.nextStop(this.sim.s - this.train.length / 2);
    const look = stop ? this.stationView(stop.pieceId)?.travellerLook : null;
    return look ? (look.friend ?? 'traveller') : null;
  }

  /**
   * Who waits on the platform of a station being built: the traveller `look`,
   * or now and then a friend from the favourite world (see lure.ts).
   */
  private waitingLook(piece: Piece, look: TravellerLook): TravellerLook {
    const f = this.save.data.settings.features;
    if (!f.friend || !f.passengers || this.passengers.friendAboard) return look;
    const fav = favouriteWorld(this.save.data.worldStations);
    if (!fav) return look;
    const rng = new Rng((piece.spec.seed ^ 0x5f1e4d) >>> 0);
    if (!this.friendNext && !rng.chance(FRIEND_CHANCE)) return look;
    this.friendNext = false;
    return { ...look, friend: FRIEND[fav] };
  }

  /** The traveller with the bubble walks into the train: the bubble flies up to their badge. */
  private updateBoarding(): void {
    const r = this.boardingRider;
    if (!r) return;
    const v = this.sim.stop ? this.stationView(this.sim.stop.pieceId) : undefined;
    const who = v?.travellerOutside;
    if (!v || v.travellerIn || !who) {
      this.riderIn();
      return;
    }
    const head = who.getWorldPosition(tmpV);
    head.y += BUBBLE_UP;
    const p = this.toScreen(head);
    this.rewards.placeBubble(p.x, p.y, p.on);
  }

  private riderIn(): void {
    const r = this.boardingRider;
    this.boardingRider = null;
    if (!r) return;
    this.showRiders();
    const badge = this.rewards.badge(r.id);
    badge?.classList.add('waiting');
    this.rewards.flyBubble(badge, () => badge?.classList.remove('waiting'));
    // Where they go, simply: "To the mountains!" (the parent says "ujo ide do hôr").
    this.say('dest', r.dest, { polite: true });
  }

  /** A point in the scene on screen (CSS pixels), and whether it is in front of the camera and on screen. */
  private toScreen(p: Vector3): { x: number; y: number; on: boolean } {
    this.camera.updateMatrixWorld();
    const v = p.clone().project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + ((v.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - v.y) / 2) * rect.height,
      on: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05,
    };
  }

  /** The doorway the camera shows at a station (the first of those it frames). */
  private mainDoor(doors: Vector3[]): number {
    const focus = this.doorFocus(this.sim.s);
    const s = focus ? focusDoors(focus, this.rig.screen.aspect)[0] : undefined;
    const mid = this.route.pointAt(s ?? this.sim.s - this.train.length / 2);
    let best = 0;
    for (let i = 1; i < doors.length; i++)
      if (doors[i]!.distanceToSquared(mid) < doors[best]!.distanceToSquared(mid)) best = i;
    return best;
  }

  /**
   * A traveller got off in their world and waves from the platform: "Thank
   * you!", and a sticker of that world flies from their hand into the album.
   */
  private thanks(r: Rider, at: Vector3): void {
    // A reply to what just happened (the doors' word has long ended): not left waiting behind other words.
    // A friend hops for joy in the world it wanted to see.
    if (r.look.friend) {
      this.friendsHappy++;
      this.audio.cheer();
      this.say('passenger', 'hooray');
    } else this.say('passenger', 'thanks');
    const have = this.save.stickers;
    const id =
      r.gift && !have.has(r.gift)
        ? r.gift
        : stickerFor(r.dest, have, this.rewardRng, this.save.data.settings.features.seek);
    const p = this.toScreen(at.clone().setY(at.y + HAND_UP));
    const from = p.on ? p : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    this.audio.bubble();
    this.rewards.flySticker(from.x, from.y, STICKER_ART[id], this.album.button, () => this.stickerLanded(id));
  }

  /** A sticker reached the album: in it goes, and a full page unlocks its train. */
  private stickerLanded(id: StickerId): void {
    const res = this.save.addSticker(id);
    this.stickersGiven++;
    if (!this.album.isOpen) this.album.show(stickerWorld(id));
    this.album.bump();
    this.album.refresh();
    this.audio.sticker();
    this.say('sticker', id, { polite: true });
    if (res.unlocked.length) {
      this.unlockQueue.push(...res.unlocked);
      this.nextCelebration();
    }
  }

  /** A new train in the depot: rays, confetti, its horn and its name, then it drives into the depot. */
  private nextCelebration(): void {
    if (this.celebrating) return;
    const id = this.unlockQueue.shift();
    if (!id) return;
    this.celebrating = true;
    this.celebrations++;
    this.picker.refresh();
    this.audio.fanfare();
    this.say('train', id, { delay: 1.6, polite: true });
    this.rewards.celebrate(iconFor(trainSet(id)), this.picker.target, () => {
      this.celebrating = false;
      this.picker.refresh();
      this.nextCelebration();
    });
  }

  // ---------- events ----------

  private onCommit(take: Piece, from: WorldId, _branch: Branch): void {
    this.views.get(take.spec.id)?.setHighlight('none');
    // Travellers heading for this world glow: they get off at its next station.
    this.rewards.arriving(take.spec.kind === 'depot' ? null : take.spec.world);
    // The album opens at the page of the world the train is in.
    if (!this.album.isOpen) this.album.show(take.spec.world);
    this.spark(true, 0);
    // Into another world (by the branch, or straight on out of a side world the parent switched off).
    if (take.spec.kind !== 'depot' && take.spec.world !== from) {
      this.transition.enter(take.spec.world, take.s0, this.sim.s);
      const first = this.save.visit(take.spec.world);
      this.hud.popWorld(take.spec.world);
      if (first) setTimeout(() => this.audio.discover(), 1400);
      // The new world's name (after the discovery tune the first time).
      this.say('world', take.spec.world, { delay: first ? 2.3 : 0.4, polite: true });
      // Christmas: Jingle Bells on the music box as the train rolls in.
      if (take.spec.world === 'christmas')
        setTimeout(() => this.audio.carol('jingleBells', 0.05), first ? 3600 : 1800);
    }
    this.showWorlds(take.spec.world);
  }

  private stationView(pieceId: number): PieceView | undefined {
    return this.views.get(pieceId);
  }

  private onSimEvent(e: SimEvent): void {
    switch (e.type) {
      case 'arrive': {
        // Standing at the platform: the camera turns to the doors (see doorFocus), the
        // chime plays, then the parent's recorded announcement for this world if there is one.
        const sv = this.stationView(e.stop.pieceId);
        // The Christmas world: the big tree by the station lights up as the train comes in.
        if (sv?.festive) {
          sv.arrive();
          this.audio.treeLights();
        }
        this.doorSide = sv?.station?.side ?? 1;
        // The traveller waiting there steps over beside the door the camera turns to.
        if (sv?.station) {
          const { doors, inside } = this.train.doorways(sv.station.side, PLATFORM_Y);
          const k = this.mainDoor(doors);
          if (doors[k]) {
            const out = inside[k]!.clone().setY(0).normalize().negate();
            // Beside the door on the side away from the middle of the train (where the roof's column stands).
            const along = new Vector3(-out.z, 0, out.x);
            const mid = this.route.pointAt(this.sim.s - this.train.length / 2);
            if (along.dot(tmpV.copy(doors[k]!).sub(mid)) < 0) along.negate();
            sv.travellerTo(
              doors[k]!.clone().addScaledVector(out, TRAVELLER_OUT).addScaledVector(along, TRAVELLER_ASIDE),
            );
          }
        }
        const gong = this.audio.gong();
        const clip = this.clips.get(e.stop.pieceId);
        const len = clip ? this.audio.playBuffer(clip, gong - 0.3) : 0;
        const announcement = gong + (len ? len + 0.4 : 0);
        // No English word over the chime and the announcement; the door button comes after them.
        this.narrator.hold(announcement);
        this.sim.extendAnnouncement(announcement + DOOR_BUTTON_AFTER_S);
        this.steamHiss(1.4);
        break;
      }
      case 'awaitOpen':
        this.hud.showDoor('open');
        this.say('station', 'openDoors', { polite: true });
        this.offerRide(e.stop.pieceId);
        break;
      case 'remind':
        this.say('station', e.prompt === 'open' ? 'openDoors' : 'closeDoors', { polite: true });
        break;
      case 'doorsOpen':
        this.doorTarget = 1;
        this.audio.doors(true);
        this.say('station', 'doorsOpening');
        this.stationServed(this.stationView(e.stop.pieceId)?.piece.spec.world ?? this.transition.world);
        break;
      case 'boarding': {
        const v = this.stationView(e.stop.pieceId);
        if (v?.station) {
          const { doors, inside } = this.train.doorways(v.station.side, PLATFORM_Y);
          // Travellers who wanted to come here get off first, through the door the camera shows.
          const off = this.passengers.alight(v.piece.spec.world);
          if (off.length) this.showRiders();
          v.board(
            doors,
            inside,
            off.map((r) => ({ look: r.look, onWave: (at: Vector3) => this.thanks(r, at) })),
            this.mainDoor(doors),
          );
        }
        break;
      }
      case 'awaitClose':
        this.hud.showDoor('close');
        this.say('station', 'closeDoors', { polite: true });
        break;
      case 'doorsClose':
        this.doorTarget = 0;
        this.audio.doors(false);
        this.say('station', 'doorsClosing');
        break;
      case 'depart':
        // A traveller who had not quite got on by now rides along all the same.
        if (this.boardingRider) this.riderIn();
        // The Christmas express rings its bell as it pulls out.
        if (this.train === this.expressModel) this.audio.locoBell();
        // The driver mode: the doors are shut, now the child starts the train.
        if (this.mode === 'driver') {
          this.waitForStart();
          break;
        }
        this.steamHiss(1.8);
        this.say('control', 'go', { polite: true });
        break;
      case 'awaitGate':
        this.atGate(e.gate);
        break;
      case 'gateHint':
        if (e.gate.kind === 'signal') this.say('driver', 'redLight', { polite: true });
        if (e.gate.kind === 'junction') this.say('driver', 'leftOrRight', { polite: true });
        break;
      case 'gateGo':
        if (e.gate === this.startGate) this.startGate = null;
        if (this.thingFocus?.kind === 'signal') this.setThingFocus(null);
        break;
      case 'resume':
        this.hud.setStopped(false);
        // At a station the train still waits for the doors.
        if (this.sim.dwelling) break;
        this.steamHiss(0);
        this.say('control', 'go', { polite: true });
        break;
      case 'depot':
        this.fallAsleep();
        break;
      default:
        break;
    }
  }

  /** Steam trains let off steam when they stop and start (sound, and white clouds for `seconds`). */
  private steamHiss(seconds: number): void {
    if (this.train.electric) return;
    this.audio.steamHiss();
    if (seconds > 0 && this.train instanceof SteamTrain) this.train.letOffSteam(seconds);
  }

  /** Everyone got off and on: the close-doors button may show. */
  private checkBoarded(): void {
    if (this.sim.phase !== 'boarding' || !this.sim.stop) return;
    const v = this.stationView(this.sim.stop.pieceId);
    if (v && !v.boarded) return;
    for (const ev of this.sim.boarded()) this.onSimEvent(ev);
  }

  /** The doors to show close up while the train stands at a station (null otherwise). */
  private doorFocus(sFront: number): DoorFocus | null {
    if (!this.sim.dwelling || this.sim.stop?.kind !== 'station') return null;
    const s = this.train.doorS(sFront);
    if (!s.length) return null;
    return {
      side: this.doorSide < 0 ? -1 : 1,
      s,
      mid: sFront - this.train.length / 2,
      ...this.train.doorFrame,
    };
  }

  private async prefetchClip(pieceId: number): Promise<void> {
    const piece = this.route.allPieces().find((p) => p.spec.id === pieceId);
    if (!piece) return;
    const rec = await this.recordings.get(piece.spec.world);
    const buf = rec ? await this.audio.decodeClip(rec.blob) : null;
    if (buf) this.clips.set(pieceId, buf);
  }

  private spark(big: boolean, which: number): void {
    // Steam trains have no pantograph: a puff of smoke instead of a spark.
    if (this.train instanceof SteamTrain) {
      if (big) this.train.puff(false);
      return;
    }
    const p = this.train.contactPoint(which, this.ownTrack, this.sim.s, tmpV);
    // Red, green and gold under the Christmas world's wire.
    const festive = this.route.locate(this.sim.s).piece.spec.world === 'christmas';
    this.sparks.burst(p, big, true, festive ? 'christmas' : 'electric');
    this.audio.spark(big);
    if (big) this.pad.rumble(0.7, 0.3, 160);
  }

  // ---------- loop ----------

  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer.connect(document);
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  /** Load the parent's recorded announcement for the station ahead, so it is ready when the train stops. */
  private approachStation(stop: ReturnType<Route['nextStop']>): void {
    if (!stop || stop.kind !== 'station' || stop.pieceId === this.prefetchedStation || this.sim.dwelling)
      return;
    const dist = stop.s + this.train.length / 2 - this.sim.s;
    if (dist <= 0 || dist > STATION_PREFETCH_M) return;
    this.prefetchedStation = stop.pieceId;
    void this.prefetchClip(stop.pieceId);
  }

  /** Rolling into a tunnel or onto a bridge or viaduct. */
  private noticeTrack(sFront: number, tunnelFront: boolean): void {
    if (tunnelFront && !this.inTunnel) this.travelWord('tunnel');
    this.inTunnel = tunnelFront;
    const { piece, local } = this.route.locate(sFront - 2);
    const bridge = inRange(piece.bridge, local) || inRange(piece.viaduct, local);
    if (bridge && !this.onBridge) this.travelWord('bridge');
    this.onBridge = bridge;
  }

  /**
   * The camera takes its tunnel view from a little before the portal until
   * the spot behind the train where it stands is out again, so its glide in
   * and out happens in the open (see CameraRig.update).
   */
  private tunnelShot(sFront: number): boolean {
    for (let s = sFront + TUNNEL_SHOT_AHEAD; s >= sFront - this.train.length - TUNNEL_SHOT_BEHIND; s -= 4)
      if (this.inTunnelAt(s)) return true;
    return false;
  }

  private inTunnelAt(s: number): boolean {
    const { piece, local } = this.route.locate(s);
    return inRange(piece.tunnel, local, 1);
  }

  private frame(timestamp: number): void {
    const t0 = performance.now();
    this.timer.update(timestamp);
    const raw = this.timer.getDelta();
    // Real time, so the parent menu's sample is heard while the game is paused.
    this.narrator.update(Math.min(0.1, raw));
    // The controller works in the parent menu and over the night screen too.
    this.frames++;
    this.pad.poll(Math.min(0.1, raw));
    // With a controller, the menu open now shows where its focus is.
    if (this.pad.kind) {
      if (this.parentMenu.isOpen) this.navs.parent.refresh();
      else if (this.modePicker.isOpen) this.navs.mode.refresh();
      else if (this.workshop.isOpen) this.navs.workshop.refresh();
      else if (this.album.isOpen) this.navs.album.refresh();
      else if (this.picker.isOpen) this.navs.depot.refresh();
    }
    const dt = this.paused ? 0 : Math.min(0.1, raw);
    if (this.asleepFor >= 0) {
      const before = this.asleepFor;
      this.asleepFor += dt;
      this.goodNight(before, this.asleepFor);
      // Once the night overlay covers everything, stop drawing to save the battery.
      if (this.asleepFor > SLEEP_DRAW_S) return;
    }
    this.time += dt;
    this.measure(raw);

    // Simulation.
    if (this.session.update(dt)) {
      this.route.requestDepot();
      this.hud.showJunction(null);
    }
    if (this.session.state === 'homeward') {
      this.route.tryDepotNow(this.sim.s);
      if (this.sim.doorPrompt && this.sim.reminders >= SLEEP_AT_STATION_REMINDERS) this.sleepAtStation();
    }
    const stop = this.route.nextStop(this.sim.s - this.train.length / 2);
    this.approachStation(stop);
    const gate = this.mode === 'driver' ? this.nextGate() : null;
    for (const ev of this.sim.update(this.trainFrozen ? 0 : dt, stop, this.train.length / 2, gate))
      this.onSimEvent(ev);
    this.checkBoarded();
    this.hud.showDoor(this.bigPrompt(), this.sim.reminders > 0 || this.sim.gateHints > 0);
    this.hud.junctionUrgent(this.sim.gate?.kind === 'junction');
    this.paintSignals();
    const tc = performance.now();
    this.route.update(this.sim.s);
    this.maxCommitMs = Math.max(this.maxCommitMs, performance.now() - tc);

    const sFront = this.sim.s;
    const j = this.route.junctionS;
    const toJ = j === null ? Infinity : j - sFront;
    const showJunction = this.updateJunctionUi(toJ);

    // Sparks: random, and where the pantographs pass section insulators.
    if (this.sim.speed > 2 && this.train.electric) {
      this.nextSpark -= dt;
      if (this.nextSpark <= 0) {
        this.spark(false, Math.floor(Math.random() * 4));
        this.nextSpark = 2.5 + Math.random() * 4.5;
      }
    }
    this.checkInsulators();

    this.doors +=
      Math.sign(this.doorTarget - this.doors) * Math.min(Math.abs(this.doorTarget - this.doors), dt * 1.4);
    const tunnelFront = this.inTunnelAt(sFront - 2);
    const tunnelAny = tunnelFront || this.inTunnelAt(sFront - this.train.length);
    this.noticeTrack(sFront, tunnelFront);

    // Environment: on the way home at the end of the day, dusk falls.
    if (this.session.state !== 'playing') this.dusk = Math.min(1, this.dusk + dt / DUSK_S);
    const env =
      this.dusk > 0 ? duskEnv(this.transition.envAt(sFront), this.dusk) : this.transition.envAt(sFront);
    const fog = this.scene.fog as Fog;
    rgb(env.fog, fog.color);
    fog.near = env.fogNear;
    fog.far = env.fogFar;
    rgb(env.hemiSky, this.hemi.color);
    rgb(env.hemiGround, this.hemi.groundColor);
    // Falling asleep in the depot: the lights slowly go down.
    // Asleep in the depot: the train's lights go out first, then the hall's.
    const dim = this.asleepFor >= 0 ? (this.asleepFor < HALL_OFF_S ? 0.6 : 0.22) : 1;
    const trainLit = this.asleepFor < 0 || this.asleepFor < TRAIN_OFF_S;
    this.hemi.intensity = env.hemiIntensity * (tunnelAny ? 0.55 : 1) * dim;
    rgb(env.sun, this.sun.color);
    this.sun.intensity = env.sunIntensity * dim;
    // Land and water are not blended here: each piece keeps its world's colours (ground field, paintWater).

    this.train.update({
      track: this.ownTrack,
      sFront,
      dt,
      time: this.time,
      speed: this.sim.speed,
      doors: this.doors,
      doorSide: this.doorSide,
      night: trainLit ? Math.max(env.night, this.dusk) : 0,
      tunnel: trainLit && dim === 1 && tunnelAny ? 1 : 0,
    });
    const front = this.train.front.position;
    this.ground.position.set(
      Math.round(front.x / GROUND_TILE) * GROUND_TILE,
      0,
      Math.round(front.z / GROUND_TILE) * GROUND_TILE,
    );
    this.sun.target.position.copy(front);
    this.sun.position.copy(front).addScaledVector(this.sky.sunDir, REAL_ON ? 200 : 120);
    if (this.sun.position.y < front.y + 25) this.sun.position.y = front.y + 25;

    if (this.train instanceof SteamTrain) {
      // The engine's "ch-ch" follows the puffs from the chimney.
      const beats = Math.min(2, this.train.takeBeats());
      for (let i = 0; i < beats; i++) this.audio.chuff(this.sim.speed);
    }
    if (this.hud.layoutChanged) this.updateScreen();
    const c = this.route.candidates;
    this.rig.update(dt, {
      route: this.route,
      sFront,
      trainLength: this.train.length,
      inTunnel: this.tunnelShot(sFront),
      front,
      junction: showJunction && j !== null && c?.turn ? { s: j, branches: [c.straight, c.turn] } : null,
      doors: this.doorFocus(sFront),
      seek: this.seekFocus(sFront) ?? this.changeFocus(sFront),
      extra: this.extraInShot(sFront),
      crossing: this.crossingFocus(sFront),
    });
    this.checkMoment(sFront);
    if (this.film.active) this.applyFilm(dt, sFront);
    this.momentSound(dt, sFront);
    if (this.lookBack) this.aimBack(sFront);
    if (this.inspect) this.aimAt(this.inspect, sFront);
    this.trackCamera(front, dt);
    XMAS_TRAIN_S.value = sFront - 3;
    this.trainSound(front);
    this.updateChange(dt, sFront);
    this.updateXmas(dt, sFront);
    this.updateBoarding();
    this.updateSeek(dt, sFront);
    this.updateThingFocus(dt);
    this.sky.update(env, this.camera.position, front, dt);
    this.weather.update(env, this.camera.position, front, this.route.headingAt(sFront), dt);
    this.updateOncoming(dt, sFront, dim < 1 ? 0 : env.night, fog.far);
    this.updateCrossings(dt, sFront, fog.far);
    this.sparks.update(
      dt,
      this.train.contactPoint(0, this.ownTrack, sFront, tmpV),
      env.night,
      this.train.electric ? this.sim.speed : 0,
    );
    this.taps.update(dt, this.time);
    MAT_TIME.value = this.time;
    this.fx.update(dt);
    this.buildPending();
    for (const v of this.views.values()) v.update(dt, this.time, sFront);
    for (const v of this.leftViews) v.update(dt, this.time, sFront);
    this.updateSwitch(dt);
    // What the train has left goes only once it is behind it and out of the picture.
    this.recycler.update(sFront - this.train.length, this.camera, fog.far);
    this.updateLand();
    if (this.real) {
      LAND.points = this.fieldNow;
      // Beyond the branches planned so far, the land is already shaped where the line will likely go.
      const cand = this.route.candidates;
      if (cand !== this.realFrontier) {
        this.realFrontier = cand;
        LAND.remove(AHEAD_OWNER);
        const ends = (cand ? [cand.straight, cand.turn] : [this.route.chain[this.route.chain.length - 1]])
          .filter((p): p is Piece => !!p && isReal(p.spec.world))
          .flatMap((p) => aheadSegments(p.spec.end));
        LAND.add(AHEAD_OWNER, ends);
      }
      this.real.update(this.camera, env, this.sky.sunDir, dt);
    }
    this.audio.update(
      dt,
      this.sim.speed,
      this.transition.world,
      this.weather.rainNow,
      tunnelFront,
      this.train.electric,
    );

    this.gpuBegin();
    this.renderer.render(this.scene, this.camera);
    this.gpuEnd();
    this.maxFrameMs = Math.max(this.maxFrameMs, performance.now() - t0);
  }

  /**
   * GPU time of each frame where the browser can measure it (performance
   * checks of the landscape preview: `__metro.gpu()`; WebKit has no timer queries).
   */
  private gpuTimer: {
    ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
    gl: WebGL2RenderingContext;
    pending: WebGLQuery[];
    current: WebGLQuery | null;
    samples: number[];
  } | null = null;

  private gpuBegin(): void {
    const t = this.gpuTimer;
    if (!t) return;
    const q = t.gl.createQuery();
    if (!q) return;
    t.gl.beginQuery(t.ext.TIME_ELAPSED_EXT, q);
    t.current = q;
  }

  private gpuEnd(): void {
    const t = this.gpuTimer;
    if (!t?.current) return;
    t.gl.endQuery(t.ext.TIME_ELAPSED_EXT);
    t.pending.push(t.current);
    t.current = null;
    while (t.pending.length) {
      const q = t.pending[0]!;
      if (!t.gl.getQueryParameter(q, t.gl.QUERY_RESULT_AVAILABLE)) break;
      t.pending.shift();
      if (!t.gl.getParameter(t.ext.GPU_DISJOINT_EXT))
        t.samples.push(t.gl.getQueryParameter(q, t.gl.QUERY_RESULT) / 1e6);
      t.gl.deleteQuery(q);
      if (t.samples.length > 600) t.samples.shift();
    }
  }

  /**
   * Trains coming the other way: new ones appear far ahead and out of sight,
   * every one runs along the second track, greets ours as they meet, answers
   * the child's horn, and goes once it is behind ours and out of sight.
   */
  private updateOncoming(dt: number, sFront: number, night: number, fogFar: number): void {
    // Where there is no overhead line, only steam trains come the other way.
    this.traffic.only = WORLDS[this.transition.world].steam ? STEAM_IDS : null;
    // A lift bridge goes up for a ship only if no train coming the other way will reach it
    // meanwhile, and no new one sets off while it is up (see scenic/coast.ts).
    let liftBusy = false;
    for (const v of this.views.values()) {
      const lift = v.moment?.lift;
      if (!lift) continue;
      const at = v.piece.s0 + lift.s;
      lift.allowed = this.traffic.trains.every((t) => tailS(t) < at - 25 || frontS(t) - at > 260);
      liftBusy ||= lift.busy;
    }
    const events = this.traffic.update(dt, {
      ourS: sFront,
      ourFront: this.train.front.position,
      ourLength: this.train.length,
      line: () => (liftBusy ? null : oncomingLine(this.route, this.behind, this.session.state !== 'playing')),
      inSight: (t) => !outOfSight(this.oncomingBounds(t), this.camera, fogFar),
      hasTrack: (p) => this.shown.has(p),
    });
    for (const ev of events) this.onTraffic(ev);
    for (const v of this.oncoming.values()) {
      const t = v.train;
      const { piece, local } = t.line.locate(t.u);
      const tunnel = inRange(piece.tunnel, piece.path2.baseS(local), 1) ? 1 : 0;
      v.model.update({
        track: v.track,
        sFront: -t.u,
        dt,
        time: this.time,
        speed: t.speed,
        doors: 0,
        doorSide: 1,
        night,
        tunnel,
      });
      if (v.model instanceof SteamTrain) v.model.takeBeats();
      // Electric trains spark on their wire too (without lighting up the scene).
      if (v.model.electric && t.speed > 2) {
        v.nextSpark -= dt;
        if (v.nextSpark <= 0) {
          v.nextSpark = 2.5 + Math.random() * 4.5;
          this.sparks.burst(
            v.model.contactPoint(Math.floor(Math.random() * 4), v.track, -t.u, tmpV),
            false,
            false,
          );
          if (t.dist < ONCOMING_SPARK_HEARD_M) this.audio.spark(false);
        }
      }
    }
    // The next train's model is built ahead of time, while nothing else is going on.
    if (this.traffic.due < ONCOMING_PREPARE_S && !this.oncomingPool.has(this.traffic.upcoming)) {
      const id = this.traffic.upcoming;
      this.oncomingPool.give(id, this.buildOncoming(id));
    }
  }

  private onTraffic(ev: TrafficEvent): void {
    switch (ev.type) {
      case 'spawn': {
        const t = ev.train;
        const model = this.oncomingPool.take(t.setId) ?? this.buildOncoming(t.setId);
        model.group.visible = model.effects.visible = true;
        model.flashes = model.peakGlow = 0;
        this.scene.add(model.group, model.effects);
        const tap = this.taps.add(model.group, 'oncoming', { radius: 4, motion: 'none' });
        this.oncoming.set(t.id, { train: t, model, track: secondTrack(t.line), tap, nextSpark: 2 });
        break;
      }
      case 'greet':
      case 'answer': {
        const v = this.oncoming.get(ev.train.id);
        if (v) this.otherHorn(v);
        break;
      }
      case 'gone': {
        const v = this.oncoming.get(ev.train.id);
        if (v) this.releaseOncoming(v);
        break;
      }
      default:
        break;
    }
  }

  private buildOncoming(setId: string): TrainBase {
    const set = trainSet(setId);
    return set.kind === 'steam' ? new SteamTrain(set, ONCOMING_LOOK) : new TrainModel(set, ONCOMING_LOOK);
  }

  /** A train coming the other way has gone: its model waits for the next one. */
  private releaseOncoming(v: OncomingView): void {
    this.oncoming.delete(v.train.id);
    this.taps.remove(v.tap);
    this.scene.remove(v.model.group, v.model.effects);
    this.oncomingPool.give(v.train.setId, v.model);
  }

  /** Where a train coming the other way is (or would appear), with room for its roof and wires. */
  private oncomingBounds(t: Oncoming): Box3 {
    const box = this.oncomingBox.makeEmpty();
    for (const d of [0, t.length / 2, t.length]) box.expandByPoint(t.line.pointAt(t.u + d, tmpV));
    box.min.x -= 3;
    box.min.z -= 3;
    box.max.x += 3;
    box.max.z += 3;
    box.max.y += 6;
    return box;
  }

  /**
   * Level crossings: every train on a crossing's piece, ours and those coming
   * the other way, sets it off; its bell rings with each change of the lamps,
   * as loud as the crossing is near the camera; its cars drive and wait.
   */
  private updateCrossings(dt: number, sFront: number, fogFar: number): void {
    this.camera.updateMatrixWorld();
    this.view.setFromProjectionMatrix(
      tmpM.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse),
    );
    this.fogFar = fogFar;
    this.fleet.begin();
    for (const v of [...this.views.values(), ...this.leftViews]) {
      this.updateCrossing(v, dt, sFront);
      v.updateStreet(dt, this.hidden);
      v.streetCars?.drawCars(this.fleet, this.time);
    }
    this.fleet.end();
  }

  /**
   * Can nobody see a car at (x, z)? It is outside the camera's view, or so
   * deep in the fog that it is the fog's colour. Cars come and go only there.
   */
  private readonly hidden = (x: number, z: number): boolean => {
    this.viewSphere.center.set(x, 1, z);
    this.viewSphere.radius = 3;
    if (!this.view.intersectsSphere(this.viewSphere)) return true;
    return this.camera.position.distanceTo(this.viewSphere.center) - 3 > this.fogFar;
  };

  private updateCrossing(v: PieceView, dt: number, sFront: number): void {
    const x = v.crossing;
    if (!x || !v.ready) return;
    const ours = this.onOurLine(v.piece);
    const trains: CrossingTrain[] = [];
    if (ours) trains.push({ front: sFront, tail: sFront - this.train.length, dir: 1 });
    for (const o of this.oncoming.values())
      if (o.train.line.has(v.piece)) trains.push({ front: frontS(o.train), tail: tailS(o.train), dir: -1 });
    // Our train on its way: a car is called so one waits in the picture when the camera turns there.
    const toWarn = x.at - APPROACH_M - sFront;
    const warnIn = ours && toWarn > 0 && !this.sim.held ? toWarn / Math.max(1, this.sim.speed) : null;
    for (const ev of x.update(dt, trains, warnIn, this.hidden)) {
      if (ev !== 'blink' || !x.state.equipment.bell) continue;
      const d = this.camera.position.distanceTo(x.focus.centre);
      const near = Math.min(1, Math.max(0, (BELL_FAR - d) / (BELL_FAR - BELL_NEAR)));
      if (near <= 0.02) continue;
      this.bells++;
      this.audio.crossingBell(near);
    }
    x.drawCars(this.fleet);
  }

  /** Does our train run over this piece (the route ahead, or track it has passed but not a branch it left)? */
  private onOurLine(p: Piece): boolean {
    return this.route.chain.includes(p) || this.behind.includes(p) || this.route.chosenCandidate() === p;
  }

  /**
   * The crossing the camera turns to: our train is coming up to it or riding
   * over it (from `SHOT_AHEAD_M` before it until `SHOT_AFTER_M` past its last car).
   * Not at a station stop, in the depot or in the debugging view.
   */
  private crossingFocus(sFront: number): CrossingFocus | null {
    let shown: CrossingView | null = null;
    if (!this.sim.dwelling && !this.lookBack && this.session.state !== 'asleep')
      for (const p of this.route.chain) {
        const x = this.views.get(p.spec.id)?.crossing;
        if (x && sFront >= x.at - SHOT_AHEAD_M && sFront <= x.at + this.train.length + SHOT_AFTER_M)
          shown = x;
      }
    if (shown && shown !== this.crossingShown) this.crossingShots++;
    this.crossingShown = shown;
    return shown?.focus ?? null;
  }

  /**
   * Give the ground field the track in the scene: every shown piece claims the
   * land around it. Rebuilt only when a piece comes, goes or fades in, or the
   * train has moved on (the field keeps the points nearest to it).
   */
  private updateLand(): void {
    const sources: FieldSource[] = [];
    let sig = 0;
    let fading = false;
    const add = (v: PieceView | undefined) => {
      if (!v?.ready) return;
      const presence = v.age / LAND_FADE_S;
      // Every piece but the first starts on a switch, where the land is still the previous piece's.
      sources.push({ piece: v.piece, presence, branch: v.piece.s0 > 0 });
      sig = (sig * 31 + v.piece.spec.id) | 0;
      fading ||= presence < 1;
    };
    for (const p of this.route.allPieces()) add(this.views.get(p.spec.id));
    for (const v of this.leftViews) add(v);
    const front = this.train.front.position;
    if (!fading && sig === this.fieldSig && front.distanceTo(this.fieldAt) < 20) return;
    this.fieldSig = sig;
    this.fieldAt.copy(front);
    this.fieldNow = fieldPoints(sources, front, undefined, this.fieldCache);
    this.groundField.update(this.fieldNow);
  }

  /**
   * How fast the camera moved relative to the train this frame (m/s). It
   * glides; a jump would show as a burst of speed in a single frame.
   */
  private trackCamera(front: Vector3, dt: number): void {
    const rel = tmpV.copy(this.camera.position).sub(front);
    // A film shot cuts to its own camera on purpose (and glides back): that is no jump.
    const film = this.film.active || this.filmWas;
    this.filmWas = this.film.active;
    if (dt > 0 && this.time > 1 && !film)
      this.camRate = Math.max(this.camRate, rel.distanceTo(this.camRel) / Math.max(dt, 1 / 60));
    this.camRel.copy(rel);
  }

  /** Debug and screenshots only: a camera ahead of the train looking back along the track. */
  private aimBack(sFront: number): void {
    const eye = this.route.pointAt(sFront + 8);
    const h = this.route.headingAt(sFront);
    eye.x += -Math.sin(h) * 9;
    eye.z += Math.cos(h) * 9;
    eye.y += 11;
    this.camera.position.copy(eye);
    const look = this.route.pointAt(sFront - 55);
    look.y += 1;
    this.camera.lookAt(look);
  }

  /** The camera looks at the nearest tappable thing of `kind` from the train's side (screenshots). */
  private aimAt(kind: TapKind, sFront: number): void {
    const front = this.route.pointAt(sFront);
    const near = this.taps.list
      .filter((t) => t.kind === kind)
      .map((t) => ({ t, p: t.obj.getWorldPosition(new Vector3()) }))
      .sort((a, b) => a.p.distanceToSquared(front) - b.p.distanceToSquared(front))[0];
    if (!near) return;
    const r = Math.max(3, near.t.radius * 2.2);
    const away = front.clone().sub(near.p).setY(0).normalize();
    this.camera.position
      .copy(near.p)
      .addScaledVector(away, r * 1.5)
      .setY(near.p.y + r * 0.6 + 1);
    this.camera.lookAt(near.p.x, near.p.y + r * 0.2, near.p.z);
  }

  /** Junction buttons and branch highlight; returns true while the buttons show. */
  private updateJunctionUi(toJ: number): boolean {
    const c = this.route.candidates;
    const sides = this.junctionSides();
    // Not while the train waits at a station: then the door button is the only thing to tap.
    const show =
      !!c &&
      !!sides &&
      // (A branch into a world just switched off, too near to plan again, is not offered.)
      !!c.turn &&
      this.openWorlds.includes(c.turn.spec.world) &&
      toJ > 0 &&
      toJ < JUNCTION_SHOW &&
      this.session.state === 'playing' &&
      !this.sim.dwelling &&
      !this.film.active;
    // Highlight the chosen branch on the track while the choice is open.
    if (c) {
      const near = toJ < JUNCTION_SHOW + 50;
      const sv = this.views.get(c.straight.spec.id);
      const tv = c.turn ? this.views.get(c.turn.spec.id) : undefined;
      sv?.setHighlight(near && c.turn ? (this.route.choice === 'straight' ? 'on' : 'off') : 'none');
      tv?.setHighlight(near ? (this.route.choice === 'turn' ? 'on' : 'off') : 'none');
    }
    if (!show || !c?.turn || !sides) {
      this.hud.showJunction(null);
      this.junctionShown = false;
      return false;
    }
    // The travellers hop when the junction's buttons come, to remind the child where they want to go.
    if (!this.junctionShown && this.passengers.riders.length) this.rewards.remind();
    this.junctionShown = true;
    const peek = this.save.data.settings.features.peek;
    const make = (b: Branch): JunctionChoice => {
      const world = b === 'turn' ? c.turn!.spec.world : c.straight.spec.world;
      return {
        world,
        arrow: this.arrowOf(b),
        selected: this.route.choice === b,
        // A glimpse into a world other than this one peeks out from behind its button.
        peek: peek && world !== this.transition.world,
      };
    };
    this.hud.showJunction({ left: make(sides.left), right: make(sides.right) });
    return true;
  }

  /**
   * Build new track pieces a little at a time so a junction never causes a
   * stutter. New pieces start far ahead, so a few frames of delay are invisible.
   */
  private buildPending(): void {
    const start = performance.now();
    for (const v of this.views.values()) {
      if (v.ready) continue;
      // The piece the train is about to enter must be complete.
      const urgent = v.piece.s0 - this.sim.s < 40;
      while (!v.step()) if (!urgent && performance.now() - start > BUILD_BUDGET_MS) return;
      if (performance.now() - start > BUILD_BUDGET_MS) return;
    }
  }

  /**
   * One live switch view at the upcoming junction. A switch the train has
   * crossed stays in place, set the way the train went, until it is out of sight.
   */
  private updateSwitch(dt: number): void {
    const c = this.route.candidates;
    const id = c?.turn ? c.turn.spec.id : -1;
    if (this.junction && this.junction.id !== id) {
      const { view, s } = this.junction;
      if (s <= this.sim.s) {
        view.update(0, this.time, false);
        this.recycler.retire({ bounds: boundsOf(view.group), s, dispose: () => view.dispose(this.scene) });
      } else view.dispose(this.scene);
      this.junction = null;
    }
    if (!this.junction && c?.turn) {
      const view = new JunctionView(this.scene, this.route.last.spec.end, Math.sign(c.turn.spec.bias));
      view.set(this.route.choice === 'turn', true);
      this.junction = { id, s: this.route.junctionS ?? 0, view };
    }
    const j = this.route.junctionS;
    this.junction?.view.update(dt, this.time, j !== null && j - this.sim.s < JUNCTION_SHOW);
  }

  private checkInsulators(): void {
    const all = this.train.pantographS(this.sim.s);
    for (let i = 0; i < all.length; i++) {
      const s = all[i]!;
      const prev = this.lastPantoS[i] ?? s;
      this.lastPantoS[i] = s;
      if (s <= prev) continue;
      for (const p of this.route.chain) {
        for (const ins of sectionInsulators(p.path.length)) {
          const at = p.s0 + ins;
          if (prev < at && s >= at) this.spark(false, i);
        }
        // Under the festive masts of the Christmas world the first pantograph sparks at every one.
        if (i === 0 && p.spec.world === 'christmas')
          for (const sup of supportPositions(p.path.length)) {
            const at = p.s0 + sup;
            if (prev < at && s >= at && hasWire(p, sup)) this.spark(false, i);
          }
      }
    }
  }

  private measure(raw: number): void {
    this.fpsAcc += raw;
    this.fpsFrames++;
    if (this.fpsAcc < 1) return;
    this.fps = this.fpsFrames / this.fpsAcc;
    this.fpsAcc = 0;
    this.fpsFrames = 0;
    if (this.opts.e2e || this.save.data.settings.quality !== 'auto') return;
    // Adaptive resolution: step down when slow for a few seconds, up again when there is headroom.
    if (this.fps < 50) this.slowFor++;
    else this.slowFor = Math.max(0, this.slowFor - 1);
    if (this.slowFor >= 3) {
      this.slowFor = 0;
      if (this.pixelRatio > 1) this.setPixelRatio(Math.max(1, this.pixelRatio - 0.25));
      else if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.enabled = false;
        this.scene.traverse((o) => {
          const m = (o as Mesh).material as { needsUpdate?: boolean } | undefined;
          if (m) m.needsUpdate = true;
        });
      }
    }
  }

  private setPixelRatio(pr: number): void {
    this.pixelRatio = Math.min(this.maxPixelRatio, pr);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.resize();
  }

  private resize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.updateScreen();
  }

  /** Tell the camera the screen's shape, its safe areas and where the buttons are. */
  private updateScreen(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.rig.screen = screenFrame(w, h, this.hud.safeInsets(), this.hud.buttonRects());
    this.hud.layoutChanged = false;
  }

  /** Whose land lies beside the route at distance `s` (the ground field's own answer). */
  private landAt(s: number): WorldId | null {
    const p = this.route.pointAt(s);
    return worldAt(p.x, p.z, this.fieldNow);
  }

  private exposeDebug(): void {
    const state = (): DebugState => ({
      s: this.sim.s,
      speed: this.sim.speed,
      world: this.transition.world,
      junctionsPassed: this.route.junctionsPassed,
      junctionVisible: !document.querySelector('.junction.left')?.hasAttribute('hidden'),
      choice: this.route.choice,
      held: this.sim.held,
      phase: this.sim.phase,
      fps: Math.round(this.fps),
      pixelRatio: this.pixelRatio,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      pieces: this.views.size,
      tappables: this.taps.list.length,
      menuOpen: this.parentMenu.isOpen,
      session: this.session.state,
      train: this.train.set.id,
      electric: this.train.electric,
      smoke: this.train instanceof SteamTrain ? this.train.smoke.alive : 0,
      horns: this.horns,
      said: this.narrator.last,
      voiceClock: this.narrator.time,
      voiceClips: this.voice.loaded,
      fov: this.camera.fov,
      shotFits: this.rig.last?.fits ?? true,
      cam: this.rig.mode,
      view: this.rig.showing,
      doorPrompt: this.sim.doorPrompt,
      doors: this.doors,
      reminders: this.sim.reminders,
      boarded: this.sim.stop ? (this.stationView(this.sim.stop.pieceId)?.boarded ?? true) : true,
      junctions: (this.junction ? 1 : 0) + this.recycler.items.filter((it) => !it.view).length,
      leftovers: this.recycler.items.length,
      blend: this.transition.progress(this.sim.s),
      landBehind: this.landAt(this.sim.s - 120),
      landAhead: this.landAt(this.sim.s + 80),
      camRate: this.camRate,
      maxFrameMs: this.maxFrameMs,
      maxStepMs: PieceView.slowestStep,
      maxCommitMs: this.maxCommitMs,
      oncoming: [...this.oncoming.values()].map(({ train: t, model }) => ({
        id: t.id,
        set: t.setId,
        s: frontS(t),
        dist: t.dist,
        speed: t.speed,
        greeted: t.greeted,
        flashing: model.flashing,
        flashes: model.flashes,
        peakGlow: model.peakGlow,
      })),
      otherHorns: this.otherHorns,
      otherHornsPlayed: this.audio.hornsPlayed.other,
      greetings: this.traffic.greetings,
      answers: this.traffic.answers,
      oncomingDue: this.traffic.due,
      crossings: [...this.views.values(), ...this.leftViews]
        .filter((v) => v.crossing && v.ready)
        .map((v) => {
          const x = v.crossing!;
          return {
            piece: v.piece.spec.id,
            kind: x.kind,
            road: x.roadKind,
            s: x.at,
            phase: x.state.phase,
            barrier: x.state.barrier,
            lamp: x.lamp,
            trains: x.state.trains,
            warnings: x.state.warnings,
            cars: x.traffic.cars.length,
            waiting: x.traffic.waiting,
            onTracks: x.onTracks,
            crossed: x.traffic.crossed,
          };
        }),
      bells: this.bells,
      bellsPlayed: this.audio.bellsPlayed,
      crossingShots: this.crossingShots,
      cars: this.fleet.count,
      riders: this.passengers.riders.map((r) => ({
        id: r.id,
        dest: r.dest,
        friend: r.look.friend ?? null,
        gift: r.gift ?? null,
      })),
      bubble: this.rewards.bubbleShown && this.boardingRider ? this.boardingRider.dest : null,
      bubbleGap: this.rewards.bubbleShown ? this.rewards.bubbleGap : null,
      worldStations: { ...this.save.data.worldStations },
      favourite: favouriteWorld(this.save.data.worldStations),
      peeking: this.hud.peeking,
      waitingAhead: this.waitingAhead(),
      friendsHappy: this.friendsHappy,
      grown: [...new Set([...this.views.values()].flatMap((v) => v.grown))],
      stickers: [...this.save.data.stickers],
      trainsUnlocked: [...this.save.data.trains],
      newTrains: [...this.save.data.newTrains],
      albumOpen: this.album.isOpen,
      albumPage: this.album.shownPage,
      depotOpen: this.picker.isOpen,
      stickersGiven: this.stickersGiven,
      celebrations: this.celebrations,
      features: { ...this.save.data.settings.features },
      mode: this.mode,
      modePicker: this.modePicker.isOpen,
      gate: this.sim.gate?.kind ?? null,
      gateHints: this.sim.gateHints,
      nextGate: (() => {
        const g = this.mode === 'driver' ? (this.sim.gate ?? this.nextGate()) : null;
        return g ? { kind: g.kind, ahead: g.s - this.sim.s } : null;
      })(),
      signals: [...this.views.values()]
        .filter((v) => v.signal)
        .map((v) => ({ piece: v.piece.spec.id, s: v.piece.s0 + v.signal!.at, aspect: v.signal!.aspect })),
      prompt: this.bigPrompt(),
      seek: this.seekThing
        ? {
            kind: this.seekThing.view.kind,
            found: this.seekThing.found,
            ahead: this.seekThing.s - this.sim.s,
            onScreen: this.toScreen(this.seekThing.view.position).on,
            screen: (({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }))(
              this.toScreen(this.seekThing.view.position),
            ),
            marked: this.rewards.seekMarked,
            hand: this.rewards.seekHand,
            pointing: this.rewards.seekPointing,
          }
        : null,
      seekAsked: this.seekAsked,
      seeksFound: this.seeksFound,
      openWorlds: [...this.openWorlds],
      stationsServed: this.save.data.stations,
      worldsOpened: this.worldsOpened,
      workshopOpen: this.workshop.isOpen,
      workshopPage: this.workshop.shownPage,
      paint: this.currentPaint ?? null,
      myStation: this.save.data.station,
      ownStations: [...this.views.values()].filter((v) => v.ownStation).length,
      atOwnStation: !!(this.sim.stop && this.stationView(this.sim.stop.pieceId)?.ownStation),
      dusk: this.dusk,
      asleepFor: this.asleepFor,
      pad: this.pad.kind,
      thingFocus: this.thingFocus?.kind ?? null,
      padActions: this.padActions,
      tapped: this.tapped,
      frames: this.frames,
      stationAhead: (() => {
        const stop = this.route.nextStop(this.sim.s - this.train.length / 2);
        return stop?.kind === 'station' ? stop.s + this.train.length / 2 - this.sim.s : null;
      })(),
      scenic: {
        film: this.film.scenic ? (this.momentView?.piece.scenic?.id ?? null) : null,
        films: this.momentFilms,
        passed: this.route.scenicPassed,
        ahead: [...this.route.chain, this.route.chosenCandidate()]
          .filter((p): p is Piece => !!p?.scenic)
          .map((p) => ({ id: p.scenic!.id, world: p.spec.world, s: p.s0, filmS: p.s0 + p.scenic!.filmS })),
        words: this.momentWords,
        rumble: this.rumble,
        squeal: this.squeal,
      },
      xmas: {
        express: this.train === this.expressModel,
        change: this.change?.to ?? null,
        changes: this.changes,
        sleigh: this.sleigh.flying,
        sleighFlights: this.sleighFlights,
        sleighLoops: this.sleighLoops,
        presents: this.presents.map((p) => ({
          landed: p.landed,
          opened: p.opened >= 0,
          ahead: p.s - this.sim.s,
        })),
        presentsOpened: this.presentsOpened,
        toys: [...this.toys],
        elves: this.elves.racing,
        elfRaces: this.elfRaces,
        carols: this.audio.carolsPlayed,
        bells: this.xmasBells,
        pantographsUp: this.train instanceof TrainModel ? this.train.pantographsUp : false,
        trainLength: this.train.length,
        film: this.film.active ? 'full' : null,
        films: this.films,
        filmTaps: this.filmTaps,
      },
    });
    (window as unknown as { __metro: unknown }).__metro = {
      get state() {
        return state();
      },
      /** Test helpers: pick a branch, change camera, jump ahead along the track. */
      choose: (b: Branch) => this.route.setChoice(b),
      /** Let the play time run out now (the metro heads to the depot). */
      endDay: () => {
        if (this.session.limitMinutes <= 0) this.session.setLimit(15);
        this.session.elapsed = this.session.limitMinutes * 60 - 0.1;
      },
      camera: (m: CamMode) => this.onCamera(m),
      /** Put stickers straight into the album (setting up a test), without a traveller. */
      addStickers: (ids: string[]) => {
        for (const id of ids) if (isStickerId(id)) this.save.addSticker(id);
        this.album.refresh();
        this.picker.refresh();
      },
      /** A traveller boards right away with this destination (default: the world behind the next junction's branch). */
      rideTo: (world?: WorldId) => {
        const dest = world ?? this.route.candidates?.turn?.spec.world;
        if (!dest) return null;
        const from = ENABLED_WORLDS.find((w) => w !== dest)!;
        const r = this.passengers.board(from, travellerLook(this.rewardRng), [dest]);
        this.showRiders();
        return r ? r.dest : null;
      },
      /** The world behind the upcoming junction's branch. */
      turnWorld: () => this.route.candidates?.turn?.spec.world ?? null,
      setFeature: (key: keyof Features, on: boolean) => this.setFeature(key, on),
      setMode: (m: RideMode) => this.setMode(m),
      /** The next seek-and-find thing comes as soon as there is a place for it. */
      seekSoon: () => {
        this.seekPlanner.due = 0;
      },
      /** Tap the seek-and-find thing, as a finger would. */
      tapSeek: () => {
        const t = this.seekThing;
        if (!t) return false;
        this.unlockAudio();
        this.tapThing(t.tp);
        return true;
      },
      /** Stations served in each world (the favourite world and what grows there, lure.ts). */
      setWorldStations: (counts: Partial<Record<WorldId, number>>) => {
        this.save.data.worldStations = { ...counts };
        this.save.persist();
      },
      /** A friend waits at the next station built (not one already built). */
      friendSoon: () => {
        this.friendNext = true;
      },
      /** Stations served so far (for testing the worlds that open). */
      setStations: (n: number) => {
        this.save.data.stations = n;
      },
      /** The Christmas world: Santa's sleigh comes now (in that world), the elves race soon. */
      sleighSoon: () => {
        this.sleighPlan.due = 0;
      },
      elvesSoon: () => {
        this.elvesPlan.due = 0;
      },
      /** Tap the sleigh, as a finger would (false when it is not flying). */
      tapSleigh: () => {
        if (!this.sleigh.flying) return false;
        this.unlockAudio();
        this.tapThing(this.sleigh.tap);
        return true;
      },
      /** Presents fall now from above the train (tests; returns how many found a place). */
      dropPresents: (n = 2) => this.dropPresents(n, this.train.front.position.clone().setY(18), this.sim.s),
      /** Tap the nearest present lying wrapped on the ground, as a finger would. */
      tapPresent: () => {
        const p = this.presents
          .filter((q) => q.landed && q.opened < 0)
          .sort(
            (a, b) => a.centre.distanceTo(this.camera.position) - b.centre.distanceTo(this.camera.position),
          )[0];
        if (!p) return false;
        this.unlockAudio();
        this.tapThing(p.tap);
        return true;
      },
      /** Tap the elves on their sledge, as a finger would. */
      tapElves: () => {
        if (!this.elves.racing) return false;
        this.unlockAudio();
        this.tapThing(this.elves.tap);
        return true;
      },
      /** Tap the light signal the train waits at, as a finger would. */
      tapSignal: () => {
        const g = this.sim.gate;
        const sig = g && this.signalOf(g);
        const tp = sig && this.taps.list.find((t) => t.obj === sig.group);
        if (!tp) return false;
        this.unlockAudio();
        this.tapThing(tp);
        return true;
      },
      /** Let the next train coming the other way come soon (it still appears only out of sight). */
      oncomingSoon: (seconds = 0.5) => {
        this.traffic.due = Math.min(this.traffic.due, seconds);
      },
      /** Tap the nearest train coming the other way, as a finger would. */
      tapOncoming: () => {
        const v = [...this.oncoming.values()].sort((a, b) => a.train.dist - b.train.dist)[0];
        if (!v) return false;
        this.unlockAudio();
        this.taps.trigger(v.tap);
        this.tapOncoming(v);
        return true;
      },
      /** Tap the level crossing nearest the camera, as a finger would. */
      tapCrossing: () => {
        const v = [...this.views.values(), ...this.leftViews]
          .filter((pv) => pv.crossing && pv.ready)
          .sort(
            (a, b) =>
              a.crossing!.focus.centre.distanceTo(this.camera.position) -
              b.crossing!.focus.centre.distanceTo(this.camera.position),
          )[0];
        const tp = v && this.taps.list.find((t) => t.obj === v.crossing!.group);
        if (!tp) return false;
        this.unlockAudio();
        this.taps.trigger(tp);
        this.tappedCrossing(v.crossing);
        return true;
      },
      /** English clips that were played (text and time). */
      voicePlayed: () => this.voice.played,
      voiceUrls: () => [...CLIPS.values()],
      /** What the camera framed last: the screen, the field of view and whether it all fitted. */
      framing: () => ({
        screen: this.rig.screen,
        fov: this.rig.last?.fov,
        dolly: this.rig.last?.dolly,
        fits: this.rig.last?.fits,
        softIgnored: this.rig.last?.softIgnored,
        cameraFov: this.camera.fov,
      }),
      /** Where the points the camera had to show are on screen now (NDC, -1..1). */
      shotOnScreen: () =>
        (this.rig.last?.points ?? []).map((p) => {
          const v = p.clone().project(this.camera);
          return { x: v.x, y: v.y, z: v.z };
        }),
      /** Where the nose, middle and tail of the train are on screen (NDC, -1..1). */
      trainOnScreen: () => {
        const out: { x: number; y: number }[] = [];
        for (const ds of [0.3, this.train.length / 2, this.train.length - 0.3]) {
          const p = this.route.pointAt(this.sim.s - ds);
          p.y += 1.8;
          p.project(this.camera);
          out.push({ x: p.x, y: p.y });
        }
        return out;
      },
      /** Every piece and switch in the scene: its world, where it is and whether the route still has it. */
      scene: () => ({
        sFront: this.sim.s,
        sTail: this.sim.s - this.train.length,
        pieces: [
          ...[...this.views.values()].map((v) => ({ v, left: false })),
          ...[...this.leftViews].map((v) => ({ v, left: true })),
        ].map(({ v, left }) => ({
          id: v.piece.spec.id,
          world: v.piece.spec.world,
          kind: v.piece.spec.kind,
          s0: v.piece.s0,
          s1: v.piece.s0 + v.piece.path.length,
          ready: v.ready,
          visible: v.group.visible,
          left,
        })),
        junctions: [
          ...(this.junction ? [{ s: this.junction.s, passed: false }] : []),
          ...this.recycler.items.filter((it) => !it.view).map((it) => ({ s: it.s, passed: true })),
        ],
      }),
      /** GPU milliseconds per frame since the last call (median, 90th percentile), null where unmeasurable. */
      gpu: () => {
        if (!this.gpuTimer) {
          const gl = this.renderer.getContext() as WebGL2RenderingContext;
          const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as {
            TIME_ELAPSED_EXT: number;
            GPU_DISJOINT_EXT: number;
          } | null;
          if (!ext) return null;
          this.gpuTimer = { ext, gl, pending: [], current: null, samples: [] };
          return { start: true };
        }
        const xs = [...this.gpuTimer.samples].sort((a, b) => a - b);
        this.gpuTimer.samples = [];
        if (!xs.length) return { n: 0 };
        const at = (k: number) => xs[Math.min(xs.length - 1, Math.floor(xs.length * k))]!;
        return { n: xs.length, median: +at(0.5).toFixed(2), p90: +at(0.9).toFixed(2) };
      },
      /** The landscape preview's realistic land is loaded and drawn (load-time checks). */
      realReady: () => this.real?.ready ?? false,
      /** Screenshots: hold the train where it is (true) or let it go on (false). */
      freeze: (on: boolean) => {
        this.trainFrozen = on;
      },
      /** Performance checks: hide a part of the realistic look ('forest', 'terrain', 'shadows'). */
      realHide: (part: string, hidden = true) => {
        if (part === 'shadows') {
          this.renderer.shadowMap.enabled = !hidden;
          this.refreshMaterials();
        } else this.real?.hide(part, hidden);
      },
      /** Draw calls and triangles of the last frame. */
      renderInfo: () => ({
        ...this.renderer.info.render,
        textures: this.renderer.info.memory.textures,
        geometries: this.renderer.info.memory.geometries,
      }),
      /** Shader programs compiled so far (a world shown for the first time must not add any). */
      programs: () => this.renderer.info.programs?.length ?? 0,
      /** Start measuring camera jumps and slow frames afresh. */
      resetStats: () => {
        this.camRate = 0;
        this.maxFrameMs = 0;
        this.maxCommitMs = 0;
        PieceView.slowestStep = 0;
      },
      /** Screenshots: look back along the track from ahead of the train. */
      /** The camera looks at the nearest thing of this kind (null: back to the game's own camera). */
      inspect: (kind: TapKind | null) => {
        this.inspect = kind;
      },
      lookBack: (on: boolean) => {
        this.lookBack = on;
      },
      warp: (metres: number) => {
        for (let d = 0; d < metres; d += 5) {
          this.sim.s += 5;
          this.route.update(this.sim.s);
        }
      },
      /**
       * Bring the train to `before` metres short of where the film of the next
       * big moment on the route starts (null when none is laid ahead yet).
       */
      toMoment: (before = 25) => {
        const p = [...this.route.chain, this.route.chosenCandidate()].find(
          (q) => q?.scenic && !this.momentFilmed.has(q.spec.id),
        );
        if (!p?.scenic) return null;
        const to = p.s0 + p.scenic.filmS - before;
        while (this.sim.s < to - 5) {
          this.sim.s += 5;
          this.route.update(this.sim.s);
        }
        this.sim.s = Math.max(this.sim.s, to);
        return p.scenic.id;
      },
    };
  }
}
