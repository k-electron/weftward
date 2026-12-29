import { describe, expect, it } from 'vitest';
import { buildLandmarkIsle } from './landmarks.ts';

const LEVELS = Array.from({ length: 10 }, (_, i) => i + 1);

describe('isle landmarks', () => {
  it('builds all ten, far and near, tied and mended, with sound geometry', () => {
    for (const level of LEVELS) {
      for (const detail of ['far', 'main'] as const) {
        const [tied, mended] = [false, true].map((done) => {
          const isle = buildLandmarkIsle(level, detail, done);
          return [isle.solid.build().positions, isle.glow.build().positions];
        }) as [Float32Array[], Float32Array[]];
        expect(tied[0]?.length).toBeGreaterThan(0);
        for (const positions of [...tied, ...mended]) {
          expect(positions.every(Number.isFinite)).toBe(true);
        }
        // Mending has to be something you can see.
        expect(mended, `isle ${level} ${detail}`).not.toEqual(tied);
      }
    }
  });
});
