import { defineConfig } from '@playwright/test';

// Local only. GitHub runs lint, types, unit tests and the build.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  workers: 2,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4317', viewport: { width: 1280, height: 720 } },
  webServer: {
    // The same headers as the live site, so every test runs under its security policy.
    command: 'pnpm build && node tests/e2e/serve-dist.ts 4317',
    url: 'http://127.0.0.1:4317',
    reuseExistingServer: true,
  },
});
