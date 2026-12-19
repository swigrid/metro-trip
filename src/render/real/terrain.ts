/*
 * The realistic land on screen (ukážka krajiny, docs/ukazka-krajina.md).
 *
 * Nested square grids round the camera (a geometry clipmap): the nearest has
 * a vertex every metre, each next one twice as coarse and twice as wide, out
 * to about 1.5 km. Each level draws its heights into a small float texture
 * with the land's function (glsl.ts, the GPU twin of field.ts) only when it
 * moves or the line changes; its mesh then just reads them. A finer level
 * covers the middle of the next one, which drops its vertices there out of
 * sight, and the edge of every level eases into the coarser one.
 *
 * The surface is photo textured by what the land is: grass, forest floor,
 * scree and snow in the mountains, sand, red soil and banded sandstone in the
 * desert, rock wherever it is steep or cut, gravel by the line.
 */
import type { DataArrayTexture } from 'three';
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  FloatType,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Mesh,
  MeshDepthMaterial,
  MeshStandardMaterial,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  RGBADepthPacking,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type WebGLRenderer,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { LandField } from './field';
import { MAX_SEGS } from './field';
import { HEIGHT_FRAG, HEIGHT_VERT } from './glsl';
import { LAND_LAYERS, layer } from './textures';
import { FOREST_GLSL } from './forest';

/** Cells across a level, metres per cell of the nearest, number of levels. */
const N = 96;
const CELL0 = 1;
const LEVELS = 6;
/** Texels across a level's height texture: a vertex each, and one more round it for the normals. */
const TEX = N + 3;
/** The levels centre a little ahead of the camera (more land in front than behind). */
const AHEAD = 30;
/** The data's origin moves in steps this big (float precision of the segments). */
const ORIGIN_STEP = 256;

interface Level {
  rt: WebGLRenderTarget;
  mesh: Mesh;
  mat: MeshStandardMaterial;
  depth: MeshDepthMaterial;
  cell: number;
  /** World xz of its middle vertex (snapped to twice its cell). */
  centre: Vector2;
  /** Its heights match the line and its centre. */
  fresh: boolean;
  uniforms: TerrainUniforms;
}

interface TerrainUniforms {
  uHeight: { value: WebGLRenderTarget['texture'] | null };
  uCoarse: { value: WebGLRenderTarget['texture'] | null };
  /** xz of its middle vertex, its cell, cells across. */
  uLvl: { value: Vector4 };
  /** World xz of the coarser level's texel (0, 0), its cell, its texels across. */
  uCoarseLvl: { value: Vector4 };
  /** The finer level's square, less a cell (min xz, max xz): its vertices drop out of sight. */
  uInner: { value: Vector4 };
  uLandC: { value: DataArrayTexture | null };
  uLandN: { value: DataArrayTexture | null };
  uSnow: { value: number };
}

export class RealTerrain {
  readonly levels: Level[] = [];
  private readonly data = new Float32Array(MAX_SEGS * 4 * 4);
  private readonly dataTex: DataTexture;
  private readonly pass: ShaderMaterial;
  private readonly passScene = new Scene();
  private readonly passCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly origin = new Vector2(Infinity, Infinity);
  private version = -1;
  private gfSig = '';
  /** Levels redrawn since the start (performance checks). */
  redraws = 0;
  private landC: DataArrayTexture | null = null;
  private landN: DataArrayTexture | null = null;
  private visible = false;

  constructor(
    private readonly renderer: WebGLRenderer,
    scene: Scene,
    private readonly field: LandField,
    relief: DataTexture,
  ) {
    this.dataTex = new DataTexture(this.data, MAX_SEGS, 4, RGBAFormat, FloatType);
    this.dataTex.minFilter = this.dataTex.magFilter = NearestFilter;
    this.pass = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: HEIGHT_VERT,
      fragmentShader: HEIGHT_FRAG,
      uniforms: {
        uData: { value: this.dataTex },
        uRelief: { value: relief },
        uSegN: { value: 0 },
        uGFN: { value: 0 },
        uOrigin: { value: new Vector2() },
        uCorner: { value: new Vector2() },
        uCell: { value: 1 },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quad = new Mesh(new PlaneGeometry(2, 2), this.pass);
    quad.frustumCulled = false;
    this.passScene.add(quad);

    const geo = gridGeometry(N);
    for (let l = 0; l < LEVELS; l++) {
      const rt = new WebGLRenderTarget(TEX, TEX, {
        type: HalfFloatType,
        format: RGBAFormat,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
      });
      const uniforms: TerrainUniforms = {
        uHeight: { value: rt.texture },
        uCoarse: { value: null },
        uLvl: { value: new Vector4() },
        uCoarseLvl: { value: new Vector4() },
        uInner: { value: new Vector4(1, 1, -1, -1) },
        uLandC: { value: null },
        uLandN: { value: null },
        uSnow: { value: 1 },
      };
      const mat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
      // Coarser levels give way where two overlap; the old ground plane wins where both lie level.
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = 1 + l * 0.5;
      mat.polygonOffsetUnits = 2 + l * 2;
      mat.onBeforeCompile = (shader) => terrainShader(shader, uniforms, false);
      mat.customProgramCacheKey = () => 'real-terrain';
      const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
      depth.onBeforeCompile = (shader) => terrainShader(shader, uniforms, true);
      depth.customProgramCacheKey = () => 'real-terrain-depth';
      const mesh = new Mesh(geo, mat);
      mesh.customDepthMaterial = depth;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = l <= 2;
      mesh.renderOrder = -5;
      mesh.visible = false;
      mesh.name = `real-terrain-${l}`;
      scene.add(mesh);
      this.levels.push({
        rt,
        mesh,
        mat,
        depth,
        cell: CELL0 * 2 ** l,
        centre: new Vector2(Infinity, Infinity),
        fresh: false,
        uniforms,
      });
    }
    for (let l = 0; l < LEVELS; l++)
      this.levels[l]!.uniforms.uCoarse.value = this.levels[Math.min(LEVELS - 1, l + 1)]!.rt.texture;
  }

  setTextures(colour: DataArrayTexture, normal: DataArrayTexture): void {
    this.landC = colour;
    this.landN = normal;
    for (const l of this.levels) {
      l.uniforms.uLandC.value = colour;
      l.uniforms.uLandN.value = normal;
    }
  }

  get ready(): boolean {
    return !!this.landC && !!this.landN;
  }

  /**
   * Follow the camera; redraw the levels that moved or whose line changed
   * (`budget`: most levels redrawn this frame, the nearest first).
   * `show`: is there any realistic land near at all (else nothing is drawn).
   */
  update(camera: Camera, show: boolean, budget = 2): void {
    this.visible = show && this.ready;
    for (const l of this.levels) l.mesh.visible = this.visible;
    if (!this.visible) return;
    const cam = camera.position;
    const fwd = camera.getWorldDirection(tmpDir);
    const fl = Math.hypot(fwd.x, fwd.z) || 1;
    const cx = cam.x + (fwd.x / fl) * AHEAD;
    const cz = cam.z + (fwd.z / fl) * AHEAD;
    // The data's origin, and the line near the camera.
    const ox = Math.round(cx / ORIGIN_STEP) * ORIGIN_STEP;
    const oz = Math.round(cz / ORIGIN_STEP) * ORIGIN_STEP;
    const gf = this.field.points;
    // The ground field changes a little every frame while a new piece fades in: redraw for it
    // only when it has changed enough (another world's land moved by more than a few metres).
    const sig = gf.length
      ? `${gf.length}:${Math.round(gf[0]!.x / 8)},${Math.round(gf[gf.length - 1]!.x / 8)}:${gf.reduce((n, p) => n + Math.round(p.penalty / 40), 0)}`
      : '0';
    let all = false;
    if (
      ox !== this.origin.x ||
      oz !== this.origin.y ||
      this.version !== this.field.version ||
      sig !== this.gfSig
    ) {
      this.origin.set(ox, oz);
      this.version = this.field.version;
      this.gfSig = sig;
      const n = this.field.pack(cx, cz, ox, oz, this.data);
      this.dataTex.needsUpdate = true;
      this.pass.uniforms.uSegN!.value = n.segs;
      this.pass.uniforms.uGFN!.value = n.gf;
      (this.pass.uniforms.uOrigin!.value as Vector2).set(ox, oz);
      all = true;
    }
    for (const [i, l] of this.levels.entries()) {
      const step = l.cell * 2;
      const nx = Math.round(cx / step) * step;
      const nz = Math.round(cz / step) * step;
      if (nx !== l.centre.x || nz !== l.centre.y) {
        l.centre.set(nx, nz);
        l.fresh = false;
      }
      if (all) l.fresh = false;
      l.uniforms.uLvl.value.set(nx, nz, l.cell, N);
      const finer = this.levels[i - 1];
      if (finer) {
        const half = (N / 2) * finer.cell - l.cell;
        l.uniforms.uInner.value.set(
          finer.centre.x - half,
          finer.centre.y - half,
          finer.centre.x + half,
          finer.centre.y + half,
        );
      } else l.uniforms.uInner.value.set(1, 1, -1, -1);
    }
    for (const [i, l] of this.levels.entries()) {
      const coarse = this.levels[Math.min(LEVELS - 1, i + 1)]!;
      const cc = coarse.cell;
      l.uniforms.uCoarseLvl.value.set(
        coarse.centre.x - (N / 2 + 1) * cc,
        coarse.centre.y - (N / 2 + 1) * cc,
        cc,
        TEX,
      );
    }
    // Redraw stale levels, nearest first, a few per frame (all of them when everything is stale).
    const stale = this.levels.filter((l) => !l.fresh);
    const n = stale.length === LEVELS ? LEVELS : Math.min(budget, stale.length);
    if (!n) return;
    const prev = this.renderer.getRenderTarget();
    const xr = this.renderer.xr.enabled;
    this.renderer.xr.enabled = false;
    const auto = this.renderer.autoClear;
    this.renderer.autoClear = false;
    for (const l of stale.slice(0, n)) {
      (this.pass.uniforms.uCorner!.value as Vector2).set(
        l.centre.x - (N / 2 + 1) * l.cell - ox,
        l.centre.y - (N / 2 + 1) * l.cell - oz,
      );
      this.pass.uniforms.uCell!.value = l.cell;
      this.renderer.setRenderTarget(l.rt);
      this.renderer.render(this.passScene, this.passCam);
      l.fresh = true;
      this.redraws++;
    }
    this.renderer.autoClear = auto;
    this.renderer.xr.enabled = xr;
    this.renderer.setRenderTarget(prev);
  }

  /** Snow on the mountains' tops (0..1). */
  set snow(v: number) {
    for (const l of this.levels) l.uniforms.uSnow.value = v;
  }
}

const tmpDir = new Vector3();

/** A square grid of n x n cells; x and z are the vertex's column and row. */
function gridGeometry(n: number): BufferGeometry {
  const pos = new Float32Array((n + 1) * (n + 1) * 3);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.set([i, 0, j], (j * (n + 1) + i) * 3);
  const idx = new Uint32Array(n * n * 6);
  let k = 0;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i;
      const b = a + 1;
      const c = a + n + 1;
      const d = c + 1;
      // Alternate the diagonal so the grid has no direction.
      if ((i + j) % 2) idx.set([a, c, b, b, c, d], k);
      else idx.set([a, c, d, a, d, b], k);
      k += 6;
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(new BufferAttribute(idx, 1));
  return g;
}

const L = (n: string) => layer(LAND_LAYERS, n);

/** The terrain's own parts of MeshStandardMaterial (or of the shadow's depth material). */
const DEBUG = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('dbg') : null;

function terrainShader(
  shader: WebGLProgramParametersWithUniforms,
  u: TerrainUniforms,
  depthOnly: boolean,
): void {
  Object.assign(shader.uniforms, u);
  if (DEBUG !== null) shader.fragmentShader = `#define REAL_DEBUG ${+DEBUG}\n` + shader.fragmentShader;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform sampler2D uHeight;
      uniform sampler2D uCoarse;
      uniform vec4 uLvl;
      uniform vec4 uCoarseLvl;
      uniform vec4 uInner;
      varying vec3 vLand;
      varying vec2 vTex;`,
    )
    .replace(
      '#include <begin_vertex>',
      `vec2 ij = position.xz;
      vec2 wxz = uLvl.xy + (ij - uLvl.w * 0.5) * uLvl.z;
      vec4 hv = texelFetch(uHeight, ivec2(ij) + 1, 0);
      float h = hv.x;
      // Ease into the coarser level towards the edge.
      float edge = max(abs(ij.x - uLvl.w * 0.5), abs(ij.y - uLvl.w * 0.5)) / (uLvl.w * 0.5);
      float m = smoothstep(0.78, 0.98, edge);
      if (m > 0.0) {
        vec2 cuv = ((wxz - uCoarseLvl.xy) / uCoarseLvl.z + 0.5) / uCoarseLvl.w;
        h = mix(h, texture(uCoarse, cuv).x, m);
      }
      // Under the finer level, and on another world's flat land: out of sight below.
      if (all(greaterThan(wxz, uInner.xy)) && all(lessThan(wxz, uInner.zw))) h -= 60.0;
      if (hv.w < 0.02) h -= 40.0;
      vec3 transformed = vec3(wxz.x, h, wxz.y);
      vLand = vec3(wxz.x, h, wxz.y);
      vTex = (ij + 1.5) / (uLvl.w + 3.0);`,
    );
  if (depthOnly) return;
  shader.vertexShader = shader.vertexShader.replace(
    '#include <beginnormal_vertex>',
    'vec3 objectNormal = vec3(0.0, 1.0, 0.0);',
  );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      precision highp sampler2DArray;
      uniform sampler2D uHeight;
      uniform vec4 uLvl;
      uniform sampler2DArray uLandC;
      uniform sampler2DArray uLandN;
      uniform float uSnow;
      varying vec3 vLand;
      varying vec2 vTex;
      vec3 landN;
      float landRough;
      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm2(vec2 p) { return vnoise(p) * 0.6 + vnoise(p * 2.7 + 13.1) * 0.4; }
      // Where the forest grows (the same mask places the trees, see forest.ts).
      ${FOREST_GLSL}
      // A layer seen from above: colour and the normal tilted by its normal map.
      struct Tap { vec3 c; vec3 n; };
      Tap topTap(float lay, vec2 uv, vec2 dx, vec2 dy, vec3 n) {
        Tap t;
        t.c = textureGrad(uLandC, vec3(uv, lay), dx, dy).rgb;
        vec3 m = textureGrad(uLandN, vec3(uv, lay), dx, dy).rgb * 2.0 - 1.0;
        t.n = normalize(n + vec3(m.x, 0.0, -m.y) * 0.9);
        return t;
      }
      // A layer on rock: three projections blended by the slope (no stretching on cliffs).
      // Gradients are passed in, so it may be sampled inside a branch.
      Tap triTap(float lay, vec3 p, float scale, vec3 n, vec3 dpx, vec3 dpy) {
        vec3 w = pow(abs(n), vec3(4.0));
        w /= (w.x + w.y + w.z);
        vec3 q = p / scale, qx = dpx / scale, qy = dpy / scale;
        vec3 cx = textureGrad(uLandC, vec3(q.zy, lay), qx.zy, qy.zy).rgb;
        vec3 cy = textureGrad(uLandC, vec3(q.xz, lay), qx.xz, qy.xz).rgb;
        vec3 cz = textureGrad(uLandC, vec3(q.xy, lay), qx.xy, qy.xy).rgb;
        vec3 mx = textureGrad(uLandN, vec3(q.zy, lay), qx.zy, qy.zy).rgb * 2.0 - 1.0;
        vec3 my = textureGrad(uLandN, vec3(q.xz, lay), qx.xz, qy.xz).rgb * 2.0 - 1.0;
        vec3 mz = textureGrad(uLandN, vec3(q.xy, lay), qx.xy, qy.xy).rgb * 2.0 - 1.0;
        Tap t;
        t.c = cx * w.x + cy * w.y + cz * w.z;
        vec3 nx = vec3(0.0, mx.y, mx.x) * sign(n.x);
        vec3 ny = vec3(my.x, 0.0, -my.y);
        vec3 nz = vec3(mz.x, mz.y, 0.0) * sign(n.z);
        t.n = normalize(n + (nx * w.x + ny * w.y + nz * w.z) * 0.9);
        return t;
      }
      // The same, colour only (far off, or at a big scale to break the near one's repeats).
      vec3 triFar(float lay, vec3 p, float scale, vec3 n, vec3 dpx, vec3 dpy) {
        vec3 w = pow(abs(n), vec3(4.0));
        w /= (w.x + w.y + w.z);
        vec3 q = p / scale, qx = dpx / scale, qy = dpy / scale;
        return textureGrad(uLandC, vec3(q.zy, lay), qx.zy, qy.zy).rgb * w.x
          + textureGrad(uLandC, vec3(q.xz, lay), qx.xz, qy.xz).rgb * w.y
          + textureGrad(uLandC, vec3(q.xy, lay), qx.xy, qy.xy).rgb * w.z;
      }
      vec3 lum(vec3 c) { return vec3(dot(c, vec3(0.299, 0.587, 0.114))); }`,
    )
    .replace(
      '#include <map_fragment>',
      `{
        float cell = uLvl.z;
        float tx = 1.0 / (uLvl.w + 3.0);
        vec4 hv = texture(uHeight, vTex);
        float hl = texture(uHeight, vTex - vec2(tx, 0.0)).x;
        float hr = texture(uHeight, vTex + vec2(tx, 0.0)).x;
        float hd = texture(uHeight, vTex - vec2(0.0, tx)).x;
        float hu = texture(uHeight, vTex + vec2(0.0, tx)).x;
        vec3 n = normalize(vec3(hl - hr, 2.0 * cell, hd - hu));
        vec3 p = vLand;
        float dist = length(p - cameraPosition);
        float slope = 1.0 - n.y;
        float rockCut = max(hv.y, 0.0);
        float shelf = max(-hv.y, 0.0);
        float desert = hv.z;
        float macro = fbm2(p.xz / 110.0);
        float meso = fbm2(p.xz / 23.0);
        float micro = fbm2(p.xz / 6.0);
        // Near and far scales of the flat layers (metres per repeat).
        vec2 uvG = p.xz / 7.5;
        vec2 gdx = dFdx(uvG), gdy = dFdy(uvG);
        vec2 uvS = p.xz / 2.6;
        vec2 sdx = dFdx(uvS), sdy = dFdy(uvS);
        vec2 uvF = p.xz / 41.0;
        vec2 fdx = dFdx(uvF), fdy = dFdy(uvF);
        float farK = smoothstep(30.0, 260.0, dist);
        vec3 dpx = dFdx(p), dpy = dFdy(p);
        // Far off only colours are sampled (no normal maps): the haze hides the rest.
        bool near = dist < 380.0;
        vec3 col = vec3(0.0);
        vec3 nn = n;
        // Rock where it is steep or cut; patchy at the edge, as real slopes are.
        float rock = max(rockCut * 0.9, smoothstep(0.32, 0.46, slope + (meso - 0.5) * 0.26));
        if (desert < 0.999) {
          Tap gr = topTap(${L('meadow')}.0, uvG, gdx, gdy, n);
          vec3 grFar = textureGrad(uLandC, vec3(uvF, ${L('meadow')}.0), fdx, fdy).rgb;
          vec3 gc = mix(gr.c, grFar, 0.3 + 0.45 * farK);
          // Green alpine meadow, turning golden in patches (late summer); its rocks show
          // grey from afar, so far off it is greener still.
          float gl = lum(gc).x;
          vec3 green = mix(gc * vec3(0.66, 1.0, 0.44) * 1.22, vec3(0.42, 0.56, 0.24) * (0.6 + gl), 0.25 + 0.35 * farK);
          vec3 gold = lum(gc) * vec3(1.3, 1.1, 0.6);
          vec3 c = mix(green, gold, smoothstep(0.5, 0.8, macro) * 0.55);
          vec3 cn = gr.n;
          // Needles under the trees (trees stand only where it is not steep, see forest.ts).
          float forest = forestMask(p) * (1.0 - smoothstep(0.18, 0.28, slope));
          if (forest > 0.01) {
            Tap fo = topTap(${L('forest')}.0, uvS, sdx, sdy, n);
            c = mix(c, fo.c * vec3(0.72, 0.68, 0.6), forest * 0.6);
            cn = normalize(mix(cn, fo.n, forest));
          }
          // Scree at the foot of cliffs, and the rock itself: grey alpine limestone with strata.
          float scree = smoothstep(0.16, 0.3, slope) * (1.0 - rock) * smoothstep(0.45, 0.75, meso);
          if (max(rock, scree) > 0.01) {
            vec3 rkFar = triFar(${L('rock')}.0, p, 29.0, n, dpx, dpy);
            vec3 rc = rkFar;
            vec3 rn = n;
            if (near) {
              Tap rk = triTap(${L('rock')}.0, p, 5.3, n, dpx, dpy);
              rc = mix(rk.c, rkFar, 0.3 + 0.45 * farK);
              rn = rk.n;
            }
            float strata = 0.82 + 0.18 * sin(p.y * 0.9 + meso * 5.0) * sin(p.y * 0.23 + macro * 3.0);
            rc = mix(rc, lum(rc) * vec3(1.0, 1.0, 1.03), 0.82) * 1.12 * strata;
            rc *= mix(vec3(1.0), vec3(0.86, 0.84, 0.8), smoothstep(0.4, 0.8, micro));
            c = mix(c, rc * 0.92, scree * 0.6);
            c = mix(c, rc, rock);
            cn = normalize(mix(cn, rn, rock));
          }
          // Snow up high on the gentler slopes.
          float line = 92.0 + macro * 55.0 - micro * 10.0;
          float snow = uSnow * smoothstep(line, line + 14.0, p.y) * (1.0 - smoothstep(0.5, 0.72, slope - smoothstep(100.0, 140.0, p.y) * 0.3));
          if (snow > 0.01) {
            Tap sn = topTap(${L('snow')}.0, uvS * 0.8, sdx * 0.8, sdy * 0.8, n);
            c = mix(c, sn.c * 1.08, snow);
            cn = normalize(mix(cn, sn.n, snow));
          }
          // Gravel on the shoulders of the line and the roads.
          if (shelf > 0.01) {
            Tap gv = topTap(${L('rock')}.0, uvS, sdx, sdy, n);
            c = mix(c, lum(gv.c) * vec3(0.82, 0.8, 0.77), shelf * 0.9);
            cn = normalize(mix(cn, gv.n, shelf * 0.9));
          }
          col += c * (1.0 - desert);
          nn = cn;
        }
        if (desert > 0.001) {
          Tap sa = topTap(${L('sand')}.0, uvS * 0.6, sdx * 0.6, sdy * 0.6, n);
          vec3 saFar = textureGrad(uLandC, vec3(uvF, ${L('sand')}.0), fdx, fdy).rgb;
          vec3 c = mix(sa.c, saFar, 0.35 + 0.4 * farK) * vec3(1.08, 0.92, 0.78);
          vec3 cn = sa.n;
          float soil = smoothstep(0.3, 0.7, meso + slope * 1.6);
          if (soil > 0.01) {
            Tap rs = topTap(${L('redsoil')}.0, uvS * 0.8, sdx * 0.8, sdy * 0.8, n);
            c = mix(c, rs.c * vec3(1.05, 0.9, 0.85), soil);
            cn = normalize(mix(cn, rs.n, soil));
          }
          // Banded sandstone on cliffs and cuts: red layers of the rock by height.
          if (rock > 0.01) {
            vec3 cyFar = triFar(${L('canyon')}.0, p, 33.0, n, dpx, dpy);
            vec3 cyc = cyFar;
            vec3 cyn = n;
            if (near) {
              Tap cy = triTap(${L('canyon')}.0, p, 6.5, n, dpx, dpy);
              cyc = mix(cy.c, cyFar, 0.45);
              cyn = cy.n;
            }
            float band = sin(p.y * 0.36 + macro * 4.0 + meso * 1.5) * 0.5 + 0.5;
            float band2 = sin(p.y * 1.3 + meso * 4.0) * 0.5 + 0.5;
            vec3 bandCol = mix(vec3(1.12, 0.8, 0.62), vec3(0.8, 0.48, 0.34), band) * (0.88 + 0.24 * band2);
            // Desert varnish: dark streaks running down the cliffs.
            float streak = smoothstep(0.55, 0.8, vnoise(vec2(p.x * 0.35 + p.z * 0.35, p.y * 0.025)));
            vec3 cc = cyc * bandCol * 1.25 * (1.0 - streak * 0.35);
            c = mix(c, cc, rock);
            cn = normalize(mix(cn, cyn, rock));
          }
          if (shelf > 0.01) {
            Tap gv = topTap(${L('redsoil')}.0, uvS * 1.5, sdx * 1.5, sdy * 1.5, n);
            c = mix(c, gv.c * vec3(0.9, 0.82, 0.76), shelf * 0.8);
          }
          col += c * desert;
          nn = normalize(mix(nn, cn, desert));
        }
        // Big patches of lighter and darker land, so no tile repeats in sight.
        col *= mix(0.84 + 0.32 * macro, 0.9 + 0.2 * macro, desert);
        #ifdef REAL_DEBUG
        col = textureGrad(uLandC, vec3(uvG, float(REAL_DEBUG)), gdx, gdy).rgb;
        nn = n;
        #endif
        diffuseColor.rgb = col;
        landN = nn;
        landRough = 0.86 + 0.1 * micro;
      }`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `normal = normalize((viewMatrix * vec4(landN, 0.0)).xyz);
      nonPerturbedNormal = normal;`,
    )
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = landRough;');
}
