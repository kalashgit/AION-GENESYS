import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './radar/tests/browser',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:8788', viewport: { width: 1440, height: 1100 },
    launchOptions: { ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ['--no-sandbox'] } },
  webServer: { command: 'node scripts/browser-fixture.js', url: 'http://127.0.0.1:8788/api/radar', reuseExistingServer: false },
});
