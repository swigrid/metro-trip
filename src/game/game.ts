import type { Color } from 'three';
import {
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Timer,
  Vector3,
  WebGLRenderer,
} from 'three';
import { AudioEngine } from '../audio/audio';
import { phrase, type PhraseGroup, type PhraseItem, type TravelWord } from '../audio/phrases';
import { Narrator, Occasional, SPEECH_RATE, WebSpeech, type SayOptions } from '../audio/speech';
import { sectionInsulators } from '../core/catenary';
import { inRange, type Piece } from '../core/path';
import { Route, type Branch } from '../core/route';
import { SaveStore, type Quality } from '../core/save';
import { PlaySession } from '../core/session';
import { TrainSim, type SimEvent } from '../core/trainSim';
import { WorldTransition } from '../core/transition';
import type { WorldId } from '../core/types';
import { ENABLED_WORLDS, START_WORLD } from '../core/worlds';
import { CameraRig, type CamMode, type DoorFocus } from '../render/cameraRig';
import { screenFrame } from '../render/framing';
import { makeGroundTexture, MAT, MAT_TIME } from '../render/materials';
import { PieceView } from '../render/pieceView';
import { Sky } from '../render/sky';
import { Sparks } from '../render/sparks';
import { TapRegistry, type Tappable } from '../render/tappables';
import { TrainModel, type TrainBase } from '../render/train';
import { SteamTrain } from '../render/steamTrain';
import { TRAIN_IDS, TRAIN_SETS, trainSet } from '../render/trainSets';
import { Weather } from '../render/weather';
import { Fx } from '../render/fx';
import { JunctionView } from '../render/junctionView';
import { PLATFORM_Y } from '../render/structures';
import { Hud, type JunctionChoice, type JunctionSide } from '../ui/hud';
import { ParentMenu, type ParentState } from '../ui/parentMenu';
import { SleepOverlay } from '../ui/sleepOverlay';
import { TrainPicker } from '../ui/trainPicker';
import { RecordingStore } from '../audio/recordings';

export interface GameOptions {
  /** Low-cost rendering for automated tests. */
  e2e?: boolean;
  seed?: number;
  /** Start in another world (debugging and screenshots). */
  world?: WorldId;
}

/** Distance before the junction at which the choice buttons appear (metres). */
const JUNCTION_SHOW = 78;
/** Horn presses closer together than this are ignored (milliseconds). */
const HORN_COOLDOWN_MS = 350;
const GROUND_TILE = 30;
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

const tmpV = new Vector3();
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
  /** The English phrase said last and the device voice (null when there is none). */
  said: string;
  voice: string | null;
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
  private junction: { id: number; view: JunctionView } | null = null;
  private doorSide = 0;
  private readonly audio = new AudioEngine();
  private readonly speech = new WebSpeech();
  private readonly narrator = new Narrator(this.speech);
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
  private train!: TrainBase;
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
  private readonly parentMenu: ParentMenu;
  private readonly sleepOverlay: SleepOverlay;
  private readonly recordings = new RecordingStore();
  private readonly clips = new Map<number, AudioBuffer>();
  private paused = false;
  private lastHorn = -Infinity;
  private horns = 0;
  private asleepFor = -1;
  private slowFor = 0;
  private readonly opts: GameOptions;
  private running = false;

  constructor(
    private readonly container: HTMLElement,
    opts: GameOptions = {},
  ) {
    this.opts = opts;
    this.save = new SaveStore(localStorageOrNull(), START_WORLD, TRAIN_IDS);
    this.session = new PlaySession(this.save.data.settings.playMinutes);
    this.audio.setVolume(this.save.data.settings.volume);
    this.applyVoice();

    this.renderer = new WebGLRenderer({ antialias: !opts.e2e, powerPreference: 'high-performance' });
    const dpr = window.devicePixelRatio || 1;
    this.maxPixelRatio = this.qualityCap(this.save.data.settings.quality, dpr);
    this.pixelRatio = this.maxPixelRatio;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = !opts.e2e && this.save.data.settings.quality !== 'low';
    this.renderer.shadowMap.type = PCFShadowMap;
    container.prepend(this.renderer.domElement);

    this.scene.fog = new Fog(0xc4e6f7, 90, 270);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 });
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;

    const tex = makeGroundTexture();
    if (tex) {
      tex.repeat.set(900 / GROUND_TILE, 900 / GROUND_TILE);
      MAT.ground.map = tex;
    }
    this.ground = new Mesh(new PlaneGeometry(900, 900), MAT.ground);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.sky = new Sky(this.scene);
    this.weather = new Weather(this.scene);
    this.sparks = new Sparks(this.scene);
    this.fx = new Fx(this.scene);
    this.rig = new CameraRig(this.camera);

    this.hud = new Hud(container, ENABLED_WORLDS, {
      stop: () => this.onStop(),
      horn: () => this.honk(),
      camera: (m) => this.onCamera(m),
      junction: (side) => this.onJunction(side),
      door: () => this.onDoor(),
      anyTouch: () => this.unlockAudio(),
    });

    this.sleepOverlay = new SleepOverlay(this.hud.root);
    this.picker = new TrainPicker(this.hud.root, TRAIN_SETS, this.save.data.trainId, (id) =>
      this.pickTrain(id),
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
      setVoiceRate: (r) => {
        this.save.updateSettings({ voiceRate: r });
        this.applyVoice();
      },
      testVoice: () => this.sayVoiceSample(),
      setQuality: (q) => {
        this.save.updateSettings({ quality: q });
        this.applyQuality(q);
      },
      clearDiscoveries: () => {
        this.save.clearDiscoveries(this.transition.world);
        this.hud.setWorlds((w) => this.save.isVisited(w), this.transition.world);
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
      },
    });

    this.buildRoute(opts.seed ?? Math.floor(Math.random() * 1e9), opts.world ?? START_WORLD);
    this.setTrain(this.save.data.trainId);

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
    this.narrator.rate = SPEECH_RATE[st.voiceRate];
    this.narrator.volume = st.volume;
    if (!st.voice || st.volume <= 0) this.narrator.stop();
  }

  /** Say the English phrase for a game event (all phrases live in audio/phrases.ts). */
  private say<G extends PhraseGroup>(group: G, item: PhraseItem<G>, opts?: SayOptions): void {
    if (this.paused || this.session.state === 'asleep') return;
    this.narrator.say(phrase(group, item), opts);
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
      voiceRate: st.voiceRate,
      voiceName: this.speech.voiceName,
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
    this.lastHorn = -Infinity;
    // First the new train's horn or whistle, then its name.
    this.say('train', id, { delay: this.honk(false) });
    this.fx.sparkle(this.train.front.position.clone().add(new Vector3(0, 4, 0)));
  }

  /** Start a fresh day after the metro slept (or whenever the parent asks). */
  private newDay(): void {
    for (const v of this.views.values()) v.dispose(this.scene);
    this.views.clear();
    this.junction?.view.dispose(this.scene);
    this.junction = null;
    this.clips.clear();
    this.session.restart();
    this.asleepFor = -1;
    this.doors = this.doorTarget = 0;
    this.sleepOverlay.hide();
    this.hud.root.classList.remove('asleep');
    this.picker.setVisible(true);
    this.buildRoute(Math.floor(Math.random() * 1e9), this.transition.world);
    this.hud.setStopped(false);
    void this.keepAwake(true);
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

  private fallAsleep(): void {
    void this.keepAwake(false);
    this.session.sleep();
    this.asleepFor = 0;
    this.hud.root.classList.add('asleep');
    this.hud.showJunction(null);
    this.picker.setVisible(false);
    this.narrator.stop();
    this.rig.setMode('chase');
    this.hud.setCamera('chase');
    this.audio.lullaby();
    setTimeout(() => this.sleepOverlay.show(), 2500);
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
    const pending: [Piece, 'chain' | 'candidate'][] = [];
    let ready = false;
    this.route = new Route({
      seed,
      startWorld,
      worlds: ENABLED_WORLDS,
      isVisited: (w) => this.save.isVisited(w),
      stations: true,
      listener: {
        added: (p, role) => (ready ? this.addView(p, role) : pending.push([p, role])),
        removed: (p) => this.removeView(p),
        committed: (take, from, branch) => this.onCommit(take, from, branch),
      },
    });
    ready = true;
    for (const [p, role] of pending) this.addView(p, role);
    // Everything at the start is built right away (behind the first frame).
    for (const v of this.views.values()) v.finish();
    this.sim.reset(40);
    this.hud.showDoor(null);
    this.prefetchedStation = -1;
    this.inTunnel = this.onBridge = false;
    this.transition.reset(startWorld);
    this.save.visit(startWorld);
    this.hud.setWorlds((w) => this.save.isVisited(w), startWorld);
  }

  private addView(piece: Piece, role: 'chain' | 'candidate'): void {
    const side = piece.spec.side;
    const view = new PieceView(
      piece,
      { scene: this.scene, taps: this.taps, livePieces: () => this.route.allPieces(), side, fx: this.fx },
      role,
    );
    this.views.set(piece.spec.id, view);
  }

  private removeView(piece: Piece): void {
    const v = this.views.get(piece.spec.id);
    if (!v) return;
    v.dispose(this.scene);
    this.views.delete(piece.spec.id);
  }

  setTrain(id: string): void {
    if (this.train) {
      this.train.dispose();
      if (this.trainTap) this.taps.remove(this.trainTap);
    }
    const set = trainSet(id);
    this.train = set.kind === 'steam' ? new SteamTrain(set) : new TrainModel(set);
    this.scene.add(this.train.group, this.train.effects);
    this.hud.setHorn(set.kind);
    this.trainTap = this.taps.add(this.train.group, 'train', { radius: 4, motion: 'none' });
    this.lastPantoS = [];
    this.save.setTrain(id);
  }

  // ---------- input ----------

  private unlockAudio(): void {
    if (this.session.state !== 'asleep') void this.keepAwake(true);
    this.audio.unlock();
    this.speech.unlock();
    if (this.audio.ready) this.hud.soundReady();
  }

  private onStop(): void {
    this.unlockAudio();
    const held = this.sim.toggleHold();
    this.hud.setStopped(held);
    // At a station the train waits for the doors anyway: no "Let's go!" before they close.
    if (held || !this.sim.dwelling) this.say('control', held ? 'stop' : 'go');
  }

  /** The child tapped the door button at a station: open the doors, or close them. */
  private onDoor(): void {
    this.unlockAudio();
    const prompt = this.sim.doorPrompt;
    const events = prompt === 'open' ? this.sim.openDoors() : prompt === 'close' ? this.sim.closeDoors() : [];
    for (const ev of events) this.onSimEvent(ev);
    this.hud.showDoor(this.sim.doorPrompt);
  }

  /**
   * The train's own horn or whistle (horn button, a tap on the train, a new
   * train), then "Toot toot!" once it has sounded. Returns how long it sounds.
   */
  private honk(word = true): number {
    this.unlockAudio();
    const now = performance.now();
    if (now - this.lastHorn < HORN_COOLDOWN_MS) return 0;
    this.lastHorn = now;
    this.horns++;
    const len = this.audio.playHorn(this.train.set.horn);
    this.train.flashLights();
    if (this.train instanceof SteamTrain) this.train.blowWhistle(Math.max(0.35, len - 0.25));
    if (word) this.say('control', 'horn', { delay: len });
    return len;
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
  }

  private onPointer(e: PointerEvent): void {
    this.unlockAudio();
    const tp = this.taps.pick(
      e.clientX,
      e.clientY,
      this.renderer.domElement.getBoundingClientRect(),
      this.camera,
    );
    if (!tp) return;
    this.taps.trigger(tp);
    this.fx.sparkle(tp.obj.getWorldPosition(new Vector3()).add(new Vector3(0, tp.radius + 0.5, 0)));
    if (tp.kind === 'train') {
      this.honk();
      if (this.train instanceof SteamTrain) this.train.puff(true);
      else this.spark(true, Math.floor(Math.random() * 4));
    } else {
      // First the thing's own sound, then its English name.
      const len = this.audio.tap(tp.kind);
      this.say('tap', tp.kind, { delay: len });
    }
  }

  // ---------- events ----------

  private onCommit(take: Piece, from: WorldId, branch: Branch): void {
    this.views.get(take.spec.id)?.setHighlight('none');
    this.spark(true, 0);
    if (branch === 'turn' && take.spec.world !== from) {
      this.transition.enter(take.spec.world, take.s0, this.sim.s);
      const first = this.save.visit(take.spec.world);
      this.hud.popWorld(take.spec.world);
      if (first) setTimeout(() => this.audio.discover(), 1400);
      // The new world's name (after the discovery tune the first time).
      this.say('world', take.spec.world, { delay: first ? 2.3 : 0.4, polite: true });
    }
    this.hud.setWorlds((w) => this.save.isVisited(w), take.spec.world);
  }

  private stationView(pieceId: number): PieceView | undefined {
    return this.views.get(pieceId);
  }

  private onSimEvent(e: SimEvent): void {
    switch (e.type) {
      case 'arrive': {
        // Standing at the platform: the camera turns to the doors (see doorFocus), the
        // chime plays, then the parent's recorded announcement for this world if there is one.
        this.doorSide = this.stationView(e.stop.pieceId)?.station?.side ?? 1;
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
        break;
      case 'remind':
        this.say('station', e.prompt === 'open' ? 'openDoors' : 'closeDoors', { polite: true });
        break;
      case 'doorsOpen':
        this.doorTarget = 1;
        this.audio.doors(true);
        this.say('station', 'doorsOpening');
        break;
      case 'boarding': {
        const v = this.stationView(e.stop.pieceId);
        if (v?.station) {
          const { doors, inside } = this.train.doorways(v.station.side, PLATFORM_Y);
          v.board(doors, inside);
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
        this.steamHiss(1.8);
        this.say('control', 'go', { polite: true });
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
    const p = this.train.contactPoint(which, this.route, this.sim.s, tmpV);
    this.sparks.burst(p, big);
    this.audio.spark(big);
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

  private inTunnelAt(s: number): boolean {
    const { piece, local } = this.route.locate(s);
    return inRange(piece.tunnel, local, 1);
  }

  private frame(timestamp: number): void {
    this.timer.update(timestamp);
    const raw = this.timer.getDelta();
    // Real time, so the parent menu's sample is heard while the game is paused.
    this.narrator.update(Math.min(0.1, raw));
    const dt = this.paused ? 0 : Math.min(0.1, raw);
    if (this.asleepFor >= 0) {
      this.asleepFor += dt;
      // Once the night overlay covers everything, stop drawing to save the battery.
      if (this.asleepFor > 9) return;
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
    for (const ev of this.sim.update(dt, stop, this.train.length / 2)) this.onSimEvent(ev);
    this.checkBoarded();
    this.hud.showDoor(this.sim.doorPrompt, this.sim.reminders > 0);
    this.route.update(this.sim.s);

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
        this.travelWord('spark');
      }
    }
    this.checkInsulators();

    this.doors +=
      Math.sign(this.doorTarget - this.doors) * Math.min(Math.abs(this.doorTarget - this.doors), dt * 1.4);
    const tunnelFront = this.inTunnelAt(sFront - 2);
    const tunnelAny = tunnelFront || this.inTunnelAt(sFront - this.train.length);
    this.noticeTrack(sFront, tunnelFront);

    // Environment.
    const env = this.transition.envAt(sFront);
    const fog = this.scene.fog as Fog;
    rgb(env.fog, fog.color);
    fog.near = env.fogNear;
    fog.far = env.fogFar;
    rgb(env.hemiSky, this.hemi.color);
    rgb(env.hemiGround, this.hemi.groundColor);
    // Falling asleep in the depot: the lights slowly go down.
    const dim = this.asleepFor >= 0 ? Math.max(0.3, 1 - this.asleepFor / 5) : 1;
    this.hemi.intensity = env.hemiIntensity * (tunnelAny ? 0.55 : 1) * dim;
    rgb(env.sun, this.sun.color);
    this.sun.intensity = env.sunIntensity * dim;
    rgb(env.ground, MAT.ground.color);
    rgb(env.water, MAT.water.color);

    this.train.update({
      route: this.route,
      sFront,
      dt,
      time: this.time,
      speed: this.sim.speed,
      doors: this.doors,
      doorSide: this.doorSide,
      night: dim < 1 ? 0 : env.night,
      tunnel: dim < 1 ? 0 : tunnelAny ? 1 : 0,
    });
    const front = this.train.front.position;
    this.ground.position.set(
      Math.round(front.x / GROUND_TILE) * GROUND_TILE,
      0,
      Math.round(front.z / GROUND_TILE) * GROUND_TILE,
    );
    this.sun.target.position.copy(front);
    this.sun.position.copy(front).addScaledVector(this.sky.sunDir, 120);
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
      inTunnel: tunnelAny,
      front,
      junction: showJunction && j !== null && c?.turn ? { s: j, branches: [c.straight, c.turn] } : null,
      doors: this.doorFocus(sFront),
    });
    this.sky.update(env, this.camera.position, front, dt);
    this.weather.update(env, this.camera.position, front, this.route.headingAt(sFront), dt);
    this.sparks.update(
      dt,
      this.train.contactPoint(0, this.route, sFront, tmpV),
      env.night,
      this.train.electric ? this.sim.speed : 0,
    );
    this.taps.update(dt, this.time);
    MAT_TIME.value = this.time;
    this.fx.update(dt);
    this.buildPending();
    for (const v of this.views.values()) v.update(dt, this.time);
    this.updateSwitch(dt);
    this.audio.update(
      dt,
      this.sim.speed,
      this.transition.world,
      this.weather.rainNow,
      tunnelFront,
      this.train.electric,
    );

    this.renderer.render(this.scene, this.camera);
  }

  /** Junction buttons and branch highlight; returns true while the buttons show. */
  private updateJunctionUi(toJ: number): boolean {
    const c = this.route.candidates;
    const sides = this.junctionSides();
    // Not while the train waits at a station: then the door button is the only thing to tap.
    const show =
      !!c &&
      !!sides &&
      toJ > 0 &&
      toJ < JUNCTION_SHOW &&
      this.session.state === 'playing' &&
      !this.sim.dwelling;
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
      return false;
    }
    const make = (b: Branch): JunctionChoice => ({
      world: b === 'turn' ? c.turn!.spec.world : c.straight.spec.world,
      arrow: this.arrowOf(b),
      selected: this.route.choice === b,
    });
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
      while (!v.step()) if (!urgent && performance.now() - start > 5) return;
      if (performance.now() - start > 5) return;
    }
  }

  /** Keep one switch view at the upcoming junction. */
  private updateSwitch(dt: number): void {
    const c = this.route.candidates;
    const id = c?.turn ? c.turn.spec.id : -1;
    if (this.junction && this.junction.id !== id) {
      this.junction.view.dispose(this.scene);
      this.junction = null;
    }
    if (!this.junction && c?.turn) {
      const view = new JunctionView(this.scene, this.route.last.spec.end, Math.sign(c.turn.spec.bias));
      view.set(this.route.choice === 'turn', true);
      this.junction = { id, view };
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
      voice: this.speech.voiceName,
      fov: this.camera.fov,
      shotFits: this.rig.last?.fits ?? true,
      cam: this.rig.mode,
      view: this.rig.showing,
      doorPrompt: this.sim.doorPrompt,
      doors: this.doors,
      reminders: this.sim.reminders,
      boarded: this.sim.stop ? (this.stationView(this.sim.stop.pieceId)?.boarded ?? true) : true,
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
      warp: (metres: number) => {
        for (let d = 0; d < metres; d += 5) {
          this.sim.s += 5;
          this.route.update(this.sim.s);
        }
      },
    };
  }
}
