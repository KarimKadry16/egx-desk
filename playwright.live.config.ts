import { defineConfig } from '@playwright/test';

// Tests the public site (LIVE_URL), or without LIVE_URL the finished build in the same sub-folder
const local = 'http://localhost:4174/egx-desk/';
const url = process.env.LIVE_URL || local;

export default defineConfig({
  testDir: 'tests/live',
  outputDir: 'test-results-live',
  fullyParallel: true,
  workers: 2,
  // A short network problem must not take the site back to an older version
  retries: process.env.LIVE_URL ? 2 : 0,
  reporter: 'list',
  globalSetup: './tests/live/wait-for-version.ts',
  use: { baseURL: url, actionTimeout: 8000 },
  projects: [
    { name: 'phone', use: { viewport: { width: 360, height: 740 } } },
    { name: 'desktop', use: { viewport: { width: 1300, height: 900 } } },
  ],
  webServer: process.env.LIVE_URL
    ? undefined
    : {
        command: 'node tests/live/serve.mjs 4174',
        url: local,
        reuseExistingServer: false,
      },
});
