/*
 * What built things are made of in the realistic look: stone, concrete,
 * planks, slates, plaster, steel... Every vertex of a piece's merged scenery
 * carries a material number (GeoBuilder.mat, or found from its colour by
 * `materialOf`); this one shader paints each with its photo texture, seen
 * from three sides so nothing stretches, tinted by the vertex colour, and
 * gives it its roughness and metal. One draw call per piece, as before.
 */
import {
  type DataArrayTexture,
  MeshStandardMaterial,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { BUILT_LAYERS, layer } from './textures';

const B = (n: string) => layer(BUILT_LAYERS, n);

/** Material numbers. */
export const M = {
  plain: 0,
  ballast: 1,
  masonry: 2,
  concrete: 3,
  planks: 4,
  slates: 5,
  plaster: 6,
  adobe: 7,
  stone: 8,
  steel: 9,
  galvanized: 10,
  ceramic: 11,
  rail: 12,
  glass: 13,
  rubber: 14,
  paint: 15,
} as const;

/** Per material: texture layer (-1: none), metres per repeat, roughness, metalness. */
const PARAMS: [number, number, number, number][] = [];
PARAMS[M.plain] = [-1, 1, 0.75, 0];
PARAMS[M.ballast] = [B('ballast'), 1.4, 0.95, 0];
PARAMS[M.masonry] = [B('masonry'), 2.6, 0.9, 0];
PARAMS[M.concrete] = [B('concrete'), 2.8, 0.88, 0];
PARAMS[M.planks] = [B('planks'), 2.2, 0.82, 0];
PARAMS[M.slates] = [B('slates'), 3.0, 0.7, 0];
PARAMS[M.plaster] = [B('plaster'), 2.0, 0.9, 0];
PARAMS[M.adobe] = [B('adobe'), 2.4, 0.92, 0];
PARAMS[M.stone] = [B('stone'), 3.4, 0.9, 0];
PARAMS[M.steel] = [-1, 1, 0.5, 0.55];
PARAMS[M.galvanized] = [-1, 1, 0.42, 0.85];
PARAMS[M.ceramic] = [-1, 1, 0.18, 0];
PARAMS[M.rail] = [-1, 1, 0.32, 0.95];
PARAMS[M.glass] = [-1, 1, 0.06, 0.2];
PARAMS[M.rubber] = [-1, 1, 0.8, 0];
PARAMS[M.paint] = [-1, 1, 0.38, 0.1];

/** Colours the game's own builders use, and what they are in the realistic look. */
const BY_COLOUR = new Map<number, number>([
  [0x8f9196, M.ballast],
  [0x8d949c, M.galvanized],
  [0x6c7582, M.steel],
  [0x3a3f46, M.rubber],
  [0x8a3b26, M.ceramic],
  [0xb7b3aa, M.concrete],
  [0x2d2a28, M.rubber],
  [0x4a4440, M.rubber],
  [0xb9c1cb, M.rail],
  // The mountains' station, viaduct, bridge and tunnel.
  [0xb8bcc2, M.concrete],
  [0x7a5236, M.slates],
  [0x5a3a24, M.planks],
  [0x9a6a42, M.planks],
  [0x9aa3ad, M.masonry],
  [0x8a929c, M.masonry],
  [0xb7bec6, M.masonry],
  [0x5a6270, M.steel],
  [0x8d8f93, M.concrete],
  [0x8c8580, M.stone],
  [0x736c66, M.stone],
  [0xa59c90, M.masonry],
  [0xd8d2c4, M.masonry],
  // The desert's.
  [0xe0c89a, M.concrete],
  [0xc0703f, M.adobe],
  [0x8a5a36, M.planks],
  [0xf0dcb0, M.adobe],
  [0xd9a46a, M.masonry],
  [0xc8925a, M.masonry],
  [0xe6b87a, M.masonry],
  [0x9a6b3f, M.steel],
  [0xa85f34, M.stone],
  [0xd9b06a, M.masonry],
]);

export const materialOf = (color: number): number => BY_COLOUR.get(color) ?? M.plain;

export interface SceneryTextures {
  colour: DataArrayTexture;
  normal: DataArrayTexture;
}

const uniforms = {
  uBuiltC: { value: null as DataArrayTexture | null },
  uBuiltN: { value: null as DataArrayTexture | null },
  uMatP: { value: PARAMS.map(([l, s, r, m]) => new Vector4(l, s, r, m)) },
};

/** The textures arrived (they load after the game starts; until then built things are plain). */
export function setSceneryTextures(t: SceneryTextures): void {
  uniforms.uBuiltC.value = t.colour;
  uniforms.uBuiltN.value = t.normal;
}

export function sceneryShader(shader: WebGLProgramParametersWithUniforms): void {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      attribute float mat;
      varying float vMat;
      varying vec3 vWP;
      varying vec3 vWN;`,
    )
    .replace(
      '#include <fog_vertex>',
      `#include <fog_vertex>
      vMat = mat;
      {
        vec4 wp4 = vec4(transformed, 1.0);
        vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
          wn = mat3(instanceMatrix) * wn;
        #endif
        vWP = (modelMatrix * wp4).xyz;
        vWN = normalize(mat3(modelMatrix) * wn);
      }`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray uBuiltC;
      uniform sampler2DArray uBuiltN;
      uniform vec4 uMatP[${PARAMS.length}];
      varying float vMat;
      varying vec3 vWP;
      varying vec3 vWN;
      vec3 builtN;
      float builtRough;
      float builtMetal;`,
    )
    .replace(
      '#include <map_fragment>',
      `{
        int id = int(vMat + 0.5);
        vec4 mp = uMatP[id];
        vec3 n = normalize(vWN);
        builtN = n;
        builtRough = mp.z;
        builtMetal = mp.w;
        if (mp.x >= 0.0) {
          vec3 w = pow(abs(n), vec3(3.0));
          w /= w.x + w.y + w.z;
          vec3 p = vWP / mp.y;
          float lay = mp.x;
          vec3 cx = texture(uBuiltC, vec3(p.zy, lay)).rgb;
          vec3 cy = texture(uBuiltC, vec3(p.xz, lay)).rgb;
          vec3 cz = texture(uBuiltC, vec3(p.xy, lay)).rgb;
          vec3 tex = cx * w.x + cy * w.y + cz * w.z;
          vec3 mx = texture(uBuiltN, vec3(p.zy, lay)).rgb * 2.0 - 1.0;
          vec3 my = texture(uBuiltN, vec3(p.xz, lay)).rgb * 2.0 - 1.0;
          vec3 mz = texture(uBuiltN, vec3(p.xy, lay)).rgb * 2.0 - 1.0;
          builtN = normalize(n + (vec3(0.0, mx.y, mx.x) * sign(n.x) * w.x + vec3(my.x, 0.0, -my.y) * w.y + vec3(mz.x, mz.y, 0.0) * sign(n.z) * w.z) * 0.85);
          // Tinted by the vertex colour, kept about as bright as that colour asked for.
          float tl = dot(tex, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb *= tex / max(0.18, tl) * 0.62;
        }
      }`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `normal = normalize((viewMatrix * vec4(builtN, 0.0)).xyz);
      #ifdef DOUBLE_SIDED
        normal *= faceDirection;
      #endif`,
    )
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = builtRough;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = builtMetal;');
}

/** The realistic twin of MAT.scenery (one shared by all realistic pieces). */
export function makeSceneryMaterial(doubleSided = false): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  if (doubleSided) m.side = 2;
  m.onBeforeCompile = sceneryShader;
  m.customProgramCacheKey = () => `real-scenery-${doubleSided ? 2 : 1}`;
  return m;
}

export const REAL_MAT = {
  scenery: makeSceneryMaterial(),
};
