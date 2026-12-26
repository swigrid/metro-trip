/*
 * The design preview of the new metro, built (not the dev server): the game and
 * ukazka-vlak.html in a few files, so it loads well through a tunnel on an iPad.
 * npx vite build -c vite.ukazka.config.ts && npx vite preview -c vite.ukazka.config.ts
 */
import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';

export default mergeConfig(
  base,
  defineConfig({
    // The preview's switch and set picker are in this build only (see src/main.ts).
    define: { __UKAZKA__: 'true' },
    build: {
      outDir: 'dist/ukazka-vlak',
      emptyOutDir: true,
      rollupOptions: { input: { main: 'index.html', ukazka: 'ukazka-vlak.html' } },
    },
  }),
);
