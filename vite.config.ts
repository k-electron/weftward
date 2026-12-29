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
 * `@pixi/3d` registers its model loaders as it is imported, which keeps them in the download. No
 * model is loaded, so they are left out. (Its 3D pointer registration has to stay: views call it.)
 */
function noModelLoaders(): Plugin {
  const LOADERS = 'import "./assets/init.mjs";';
  return {
    name: 'no-model-loaders',
    apply: 'build',
    transform(code, id) {
      if (!id.endsWith('/@pixi/3d/dist/init.mjs')) return;
      if (!code.includes(LOADERS))
        this.error(`@pixi/3d changed: init.mjs no longer has ${LOADERS}`);
      return code.replace(LOADERS, '');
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

/** Puts the stylesheet after the loading screen, which then shows without waiting for it. */
function stylesAfterLoading(): Plugin {
  return {
    name: 'styles-after-loading',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const links = html.match(/ *<link rel="stylesheet"[^>]*>\n/g) ?? [];
        return links.reduce(
          (out, link) => out.replace(link, '').replace('</body>', `${link}  </body>`),
          html,
        );
      },
    },
  };
}

export default defineConfig({
  plugins: [levelsAsJson(), noModelLoaders(), preloadFonts(), stylesAfterLoading()],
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
