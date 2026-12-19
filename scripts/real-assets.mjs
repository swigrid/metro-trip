#!/usr/bin/env node
/*
 * Textures of the realistic landscape preview (ukážka krajiny, see docs/ukazka-krajina.md).
 *
 * Every texture is a CC0 scan from Poly Haven (https://polyhaven.com, licence:
 * https://polyhaven.com/license, free for any use, commercial too, no attribution needed;
 * we credit them anyway in CREDITS.md). This script downloads the 1K JPG maps (colour and
 * the OpenGL normal map), checks them against Poly Haven's md5, scales them to the size the
 * game uses and writes them to src/render/real/tex/ with SOURCES.json (who made what, where
 * from). Run it again to get the same files: `node scripts/real-assets.mjs`.
 *
 * Needs ImageMagick (`magick`) for the scaling. The raw downloads are kept in
 * $METRO_ASSET_CACHE (default ~/Downloads/metro-na-vylete/real-assets) and are not in the repo.
 * The same files work in Unity (plain JPG, OpenGL normal maps: Unity uses OpenGL convention).
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const OUT = new URL('../src/render/real/tex/', import.meta.url).pathname;
const CACHE = process.env.METRO_ASSET_CACHE ?? join(homedir(), 'Downloads/metro-na-vylete/real-assets');

/** name in the game, Poly Haven id, size of the colour map and of the normal map (pixels). */
export const TEXTURES = [
  // The land (terrain.ts): one layer each in the terrain's texture arrays.
  ['rock', 'rock_face', 1024, 512],
  ['canyon', 'cliff_side', 1024, 512],
  ['meadow', 'aerial_grass_rock', 1024, 512],
  ['forest', 'forest_ground_04', 1024, 512],
  ['snow', 'snow_02', 1024, 512],
  ['sand', 'sand_01', 1024, 512],
  ['redsoil', 'red_laterite_soil_stones', 1024, 512],
  // Built things (scenery.ts): one layer each in the scenery's texture arrays.
  ['ballast', 'gray_rocks', 512, 512],
  ['masonry', 'castle_wall_slates', 512, 512],
  ['concrete', 'concrete_wall_008', 512, 512],
  ['planks', 'weathered_planks', 512, 512],
  ['slates', 'roof_slates_02', 512, 512],
  ['plaster', 'white_plaster_rough_01', 512, 512],
  ['adobe', 'clay_plaster', 512, 512],
  ['stone', 'rock_boulder_dry', 512, 512],
];

const md5 = (buf) => createHash('md5').update(buf).digest('hex');

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

async function download(file, dest) {
  if (existsSync(dest) && md5(readFileSync(dest)) === file.md5) return;
  const r = await fetch(file.url);
  if (!r.ok) throw new Error(`${file.url}: ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (md5(buf) !== file.md5) throw new Error(`${file.url}: md5 mismatch`);
  writeFileSync(dest, buf);
}

mkdirSync(CACHE, { recursive: true });
mkdirSync(OUT, { recursive: true });
const sources = [];
for (const [name, id, colourSize, normalSize] of TEXTURES) {
  const files = await getJson(`https://api.polyhaven.com/files/${id}`);
  const info = await getJson(`https://api.polyhaven.com/info/${id}`);
  const maps = { c: files.Diffuse['1k'].jpg, n: files.nor_gl['1k'].jpg };
  for (const [k, file] of Object.entries(maps)) {
    const raw = join(CACHE, `${id}_${k}_1k.jpg`);
    await download(file, raw);
    const size = k === 'c' ? colourSize : normalSize;
    const out = join(OUT, `${name}_${k}.jpg`);
    execFileSync('magick', [
      raw,
      '-resize',
      `${size}x${size}!`,
      '-strip',
      '-quality',
      k === 'c' ? '84' : '90',
      out,
    ]);
  }
  sources.push({
    name,
    polyhaven: id,
    title: info.name,
    authors: Object.keys(info.authors ?? {}),
    licence: 'CC0 1.0 (https://polyhaven.com/license)',
    page: `https://polyhaven.com/a/${id}`,
    // Real-world size of the scan (metres): sets how often it repeats.
    metres: info.dimensions ? +(info.dimensions[0] / 1000).toFixed(2) : null,
    files: Object.values(maps).map((f) => ({ url: f.url, md5: f.md5 })),
    sizes: { colour: colourSize, normal: normalSize },
  });
  console.warn(`${name.padEnd(9)} ${id}`);
}
writeFileSync(join(OUT, 'SOURCES.json'), JSON.stringify(sources, null, 2) + '\n');
