import { defineConfig } from '@playwright/test';

const size = (width: number, height: number, browserName: 'chromium' | 'webkit' = 'chromium') => ({
  name: `${browserName}-${width}`,
  use: { browserName, viewport: { width, height } },
});

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: process.env.CI ? 2 : 4,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  projects: [size(360, 740), size(768, 1024), size(1300, 900), size(390, 844, 'webkit')],
  // Tests the finished build, not the development version
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: false },
});
