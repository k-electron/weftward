import { defineConfig } from '@playwright/test';

// Local only. GitHub runs lint, types, unit tests and the build.
// Runs side by side need their own port: `E2E_PORT=4400 pnpm e2e`.
const port = process.env.E2E_PORT ?? '4317';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, viewport: { width: 1280, height: 720 } },
  webServer: {
    // The same headers as the live site, so every test runs under its security policy.
    command: `pnpm build && node tests/e2e/serve-dist.ts ${port}`,
    url: `http://127.0.0.1:${port}`,
    // Never someone else's server: it may hold another build, or stop halfway.
    reuseExistingServer: false,
  },
});
