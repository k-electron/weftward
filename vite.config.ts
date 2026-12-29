import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { parse } from 'yaml';

/** The level file is turned into JSON while building, so no YAML reader is downloaded. */
function levelsAsJson(): Plugin {
  const READER = '\0yaml-as-json';
  return {
    name: 'levels-as-json',
    apply: 'build',
    enforce: 'pre',
    resolveId: (id) => (id === 'yaml' ? READER : undefined),
    load(id) {
      if (id === READER) return 'export const parse = JSON.parse;';
      if (!id.endsWith('.yaml?raw')) return;
      const data: unknown = parse(readFileSync(id.slice(0, -'?raw'.length), 'utf8'));
      const json = JSON.stringify(data);
      if (!isDeepStrictEqual(JSON.parse(json), data)) this.error(`${id} does not survive as JSON`);
      return `export default ${JSON.stringify(json)};`;
    },
  };
}

/**
 * `@pixi/3d` registers model loaders and 3D pointer picking as it is imported, which keeps both in
 * the download. No model is loaded and the canvas takes no pointer, so they are left out.
 */
function unused3d(): Plugin {
  const UNUSED = ['import "./assets/init.mjs";', 'import "./events/init.mjs";'];
  return {
    name: 'unused-3d',
    apply: 'build',
    transform(code, id) {
      if (!id.endsWith('/@pixi/3d/dist/init.mjs')) return;
      return UNUSED.reduce((out, line) => {
        if (!out.includes(line)) this.error(`@pixi/3d changed: ${line} is gone from init.mjs`);
        return out.replace(line, '');
      }, code);
    },
  };
}

/** Asks for the title screen's fonts along with the script, not after the first layout. */
function preloadFonts(): Plugin {
  const TITLE_FONTS =
    /(grenze-gotisch-latin-600|atkinson-hyperlegible-next-latin-(400|600|700)|atkinson-hyperlegible-mono-latin-700)-normal.*\.woff2$/;
  return {
    name: 'preload-fonts',
    transformIndexHtml: {
      order: 'post',
      handler: (_html, { bundle }) =>
        Object.keys(bundle ?? {})
          .filter((file) => TITLE_FONTS.test(file))
          .map((file) => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              as: 'font',
              type: 'font/woff2',
              href: `/${file}`,
              crossorigin: true,
            },
            injectTo: 'head',
          })),
    },
  };
}

export default defineConfig({
  plugins: [levelsAsJson(), unused3d(), preloadFonts()],
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: { target: 'es2023', chunkSizeWarningLimit: 800 },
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
