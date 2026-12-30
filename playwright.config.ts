import { defineConfig, devices } from '@playwright/test';

// Another checkout may already serve its own build on the default port: E2E_PORT picks another one.
const PORT = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  timeout: 150_000,
  retries: process.env.CI ? 1 : 0,
  // On macOS every WebKit page with tracing leaves graphics surfaces (IOSurface) behind in WindowServer. A long
  // local run can use up the system limit and take the whole desktop down, so: few pages at once, trace only on a retry.
  workers: process.env.CI ? undefined : 2,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'ipad-webkit',
      testMatch: [
        'smoke.spec.ts',
        'speech.spec.ts',
        'station.spec.ts',
        'transition.spec.ts',
        'oncoming.spec.ts',
        'crossing.spec.ts',
        'rewards.spec.ts',
        'gamepad.spec.ts',
        'driver.spec.ts',
        'seek.spec.ts',
        'workshop.spec.ts',
        'lure.spec.ts',
        'hints.spec.ts',
        'christmas.spec.ts',
        'scenic.spec.ts',
      ],
      use: { ...devices['iPad Pro 11 landscape'], browserName: 'webkit' },
    },
    {
      name: 'iphone-portrait',
      testMatch: [
        'iphone.spec.ts',
        'speech.spec.ts',
        'station.spec.ts',
        'transition.spec.ts',
        'oncoming.spec.ts',
        'crossing.spec.ts',
        'rewards.spec.ts',
        'driver.spec.ts',
        'seek.spec.ts',
        'workshop.spec.ts',
        'lure.spec.ts',
        'hints.spec.ts',
        'christmas.spec.ts',
        'scenic.spec.ts',
      ],
      use: { ...devices['iPhone 15'], browserName: 'webkit' },
    },
    {
      name: 'iphone-landscape',
      testMatch: ['iphone.spec.ts', 'station.spec.ts', 'gamepad.spec.ts', 'hints.spec.ts'],
      use: { ...devices['iPhone 15 landscape'], browserName: 'webkit' },
    },
  ],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort --bypass-lock`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
