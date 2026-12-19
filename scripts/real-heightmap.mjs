#!/usr/bin/env node
/*
 * The relief of the realistic landscape preview (docs/ukazka-krajina.md): one tile of
 * eroded mountains that repeats seamlessly, 512 x 512 samples, 4 m apart (2048 m across).
 * The game reads it as the shape of the free land far from the line (render/real/field.ts);
 * near the line its own rules cut the ledge, the cuttings and the valleys into it.
 *
 * How it is made (all our own, no outside data): periodic gradient noise in octaves
 * (fractal Brownian motion, sharpened into ridges), then hydraulic erosion: 700 000 rain
 * drops run downhill one after another, pick up soil where they speed up and drop it where
 * they slow down, which carves the branching gullies and the scree fans of real mountains.
 * Everything wraps round the edges, so the tile repeats without a seam.
 *
 * Output: src/render/real/data/relief.r16 — 16-bit unsigned little-endian, row by row
 * (x fastest), 0 = lowest, 65535 = highest; the same raw format Unity's terrain imports
 * (Terrain > Import Raw, 513 is not needed: Unity resamples). Deterministic: run it again,
 * get the same file.
 */
import { writeFileSync } from 'node:fs';

const N = 512;
const OUT = new URL('../src/render/real/data/relief.r16', import.meta.url).pathname;

// ---- periodic gradient noise ----
let seed = 1234567;
const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
const GRAD = Array.from({ length: 4096 }, () => {
  const a = rnd() * Math.PI * 2;
  return [Math.cos(a), Math.sin(a)];
});
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function grad(ix, iy, period, salt) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(salt, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return GRAD[(h >>> 0) % 4096];
}
function noise(x, y, period, salt) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const dot = (gx, gy, dx, dy) => {
    const g = grad(gx, gy, period, salt);
    return g[0] * dx + g[1] * dy;
  };
  const u = fade(fx);
  const v = fade(fy);
  const a = dot(ix, iy, fx, fy);
  const b = dot(ix + 1, iy, fx - 1, fy);
  const c = dot(ix, iy + 1, fx, fy - 1);
  const d = dot(ix + 1, iy + 1, fx - 1, fy - 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// ---- fbm with ridges ----
const h = new Float64Array(N * N);
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    let amp = 1;
    let sum = 0;
    let norm = 0;
    let freq = 3; // lattice cells across the tile at the first octave
    // Domain warp: bends the ridges so they do not run straight.
    const wx = noise((x / N) * 2, (y / N) * 2, 2, 91) * 0.35;
    const wy = noise((x / N) * 2 + 5.2, (y / N) * 2 + 1.3, 2, 92) * 0.35;
    // Fractal noise, its biggest octaves folded into ridges (sharp crests, broad valleys).
    for (let o = 0; o < 8; o++) {
      const n = noise((x / N + wx) * freq, (y / N + wy) * freq, freq, o + 1);
      const r = o < 3 ? 0.55 - Math.abs(n) : n * 0.5;
      sum += amp * r;
      norm += amp;
      amp *= 0.52;
      freq *= 2;
    }
    const swell = noise((x / N) * 2 + 0.7, (y / N) * 2 + 3.1, 2, 77) * 0.5 + 0.5;
    h[y * N + x] = sum / norm + swell * 0.25;
  }
// Normalise to 0..1, then lift the crests (mountains have broad valleys and narrow tops).
let lo = Infinity;
let hi = -Infinity;
for (const v of h) {
  lo = Math.min(lo, v);
  hi = Math.max(hi, v);
}
for (let i = 0; i < h.length; i++) h[i] = Math.pow((h[i] - lo) / (hi - lo), 1.6);

// ---- hydraulic erosion (droplets) ----
const idx = (x, y) => (((y % N) + N) % N) * N + (((x % N) + N) % N);
function heightGrad(px, py) {
  const x = Math.floor(px);
  const y = Math.floor(py);
  const u = px - x;
  const v = py - y;
  const a = h[idx(x, y)];
  const b = h[idx(x + 1, y)];
  const c = h[idx(x, y + 1)];
  const d = h[idx(x + 1, y + 1)];
  return {
    h: a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v,
    gx: (b - a) * (1 - v) + (d - c) * v,
    gy: (c - a) * (1 - u) + (d - b) * u,
  };
}
const RADIUS = 3;
const brush = [];
let wsum = 0;
for (let dy = -RADIUS; dy <= RADIUS; dy++)
  for (let dx = -RADIUS; dx <= RADIUS; dx++) {
    const d = Math.hypot(dx, dy);
    if (d <= RADIUS) {
      brush.push([dx, dy, 1 - d / RADIUS]);
      wsum += 1 - d / RADIUS;
    }
  }
for (const b of brush) b[2] /= wsum;

const DROPS = 700000;
const inertia = 0.1;
const capacityK = 5;
const minCap = 0.008;
const erodeK = 0.5;
const depositK = 0.08;
const evaporate = 0.02;
const gravity = 4;
for (let n = 0; n < DROPS; n++) {
  let px = rnd() * N;
  let py = rnd() * N;
  let dx = 0;
  let dy = 0;
  let speed = 1;
  let water = 1;
  let sediment = 0;
  for (let life = 0; life < 48; life++) {
    const x = Math.floor(px);
    const y = Math.floor(py);
    const u = px - x;
    const v = py - y;
    const g = heightGrad(px, py);
    dx = dx * inertia - g.gx * (1 - inertia);
    dy = dy * inertia - g.gy * (1 - inertia);
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) break;
    dx /= len;
    dy /= len;
    px += dx;
    py += dy;
    const hNew = heightGrad(px, py).h;
    const dh = hNew - g.h;
    const cap = Math.max(-dh * speed * water * capacityK, minCap * 0.01);
    if (sediment > cap || dh > 0) {
      // Drop soil into the four cells round the old position.
      const amt = dh > 0 ? Math.min(dh, sediment) : (sediment - cap) * depositK;
      sediment -= amt;
      h[idx(x, y)] += amt * (1 - u) * (1 - v);
      h[idx(x + 1, y)] += amt * u * (1 - v);
      h[idx(x, y + 1)] += amt * (1 - u) * v;
      h[idx(x + 1, y + 1)] += amt * u * v;
    } else {
      const amt = Math.min((cap - sediment) * erodeK, -dh);
      for (const [bx, by, w] of brush) {
        const i = idx(x + bx, y + by);
        const take = Math.min(h[i], amt * w);
        h[i] -= take;
        sediment += take;
      }
    }
    speed = Math.sqrt(Math.max(0, speed * speed + dh * gravity * 100));
    water *= 1 - evaporate;
  }
}

// One soft pass so single-sample pits do not shimmer.
const out = new Float64Array(N * N);
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    let s = 0;
    for (const [ox, oy, w] of [
      [0, 0, 4],
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
    ])
      s += h[idx(x + ox, y + oy)] * w;
    out[y * N + x] = s / 8;
  }
lo = Infinity;
hi = -Infinity;
for (const v of out) {
  lo = Math.min(lo, v);
  hi = Math.max(hi, v);
}
const buf = Buffer.alloc(N * N * 2);
for (let i = 0; i < N * N; i++) buf.writeUInt16LE(Math.round(((out[i] - lo) / (hi - lo)) * 65535), i * 2);
writeFileSync(OUT, buf);
// A shaded picture of it for a quick look (not in the repo).
if (process.argv[2]) {
  const img = Buffer.alloc(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const s = 2048 / N; // metres per sample
      const k = 260 / (hi - lo); // ~260 m from lowest to highest
      const gx = ((out[idx(x + 1, y)] - out[idx(x - 1, y)]) * k) / (2 * s);
      const gy = ((out[idx(x, y + 1)] - out[idx(x, y - 1)]) * k) / (2 * s);
      const l = (-gx * 0.6 - gy * 0.45 + 0.66) / Math.hypot(gx, gy, 1);
      img[y * N + x] = Math.max(0, Math.min(255, Math.round(l * 255)));
    }
  writeFileSync(process.argv[2], Buffer.concat([Buffer.from(`P5 ${N} ${N} 255\n`), img]));
}
console.log(`relief ${N}x${N} written to ${OUT}`);
