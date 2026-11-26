import { defineConfig } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const work = process.env.GENESIS_BROWSER_DB || mkdtempSync(join(tmpdir(), 'genesis-browser-'));
if (!process.env.GENESIS_BROWSER_DB) {
  process.env.GENESIS_BROWSER_DB = work;
  process.once('exit', () => rmSync(work, { recursive: true, force: true }));
}
export default defineConfig({
  testDir: 'radar/tests/browser',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:8789',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: [{
    command: 'npm start', url: 'http://127.0.0.1:8789/api/health',
    env: { GENESIS_PORT: '8789', GENESIS_DB: join(work, 'fixture.sqlite') },
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  }, {
    // DEVELOPMENT mode: the deterministic synthetic market through the same engines (radar/tests/browser/development.spec.js).
    command: 'npm start', url: 'http://127.0.0.1:8792/api/health',
    env: { GENESIS_PORT: '8792', GENESIS_MODE: 'DEVELOPMENT', GENESIS_DB: join(work, 'development.sqlite') },
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  }],
});
