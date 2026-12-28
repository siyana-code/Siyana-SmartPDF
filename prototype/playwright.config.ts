import { defineConfig, devices } from '@playwright/test';

const edge = { channel: 'msedge' };
export default defineConfig({
  testDir: 'tests',
  globalSetup: './tests/make-samples.ts',
  fullyParallel: true,
  workers: 4,
  timeout: 60_000,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173' },
  webServer: { command: 'node scripts/serve.mjs', url: 'http://localhost:4173', reuseExistingServer: false },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Edge'], ...edge } },
    { name: 'android-size', testMatch: 'workspace.spec.ts', use: { ...devices['Pixel 7'], ...edge } },
    { name: 'webkit-iphone-size', testMatch: 'workspace.spec.ts', use: devices['iPhone 14'] },
  ],
});
