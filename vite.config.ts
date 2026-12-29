import { defineConfig } from 'vitest/config';

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: { target: 'es2023', chunkSizeWarningLimit: 1200 },
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  test: {
    include: ['src/**/*.test.ts'],
    // Whole-phase simulations (`*.slow.test.ts`) run locally, not on GitHub.
    exclude: process.env.CI ? ['**/*.slow.test.ts', '**/node_modules/**'] : ['**/node_modules/**'],
    environment: 'node',
    testTimeout: 30_000,
  },
});
