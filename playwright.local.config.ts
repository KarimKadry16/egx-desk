// Tests local mode ("npm start") with invented companies and without any real request
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/local',
  outputDir: 'test-results-local',
  forbidOnly: !!process.env.CI,
  timeout: 90_000,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4190' },
  webServer: [
    { command: 'node tests/local/serve.ts 4190', url: 'http://localhost:4190', reuseExistingServer: false },
    { command: 'node tests/local/serve-figures.ts 4191', url: 'http://localhost:4191', reuseExistingServer: false },
    { command: 'node tests/local/serve-iphone.ts 4192', url: 'http://localhost:4192', reuseExistingServer: false },
    { command: 'node tests/local/serve-figures.ts 4199', url: 'http://localhost:4199', reuseExistingServer: false },
    { command: 'node tests/local/serve-markets.ts 4200', url: 'http://localhost:4200', reuseExistingServer: false },
    { command: 'node tests/local/serve-metals.ts 4201', url: 'http://localhost:4201', reuseExistingServer: false },
    {
      command: 'node tests/local/serve-backup.ts 4202 filled',
      url: 'http://localhost:4202',
      reuseExistingServer: false,
    },
    {
      command: 'node tests/local/serve-backup.ts 4203 empty',
      url: 'http://localhost:4203',
      reuseExistingServer: false,
    },
    { command: 'node tests/local/serve-cycle.ts 4207', url: 'http://localhost:4207', reuseExistingServer: false },
    { command: 'node tests/local/serve-what-if.ts 4208', url: 'http://localhost:4208', reuseExistingServer: false },
    { command: 'node tests/local/serve-signals.ts 4209', url: 'http://localhost:4209', reuseExistingServer: false },
    { command: 'node tests/local/serve-gems.ts 4196', url: 'http://localhost:4196', reuseExistingServer: false },
  ],
});
