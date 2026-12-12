// Renders scripts/icon.svg into the PNG icons used by the web app manifest.
// Run with: npm run icons  (needs Playwright's Chromium: npx playwright install chromium)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const svg = readFileSync(new URL('./icon.svg', import.meta.url), 'utf8');
const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });

const targets = [
  { name: 'icon-192.png', size: 192, pad: 0 },
  { name: 'icon-512.png', size: 512, pad: 0 },
  { name: 'apple-touch-icon.png', size: 180, pad: 0 },
  // Maskable icons need their content inside the central 80 % safe zone.
  { name: 'icon-maskable-512.png', size: 512, pad: 0.12 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  const inner = Math.round(t.size * (1 - 2 * t.pad));
  await page.setContent(
    `<body style="margin:0;background:#3d8fe0;display:grid;place-items:center;width:${t.size}px;height:${t.size}px">` +
      `<div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body>`,
  );
  writeFileSync(new URL(t.name, out), await page.screenshot({ omitBackground: false }));
}
writeFileSync(new URL('icon.svg', out), svg);

// The App Store edition (ios/): the app icon must be 1024 px and opaque (no alpha channel at all),
// so it is shot as a JPEG and turned into a PNG by macOS's sips. The launch screen shows the icon,
// rounded, in the middle of the game's dark blue.
const ios = new URL('../ios/App/App/Assets.xcassets/', import.meta.url);
if (existsSync(ios)) {
  const jpg = new URL('AppIcon.appiconset/AppIcon.jpg', ios);
  await page.setViewportSize({ width: 1024, height: 1024 });
  await page.setContent(
    `<body style="margin:0;width:1024px;height:1024px">${svg.replace('<svg ', '<svg width="1024" height="1024" ')}</body>`,
  );
  writeFileSync(jpg, await page.screenshot({ type: 'jpeg', quality: 100 }));
  execFileSync('sips', [
    '-s',
    'format',
    'png',
    fileURLToPath(jpg),
    '--out',
    fileURLToPath(new URL('AppIcon.appiconset/AppIcon-1024.png', ios)),
  ]);
  rmSync(jpg);
  await page.setViewportSize({ width: 600, height: 600 });
  await page.setContent(
    `<body style="margin:0;background:transparent;width:600px;height:600px;display:grid;place-items:center">` +
      `<div style="width:600px;height:600px;border-radius:132px;overflow:hidden">${svg.replace('<svg ', '<svg width="600" height="600" ')}</div></body>`,
  );
  writeFileSync(
    new URL('LaunchIcon.imageset/LaunchIcon.png', ios),
    await page.screenshot({ omitBackground: true }),
  );
  console.warn('icons written to ios/App/App/Assets.xcassets');
}
await browser.close();
console.warn('icons written to public/icons');
