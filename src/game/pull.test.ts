import { describe, expect, it } from 'vitest';
import { barFor, filledBy, pullSize } from './pull.ts';

describe('the size of a pull', () => {
  it('goes by the best line made with as many charms, and keeps new best for the record', () => {
    const sizes = [10, 60, 99, 101].map((weave) => pullSize(weave, 400, 100));
    expect(sizes).toEqual(['small', 'good', 'near', 'near']);
    expect(pullSize(401, 400, 100)).toBe('best');
    // Nothing to go by yet.
    expect(pullSize(40, 0, 0)).toBe('good');
  });

  it('falls back to fewer charms, then to an earlier isle', () => {
    const lines = { 3: { 2: 50 }, 4: { 0: 20, 1: 30 } };
    expect([0, 1, 3].map((held) => barFor(lines, 4, held))).toEqual([20, 30, 30]);
    expect([barFor(lines, 5, 2), barFor(lines, 3, 1), barFor({}, 4, 1)]).toEqual([30, 0, 0]);
  });

  it('counts only the best lines, so a longer crossing reaches no further', () => {
    expect(filledBy([10, 40, 30], 2)).toBe(70);
    expect(filledBy([10, 40, 30, 5, 5], 2)).toBe(70);
  });
});
