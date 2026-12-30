import { defineConfig, devices } from '@playwright/test';

/*
 * The preview next to the real game, as on GitHub Pages: `npm run build:site`
 * puts the game into site/ (served at /metro-trip/) and the preview into
 * site/preview/ (/metro-trip/preview/). e2e/preview.spec.ts checks that the
 * preview keeps its own saved progress, service worker and cache.
 */
const PORT = Number(process.env.E2E_PORT ?? 4174) + 1;

export default defineConfig({
  testDir: 'e2e',
  testMatch: 'preview.spec.ts',
  timeout: 150_000,
  retries: process.env.CI ? 1 : 0,
  // Same reason as in playwright.config.ts.
  workers: process.env.CI ? undefined : 2,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['iPad Pro 11 landscape'],
    browserName: 'webkit',
    baseURL: `http://localhost:${PORT}/metro-trip/`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npx vite preview --outDir site --base /metro-trip/ --port ${PORT} --strictPort --bypass-lock`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
