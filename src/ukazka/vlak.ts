/*
 * The design preview of the new metro (ukazka-vlak.html), apart from the game:
 * today's and the new model on the same track, to turn, zoom, light at night,
 * open the doors, let it roll, paint it like the workshop does and compare.
 * URL: ?model=dnes|novy&pohlad=cela|celo|zadok|podvozok|strecha|hra&noc=1&jazda=1&dvere=1&ui=0
 */
import {
  AmbientLight,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  FrontSide,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PAINT, type PaintColor } from '../core/workshop';
import { ALL_STICKERS } from '../core/album';
import { SECOND_LAT } from '../core/doubleTrack';
import { WIRE_HEIGHT } from '../core/catenary';
import { MAT } from '../render/materials';
import { DetailedMetro } from '../render/metroDetail';
import { DETAIL, SHADOW_LAYER } from '../render/detailKit';
import { BOGIE, CAR_GAP, CAR_LENGTH, type TrainBase, type TrainTrack } from '../render/train';
import { RAIL_TOP, GAUGE_HALF } from '../render/trackView';
import { paintedSet, trainSet } from '../render/trainSets';
import { buildTrain } from '../render/detailTrains';
import { PREVIEW_SETS } from './sets';

const params = new URLSearchParams(location.search);
const app = document.getElementById('app')!;

const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
app.prepend(renderer.domElement);

const scene = new Scene();
const camera = new PerspectiveCamera(40, 1, 0.1, 600);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.minDistance = 1.2;
controls.maxDistance = 120;
controls.maxPolarAngle = Math.PI * 0.495;

// The meadow's light (core/worlds.ts) and, at night, the city's.
const hemi = new HemisphereLight(0xdcefff, 0x5d7f45, 1.25);
const sun = new DirectionalLight(0xfff1d6, 2.6);
const fill = new AmbientLight(0xffffff, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 200 });
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.04;
sun.shadow.camera.layers.enable(SHADOW_LAYER);
const SUN_DIR = new Vector3(Math.cos(0.85) * Math.cos(0.75), Math.sin(0.85), Math.cos(0.85) * Math.sin(0.75));
sun.position.copy(SUN_DIR).multiplyScalar(80);
scene.add(hemi, sun, sun.target, fill);

// ---------- the track: ballast, sleepers and rails on both tracks, the overhead line ----------

const world = new Group();
scene.add(world);
const ground = new Mesh(new PlaneGeometry(600, 600), new MeshLambertMaterial({ color: 0x68a64c }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.02;
ground.receiveShadow = true;
world.add(ground);

/** Straight, or a curve of this radius (to watch the bogies turn). */
let radius = Infinity;
const trackPoint = (s: number, lat: number, out: Vector3): Vector3 => {
  if (!isFinite(radius)) return out.set(s, 0, lat);
  const a = s / radius;
  return out.set(Math.sin(a) * (radius - lat), 0, radius - Math.cos(a) * (radius - lat));
};
const heading = (s: number) => (isFinite(radius) ? s / radius : 0);

const SLEEPER_GAP = 0.65;
const SLEEPERS = 140;
const sleeperGeo = new BoxGeometry(0.24, 0.14, 2.5);
const sleepers = [0, SECOND_LAT].map(() => {
  const m = new InstancedMesh(sleeperGeo, MAT.sleeper, SLEEPERS);
  m.receiveShadow = true;
  world.add(m);
  return m;
});
const railGeo = new BoxGeometry(SLEEPER_GAP + 0.01, 0.14, 0.08);
const rails = [0, SECOND_LAT].map(() => {
  const m = new InstancedMesh(railGeo, MAT.rail, SLEEPERS * 2);
  m.receiveShadow = true;
  world.add(m);
  return m;
});
const ballastMat = new MeshLambertMaterial({ color: 0x9b948a });
const ballastGeo = new BoxGeometry(SLEEPER_GAP + 0.01, 0.2, Math.abs(SECOND_LAT) + 3.6);
const ballast = new InstancedMesh(ballastGeo, ballastMat, SLEEPERS);
ballast.receiveShadow = true;
world.add(ballast);
const wireMat = MAT.wire;
const wireGeo = new CylinderGeometry(0.012, 0.012, 1, 4);
wireGeo.translate(0, 0.5, 0);
const WIRE_SEG = 2.5;
const wires = new InstancedMesh(wireGeo, wireMat, 2 * 64);
world.add(wires);
const mastMat = new MeshLambertMaterial({ color: 0x8a929c });
const masts = new Group();
world.add(masts);

const tM = new Matrix4();
const tV = new Vector3();
const tW = new Vector3();
const UPV = new Vector3(0, 1, 0);
const tQ = new Quaternion();
const tS = new Vector3();
/** Zig-zag of the contact wire (as the game's, see core/catenary.ts). */
const stagger = (s: number) => 0.24 * (1 - 2 * Math.abs(((((s / 30) % 1) + 1) % 1) - 0.5) * 2);

/** Lay the track around the train; `shift` slides it backwards while the train "rides" in place. */
function layTrack(shift: number): void {
  for (let t = 0; t < 2; t++) {
    const lat = t === 0 ? 0 : SECOND_LAT;
    for (let k = 0; k < SLEEPERS; k++) {
      const s = (k - SLEEPERS / 2) * SLEEPER_GAP - (shift % SLEEPER_GAP);
      trackPoint(s, lat, tV);
      const h = heading(s);
      tM.makeRotationY(-h).setPosition(tV.x, RAIL_TOP - 0.2, tV.z);
      sleepers[t]!.setMatrixAt(k, tM);
      for (const side of [-1, 1]) {
        trackPoint(s, lat + side * GAUGE_HALF, tV);
        tM.makeRotationY(-h).setPosition(tV.x, RAIL_TOP - 0.07, tV.z);
        rails[t]!.setMatrixAt(k * 2 + (side > 0 ? 1 : 0), tM);
      }
      if (t === 0) {
        trackPoint(s, SECOND_LAT / 2, tV);
        tM.makeRotationY(-h).setPosition(tV.x, 0.08, tV.z);
        ballast.setMatrixAt(k, tM);
      }
    }
    sleepers[t]!.instanceMatrix.needsUpdate = true;
    rails[t]!.instanceMatrix.needsUpdate = true;
  }
  ballast.instanceMatrix.needsUpdate = true;
  // Contact wires over both tracks.
  let n = 0;
  for (let t = 0; t < 2; t++) {
    const lat = t === 0 ? 0 : SECOND_LAT;
    for (let k = 0; k < 64; k++) {
      const s0 = (k - 32) * WIRE_SEG - (shift % 30);
      const a = trackPoint(s0, lat + stagger(s0 + shift), tV).setY(RAIL_TOP + WIRE_HEIGHT);
      const b = trackPoint(s0 + WIRE_SEG, lat + stagger(s0 + WIRE_SEG + shift), tW).setY(
        RAIL_TOP + WIRE_HEIGHT,
      );
      const d = b.sub(a);
      const l = d.length();
      tQ.setFromUnitVectors(UPV, d.normalize());
      tM.compose(a, tQ, tS.set(1, l, 1));
      wires.setMatrixAt(n++, tM);
    }
  }
  wires.instanceMatrix.needsUpdate = true;
  // Masts every 30 m beyond the second track, with an arm over both tracks.
  masts.clear();
  for (let k = -4; k <= 4; k++) {
    const s = k * 30 - (shift % 30);
    const p = trackPoint(s, SECOND_LAT - 2.4, new Vector3());
    const h = heading(s);
    const mast = new Mesh(new BoxGeometry(0.26, RAIL_TOP + WIRE_HEIGHT + 1.4, 0.26), mastMat);
    mast.position.set(p.x, (RAIL_TOP + WIRE_HEIGHT + 1.4) / 2, p.z);
    mast.castShadow = true;
    const arm = new Mesh(new BoxGeometry(0.1, 0.1, -SECOND_LAT + 3.6), mastMat);
    const m = trackPoint(s, SECOND_LAT / 2 - 0.6, new Vector3());
    arm.position.set(m.x, RAIL_TOP + WIRE_HEIGHT + 1.1, m.z);
    arm.rotation.y = -h;
    masts.add(mast, arm);
  }
}

// ---------- the trains ----------

const ownTrack: TrainTrack = {
  pointAt: (s, out = new Vector3()) => trackPoint(s, 0, out),
  wireAt: (s, out) => trackPoint(s, stagger(s + shiftNow), out).setY(RAIL_TOP + WIRE_HEIGHT),
  hasWire: () => true,
};

let model: 'dnes' | 'novy' = params.get('model') === 'dnes' ? 'dnes' : 'novy';
let night = params.get('noc') === '1';
let riding = params.get('jazda') === '1';
let doorsWanted = params.get('dvere') === '1' ? 1 : 0;
let doors = doorsWanted;
let body: PaintColor | null = null;
let stripe: PaintColor | null = null;
let stickers = params.get('nalepky') === '1';
let shiftNow = 0;
let train: TrainBase;
let buildMs = 0;

let setId = PREVIEW_SETS.some((p) => p.id === params.get('suprava')) ? params.get('suprava')! : 'green';
const baseSet = () => trainSet(setId);
const len = () => baseSet().cars * CAR_LENGTH + (baseSet().cars - 1) * CAR_GAP;
const sFront = () => len() / 2;

function build(): void {
  train?.dispose();
  const set = paintedSet(baseSet(), body ? PAINT[body] : null, stripe ? PAINT[stripe] : null);
  const t0 = performance.now();
  train = buildTrain(set, model === 'novy');
  buildMs = performance.now() - t0;
  if (stickers) train.putStickers(ALL_STICKERS.filter((_, i) => i % 5 === 0).slice(0, 3));
  train.group.traverse((o: Object3D) => {
    if ((o as Mesh).isMesh && (o as Mesh).castShadow) (o as Mesh).receiveShadow = false;
  });
  scene.add(train.group, train.effects);
  stats();
}

/** Triangles and draw calls of the train alone (its meshes, instanced ones counted per instance). */
function count(t: TrainBase): { tris: number; calls: number; shadow: number } {
  let tris = 0;
  let calls = 0;
  let shadow = 0;
  t.group.traverse((o: Object3D) => {
    const m = o as Mesh;
    if (!m.isMesh || !m.visible) return;
    const g = m.geometry;
    const n = (g.index ? g.index.count : g.attributes.position!.count) / 3;
    const inst = (m as unknown as InstancedMesh).isInstancedMesh ? (m as unknown as InstancedMesh).count : 1;
    // Shadow stand-ins (their own layer) are drawn only into the shadow map.
    if (m.layers.mask !== 1) {
      if (m.castShadow) shadow++;
      return;
    }
    tris += n * inst;
    calls++;
    if (m.castShadow) shadow++;
  });
  return { tris: Math.round(tris), calls, shadow };
}

// ---------- the camera's views ----------

type View =
  | 'cela'
  | 'vzadu'
  | 'celo'
  | 'zadok'
  | 'lavy'
  | 'pravy'
  | 'zhora'
  | 'podvozok'
  | 'strecha'
  | 'hra'
  | 'dialka';
const views: Record<View, () => { eye: Vector3; at: Vector3; fov: number }> = {
  cela: () => ({ eye: new Vector3(12.8, 4.4, 16.8), at: new Vector3(0.6, 1.75, 0), fov: 40 }),
  // The whole train at an angle from behind, from the other side.
  vzadu: () => ({ eye: new Vector3(-12.8, 4.4, -16.8), at: new Vector3(-0.6, 1.75, 0), fov: 40 }),
  celo: () => ({
    eye: new Vector3(len() / 2 + 5.4, 2.7, 4.6),
    at: new Vector3(len() / 2 + 0.2, 1.75, 0),
    fov: 40,
  }),
  // Square from each side, and from above.
  pravy: () => ({ eye: new Vector3(0, 2.2, 24), at: new Vector3(0, 1.7, 0), fov: 44 }),
  lavy: () => ({ eye: new Vector3(0, 2.2, -24), at: new Vector3(0, 1.7, 0), fov: 44 }),
  zhora: () => ({ eye: new Vector3(0.01, 30, 0.5), at: new Vector3(0, 1.5, 0), fov: 42 }),
  zadok: () => ({
    eye: new Vector3(-len() / 2 - 6.2, 3.6, 3.2),
    at: new Vector3(-len() / 2 + 0.6, 1.8, 0),
    fov: 40,
  }),
  podvozok: () => {
    // A steam engine: its driving wheels and rods; a train with bogies: the first bogie.
    const x = sFront() - CAR_LENGTH / 2 + (baseSet().kind === 'steam' ? 0.9 : -BOGIE);
    return { eye: new Vector3(x + 1.6, 0.85, 3.4), at: new Vector3(x, 0.45, 0.8), fov: 40 };
  },
  strecha: () => {
    if (baseSet().kind === 'steam') {
      const x = sFront() - CAR_LENGTH / 2 + 0.6;
      return { eye: new Vector3(x + 3.4, 5.6, 4.6), at: new Vector3(x, 3.0, 0), fov: 40 };
    }
    const x = sFront() - CAR_LENGTH / 2 - 1.35;
    return { eye: new Vector3(x + 3.6, 6.6, 4.4), at: new Vector3(x + 0.6, 3.75, 0), fov: 40 };
  },
  // Like the game's own camera behind the train (render/cameraRig.ts, 'chase'): 11 m behind
  // the tail, 4.7 m up, 1.4 m out to the side away from the second track, looking ahead.
  hra: () => ({
    eye: new Vector3(-len() / 2 - 11, 4.7, 1.4),
    at: new Vector3(len() / 2 + 10, 2.4, 0),
    fov: 56,
  }),
  // Far away (like the view from high above or a train coming the other way): the simpler look.
  dialka: () => ({ eye: new Vector3(34, 26, 52), at: new Vector3(0, 1.6, 0), fov: 24 }),
};
let view: View = (params.get('pohlad') as View) in views ? (params.get('pohlad') as View) : 'cela';

function setView(v: View): void {
  view = v;
  const { eye, at, fov } = views[v]();
  camera.position.copy(eye);
  controls.target.copy(at);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  controls.update();
  paintUi();
}

// ---------- the panel ----------

const ui = params.get('ui') !== '0';
const panel = document.createElement('div');
panel.className = 'panel';
const info = document.createElement('div');
info.className = 'info';
if (ui) app.append(panel, info);

const VIEW_NAMES: Record<View, string> = {
  cela: 'Celá súprava',
  vzadu: 'Šikmo zozadu',
  celo: 'Čelo',
  zadok: 'Zadok',
  podvozok: 'Podvozok',
  strecha: 'Strecha a zberač',
  hra: 'Ako v hre',
  lavy: 'Ľavý bok',
  pravy: 'Pravý bok',
  zhora: 'Zhora',
  dialka: 'Z diaľky',
};

function paintUi(): void {
  if (!ui) return;
  const on = (b: boolean) => (b ? ' on' : '');
  panel.innerHTML = `
    <div class="row seg"><button data-a="model:dnes" class="${on(model === 'dnes')}">Dnešná</button><button data-a="model:novy" class="${on(model === 'novy')}">Nová</button></div>
    <div class="row sets">${PREVIEW_SETS.filter((p) => !p.id.startsWith('steam'))
      .map((p) => `<button data-a="set:${p.id}" class="${on(setId === p.id)}">${p.name}</button>`)
      .join('')}</div>
    <div class="row sets">${PREVIEW_SETS.filter((p) => p.id.startsWith('steam'))
      .map((p) => `<button data-a="set:${p.id}" class="${on(setId === p.id)}">${p.name}</button>`)
      .join('')}</div>
    <div class="row">${(Object.keys(VIEW_NAMES) as View[]).map((v) => `<button data-a="view:${v}" class="${on(view === v)}">${VIEW_NAMES[v]}</button>`).join('')}</div>
    <div class="row">
      <button data-a="night" class="${on(night)}">Noc</button>
      <button data-a="doors" class="${on(doorsWanted > 0)}">Dvere</button>
      <button data-a="ride" class="${on(riding)}">Jazda</button>
      <button data-a="curve" class="${on(isFinite(radius))}">Oblúk</button>
      <button data-a="stickers" class="${on(stickers)}">Nálepky</button>
      <button data-a="simple" class="${on(DETAIL.force)}">Jednoduchší (slabé zariadenie)</button>
    </div>
    <div class="row paint"><span>Telo</span>${(['white', 'red', 'blue', 'yellow', 'purple'] as PaintColor[]).map((c) => `<button data-a="body:${c}" class="dot${on(body === c)}" style="background:#${PAINT[c].toString(16).padStart(6, '0')}"></button>`).join('')}
      <span>Pruh</span>${(['green', 'orange', 'red', 'blue', 'black'] as PaintColor[]).map((c) => `<button data-a="stripe:${c}" class="dot${on(stripe === c)}" style="background:#${PAINT[c].toString(16).padStart(6, '0')}"></button>`).join('')}
      <button data-a="unpaint">Pôvodné</button></div>
    <div class="row links"><a href="./?vlak=novy&suprava=${setId}&mode=trip&world=meadow&nosw">V hre: nová ▸</a><a href="./?vlak=dnes&suprava=${setId}&mode=trip&world=meadow&nosw">V hre: dnešná ▸</a></div>`;
}

panel.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('button')?.dataset.a;
  if (!a) return;
  const [k, v] = a.split(':') as [string, string | undefined];
  switch (k) {
    case 'model':
      model = v as 'dnes' | 'novy';
      build();
      break;
    case 'view':
      setView(v as View);
      break;
    case 'set':
      setId = v!;
      body = stripe = null;
      build();
      setView(view);
      break;
    case 'night':
      night = !night;
      break;
    case 'doors':
      doorsWanted = doorsWanted ? 0 : 1;
      break;
    case 'ride':
      riding = !riding;
      break;
    case 'curve':
      radius = isFinite(radius) ? Infinity : 38;
      layTrack(shiftNow);
      break;
    case 'simple':
      DETAIL.force = !DETAIL.force;
      break;
    case 'stickers':
      stickers = !stickers;
      build();
      break;
    case 'body':
      body = v as PaintColor;
      build();
      break;
    case 'stripe':
      stripe = v as PaintColor;
      build();
      break;
    case 'unpaint':
      body = stripe = null;
      build();
      break;
    default:
      break;
  }
  paintUi();
});

let fps = 60;
function stats(): void {
  if (!ui || !train) return;
  const c = count(train);
  info.textContent = `${model === 'novy' ? 'Nová' : 'Dnešná'}: ${c.tris.toLocaleString('sk')} trojuholníkov · ${c.calls} vykresľovacích volaní (+${c.shadow} na tiene) · postavená za ${buildMs.toFixed(0)} ms · ${fps.toFixed(0)} fps${train instanceof DetailedMetro ? (train.isFar ? ' · do diaľky jednoduchšia' : ' · plný detail') : ''}`;
}

// ---------- every frame ----------

function resize(): void {
  const w = app.clientWidth || window.innerWidth;
  const h = app.clientHeight || window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

let last = performance.now();
let time = 0;
let fpsAcc = 0;
let fpsN = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  fpsAcc += dt;
  fpsN++;
  if (fpsAcc > 1) {
    fps = fpsN / fpsAcc;
    fpsAcc = 0;
    fpsN = 0;
    stats();
  }
  const speed = riding ? 6 : 0;
  shiftNow += speed * dt;
  if (riding) layTrack(shiftNow);
  doors += Math.sign(doorsWanted - doors) * Math.min(Math.abs(doorsWanted - doors), dt * 0.7);
  const n = night ? 1 : 0;
  hemi.color.set(night ? 0x6f7fb8 : 0xdcefff);
  hemi.groundColor.set(night ? 0x23262e : 0x5d7f45);
  hemi.intensity = night ? 0.7 : 1.25;
  sun.color.set(night ? 0x9fb4ff : 0xfff1d6);
  sun.intensity = night ? 0.45 : 2.6;
  document.body.classList.toggle('night', night);
  (ground.material as MeshLambertMaterial).color.set(night ? 0x30353f : 0x68a64c);
  train.update({
    track: ownTrack,
    sFront: sFront(),
    dt,
    time,
    speed,
    doors,
    doorSide: 1,
    night: n,
    tunnel: 0,
  });
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// The preview's own little stylesheet.
const css = document.createElement('style');
css.textContent = `
  html, body { margin: 0; height: 100%; overflow: hidden; background: linear-gradient(#4f9de6, #c4e6f7 62%); font: 15px/1.3 -apple-system, system-ui, sans-serif; }
  body.night { background: linear-gradient(#060a1e, #1f2c5a 62%); }
  #app { position: fixed; inset: 0; }
  canvas { display: block; touch-action: none; }
  .panel { position: fixed; left: 10px; top: 10px; right: 10px; display: flex; flex-direction: column; gap: 6px; pointer-events: none; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; pointer-events: auto; width: fit-content; background: rgba(15,24,52,.72); padding: 5px; border-radius: 14px; color: #fff; }
  .row span { padding: 0 4px 0 8px; opacity: .85; }
  button { border: 0; border-radius: 10px; padding: 9px 12px; background: rgba(255,255,255,.14); color: #fff; font: 600 15px/1 inherit; font-family: inherit; }
  button.on { background: #1f9d55; }
  .seg button { min-width: 92px; font-size: 17px; }
  .sets button { padding: 8px 10px; font-size: 14px; }
  button.dot { width: 30px; height: 30px; padding: 0; border-radius: 50%; border: 2px solid rgba(255,255,255,.6); }
  button.dot.on { border: 3px solid #fff; box-shadow: 0 0 0 2px #1f9d55; }
  .links a { color: #fff; font-weight: 700; padding: 9px 12px; text-decoration: none; background: #e0453a; border-radius: 10px; }
  .info { position: fixed; left: 10px; bottom: 10px; color: #fff; background: rgba(15,24,52,.72); padding: 8px 12px; border-radius: 12px; font-size: 13px; }
`;
document.head.append(css);

// Ready for screenshots: `window.__ukazka.ready`.
(window as unknown as { __ukazka: unknown }).__ukazka = {
  ready: false,
  count: () => count(train),
  /** Triangles per mesh of the train (where the detail goes). */
  breakdown: () => {
    const out: { name: string; tris: number; inst: number }[] = [];
    train.group.traverse((o: Object3D) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const g = m.geometry;
      const n = (g.index ? g.index.count : g.attributes.position!.count) / 3;
      const im = m as unknown as InstancedMesh;
      out.push({
        name: `${m.parent === train.group ? 'train' : 'car'}:${(m.material as { type: string }).type}`,
        tris: n,
        inst: im.isInstancedMesh ? im.count : 1,
      });
    });
    return out;
  },
  buildMs: () => buildMs,
  /** The train's own work each frame (placing cars, bogies, doors, pantographs): milliseconds per frame. */
  benchUpdate: (n = 2000) => {
    const t0 = performance.now();
    for (let i = 0; i < n; i++)
      train.update({
        track: ownTrack,
        sFront: sFront(),
        dt: 1 / 60,
        time: i / 60,
        speed: 8,
        doors: 0,
        doorSide: 1,
        night: 0,
        tunnel: 0,
      });
    return (performance.now() - t0) / n;
  },
  /** Measuring what costs what: switch parts of the new train's look off. */
  tweak: (o: {
    lambert?: boolean;
    front?: boolean;
    noShadow?: boolean;
    noInside?: boolean;
    noGlass?: boolean;
    hide?: string[];
  }) => {
    const swapped = new Map<object, MeshLambertMaterial>();
    train.group.traverse((obj: Object3D) => {
      const m = obj as Mesh;
      if (!m.isMesh) return;
      const mat = m.material as MeshLambertMaterial & {
        transparent: boolean;
        type: string;
        vertexColors: boolean;
      };
      if (o.noShadow) m.castShadow = false;
      if (o.hide?.includes(m.userData.part as string)) m.visible = false;
      if (o.noGlass && mat.transparent) m.visible = false;
      if (o.noInside && mat.type === 'MeshLambertMaterial') m.visible = false;
      if (o.lambert && mat.type === 'MeshPhongMaterial' && !mat.transparent) {
        let l = swapped.get(mat);
        if (!l) {
          l = new MeshLambertMaterial({ vertexColors: true, side: mat.side });
          swapped.set(mat, l);
        }
        m.material = l;
      }
      if (o.front) (m.material as MeshLambertMaterial).side = FrontSide;
      (m.material as MeshLambertMaterial).needsUpdate = true;
    });
  },
  /** Render the same frame `n` times and wait for the GPU: milliseconds per frame. */
  bench: (n = 60) => {
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    renderer.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      renderer.render(scene, camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }
    return (performance.now() - t0) / n;
  },
  /** Any camera, for close-ups: eye and target in metres (x along the train, front at +len/2). */
  cam: (eye: [number, number, number], at: [number, number, number], fov = 30) => {
    camera.position.set(...eye);
    controls.target.set(...at);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    controls.update();
  },
  /** The train's length and its cars, for placing close-ups. */
  info: () => ({ len: len(), cars: baseSet().cars, carLength: CAR_LENGTH, gap: CAR_GAP }),
  set: (o: { model?: 'dnes' | 'novy'; view?: View; night?: boolean; doors?: number; set?: string }) => {
    if ((o.model && o.model !== model) || (o.set && o.set !== setId)) {
      if (o.model) model = o.model;
      if (o.set) setId = o.set;
      build();
    }
    if (o.night !== undefined) night = o.night;
    if (o.doors !== undefined) doors = doorsWanted = o.doors;
    if (o.view) setView(o.view);
  },
};

resize();
layTrack(0);
build();
setView(view);
paintUi();
requestAnimationFrame((t) => {
  last = t;
  frame(t);
  (window as unknown as { __ukazka: { ready: boolean } }).__ukazka.ready = true;
});
