import { defineConfig, devices } from '@playwright/test';

/*
 * The App Store edition (npm run build:store) in WebKit: what can be checked
 * without the app around it. The native parts (sound without a tap, the
 * progress in UserDefaults and iCloud) need the iOS simulator or a device.
 */
const PORT = Number(process.env.E2E_PORT ?? 4174);

export default defineConfig({
  testDir: 'e2e',
  timeout: 150_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'store-ipad',
      testMatch: ['store.spec.ts', 'parent.spec.ts'],
      use: { ...devices['iPad Pro 11 landscape'], browserName: 'webkit' },
    },
    {
      name: 'store-iphone',
      testMatch: ['store.spec.ts'],
      use: { ...devices['iPhone 15 landscape'], browserName: 'webkit' },
    },
  ],
  webServer: {
    command: `npx vite preview --outDir dist-store --port ${PORT} --strictPort --bypass-lock`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
