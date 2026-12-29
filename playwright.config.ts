import { defineConfig } from '@playwright/test';

// Local only. GitHub runs lint, types, unit tests and the build.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  workers: 2,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4317', viewport: { width: 1280, height: 720 } },
  webServer: {
    command: 'pnpm build && pnpm preview --port 4317 --strictPort',
    url: 'http://127.0.0.1:4317',
    reuseExistingServer: true,
  },
});
