// Tests the finished copy for another person, as it is in the ZIP, with invented companies.
// EGX_PACKAGE: the unpacked folder "EGX Desk". Without it the folder is made here, without Node.js.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/windows',
  outputDir: 'test-results-windows',
  forbidOnly: !!process.env.CI,
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
});
