import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

// The rule that keeps the economy from ever making typing easier.
it('keeps the teaching core from reading anything in the game', () => {
  const core = resolve(import.meta.dirname, '../core');
  const offenders = readdirSync(core, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file))
    .filter((file) =>
      /(from|import\()\s*['"][^'"]*\/game\//.test(readFileSync(join(core, file), 'utf8')),
    );
  expect(offenders).toEqual([]);
});
