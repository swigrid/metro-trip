/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

// BASE_PATH lets the same build run from a domain root ("/") or a sub-directory
// such as GitHub Pages ("/metro-trip/"). The default "./" works for both.
const base = process.env.BASE_PATH ?? './';

// PREVIEW=1 builds the preview (see the README): the same game under its own name, with its own
// saved progress, recordings, service worker and cache, so it never touches the real game's.
const preview = process.env.PREVIEW === '1';
// REAL=1 builds the landscape preview (ukážka krajiny, docs/ukazka-krajina.md): realistic mountains
// and desert, with its own name, storage, service worker and cache like the preview.
const real = process.env.REAL === '1';
const title = real ? 'Metro – ukážka krajiny' : preview ? 'Metro na výlete – náhľad' : 'Metro na výlete';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __PREVIEW__: JSON.stringify(preview),
    __REAL__: JSON.stringify(real),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    // The English word clips stay separate files (loaded when needed, precached).
    assetsInlineLimit: (file) => (file.endsWith('.mp3') ? false : undefined),
  },
  server: { host: true },
  preview: { host: true, allowedHosts: true },
  plugins: [
    {
      name: 'preview-title',
      transformIndexHtml: (html) =>
        preview || real
          ? html
              .replace('<title>Metro na výlete</title>', `<title>${title}</title>`)
              .replace('content="Metro" />', `content="${real ? 'Metro krajina' : 'Metro náhľad'}" />`)
          : html,
    },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        id: real ? 'metro-na-vylete-krajina' : preview ? 'metro-na-vylete-preview' : 'metro-na-vylete',
        name: title,
        short_name: real ? 'Metro krajina' : preview ? 'Metro náhľad' : 'Metro',
        description: 'Metro jazdí samo cez svety, výhybky a trolejové vedenie.',
        lang: 'sk',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        background_color: '#0f1834',
        theme_color: '#0f1834',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The landscape preview also keeps its textures and models offline.
        globPatterns: [`**/*.{js,css,html,svg,png,webmanifest,ico,mp3${real ? ',jpg,glb,r16' : ''}}`],
        ...(real ? { maximumFileSizeToCacheInBytes: 6 * 1024 * 1024 } : {}),
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: 'index.html',
        // The real game's service worker covers the whole folder, the previews' folders too:
        // it leaves their pages alone (they come from the network and their own worker).
        ...(real
          ? { cacheId: 'metro-na-vylete-krajina' }
          : preview
            ? { cacheId: 'metro-na-vylete-preview' }
            : { navigateFallbackDenylist: [/\/preview\//, /\/ukazka-krajina\//] }),
      },
      devOptions: { enabled: false },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
