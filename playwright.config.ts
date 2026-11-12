import { defineConfig } from '@playwright/test';

// The end-to-end smoke test (host + 2 players) is added in milestone 7.
export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:5173' },
  webServer: { command: 'pnpm dev', url: 'http://localhost:5173', reuseExistingServer: true },
});
