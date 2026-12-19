/*
 * The photo textures of the realistic look (CC0 scans from Poly Haven, see
 * tex/SOURCES.json and scripts/real-assets.mjs), loaded into texture arrays:
 * one layer per material, so a shader picks a material by its number.
 */
import {
  DataArrayTexture,
  DataTexture,
  FloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import { RELIEF_N } from './field';

const FILES = import.meta.glob('./tex/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>;
const RELIEF_URL = (
  import.meta.glob('./data/relief.r16', { eager: true, query: '?url', import: 'default' }) as Record<
    string,
    string
  >
)['./data/relief.r16']!;

/** The land's layers, in the order of the terrain's texture arrays. */
export const LAND_LAYERS = ['rock', 'canyon', 'meadow', 'forest', 'snow', 'sand', 'redsoil'] as const;
/** The built things' layers, in the order of the scenery's texture arrays (see scenery.ts). */
export const BUILT_LAYERS = [
  'ballast',
  'masonry',
  'concrete',
  'planks',
  'slates',
  'plaster',
  'adobe',
  'stone',
] as const;

export const layer = (list: readonly string[], name: string): number => list.indexOf(name);

async function pixels(url: string, size: number): Promise<Uint8ClampedArray> {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, size, size);
  return g.getImageData(0, 0, size, size).data;
}

/** One texture array from `tex/<name>_<suffix>.jpg` of every name, `size` pixels square. */
export async function loadArray(
  names: readonly string[],
  suffix: 'c' | 'n',
  size: number,
): Promise<DataArrayTexture> {
  const data = new Uint8Array(size * size * 4 * names.length);
  const layers = await Promise.all(
    names.map((n) => {
      const url = FILES[`./tex/${n}_${suffix}.jpg`];
      if (!url) throw new Error(`no texture ${n}_${suffix}`);
      return pixels(url, size);
    }),
  );
  layers.forEach((px, i) => data.set(px, i * size * size * 4));
  const tex = new DataArrayTexture(data, size, size, names.length);
  tex.format = RGBAFormat;
  tex.type = UnsignedByteType;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  if (suffix === 'c') tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** The relief tile (data/relief.r16): heights 0..1 for the CPU and a float texture for the GPU. */
export async function loadRelief(): Promise<{ data: Float32Array; tex: DataTexture }> {
  const buf = await (await fetch(RELIEF_URL)).arrayBuffer();
  const raw = new Uint16Array(buf);
  const data = new Float32Array(RELIEF_N * RELIEF_N);
  for (let i = 0; i < data.length; i++) data[i] = raw[i]! / 65535;
  const tex = new DataTexture(data, RELIEF_N, RELIEF_N, RedFormat, FloatType);
  tex.minFilter = tex.magFilter = NearestFilter;
  tex.needsUpdate = true;
  return { data, tex };
}
