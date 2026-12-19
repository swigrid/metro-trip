#!/usr/bin/env node
/*
 * Writes the realistic look's own 3D models as GLB files (for the Unity version, see
 * docs/ukazka-krajina.md) to docs/ukazka-krajina/modely/. They are built by the game's own
 * code (src/render/real/export.ts) in a browser, through the dev server started with REAL=1:
 *   REAL=1 npx vite --port 4311 &  then  node scripts/real-export.mjs http://127.0.0.1:4311/
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://127.0.0.1:4311/';
const out = new URL('../docs/ukazka-krajina/modely/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(`${base}?nosw&world=mountains&mode=trip`);
const files = await p.evaluate(async () => {
  const m = await import('/src/render/real/export.ts');
  const res = await m.exportModels();
  return Object.fromEntries(Object.entries(res).map(([k, v]) => [k, Array.from(new Uint8Array(v))]));
});
for (const [name, bytes] of Object.entries(files)) {
  writeFileSync(`${out}${name}.glb`, Buffer.from(bytes));
  console.warn(`${name}.glb ${bytes.length} B`);
}
await b.close();
