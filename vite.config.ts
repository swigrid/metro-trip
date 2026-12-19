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
// STORE=1 builds the App Store edition (see ios/ and capacitor.config.ts): the same game, bundled
// whole into the app, without the service worker or any update from the web.
const store = process.env.STORE === '1';
const title = preview ? 'Metro na výlete – náhľad' : 'Metro na výlete';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __PREVIEW__: JSON.stringify(preview),
    __STORE__: JSON.stringify(store),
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
        preview
          ? html
              .replace('<title>Metro na výlete</title>', `<title>${title}</title>`)
              .replace('content="Metro" />', 'content="Metro náhľad" />')
          : html,
    },
    VitePWA({
      // The app has everything inside and updates through the App Store.
      disable: store,
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        id: preview ? 'metro-na-vylete-preview' : 'metro-na-vylete',
        name: title,
        short_name: preview ? 'Metro náhľad' : 'Metro',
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
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,ico,mp3}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: 'index.html',
        // The real game's service worker covers the whole folder, the previews' folders too:
        // it leaves their pages alone (they come from the network and their own worker).
        ...(preview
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
