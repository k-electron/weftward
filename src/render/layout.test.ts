import { describe, expect, it } from 'vitest';
import { fellLine, frameFor, mothSpot, pullShape, TEXT_LINE } from './layout.ts';

const SCREENS = [frameFor(1440, 900), frameFor(1024, 640), frameFor(2560, 1080)];

describe('layout keeps the typing line clear', () => {
  it('never lets a moth reach the words, however near it gets', () => {
    for (const f of SCREENS) {
      for (const x of [-1, 0, 1]) {
        for (const y of [0, 0.5, 1]) {
          for (const z of [0, 0.5, 1]) {
            const spot = mothSpot(x, y, z, f, { x: 0, y: 0, size: 0, depth: 0 });
            expect(spot.y + spot.size / 2).toBeLessThan(f.h * (TEXT_LINE - 0.08));
            expect(spot.x).toBeGreaterThan(0);
            expect(spot.x).toBeLessThan(f.w);
          }
        }
      }
    }
  });

  it('keeps the rising cloth under the words during a crossing', () => {
    for (const f of SCREENS) expect(fellLine(1, f)).toBeGreaterThan(f.h * (TEXT_LINE + 0.08));
  });

  it('gives a heavier weave a bigger pull', () => {
    const [small, middle, big] = [pullShape(10), pullShape(60), pullShape(200)];
    expect(middle.rows).toBeGreaterThan(small.rows);
    expect(big.rows).toBeGreaterThan(middle.rows);
    expect(big.gain).toBeGreaterThan(small.gain);
  });
});
