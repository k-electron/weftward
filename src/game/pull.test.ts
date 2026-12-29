import { describe, expect, it } from 'vitest';
import { barFor, counted, isNewBest, pullSize } from './pull.ts';

describe('the size of a pull', () => {
  it('goes by the best line made with as many charms', () => {
    const sizes = [10, 60, 99, 101].map((worth) => pullSize(worth, 100));
    expect(sizes).toEqual(['small', 'good', 'near', 'near']);
    // Nothing to go by yet.
    expect(pullSize(40, 0)).toBe('good');
  });

  it('says new best only of a number past every one shown before, and only twice', () => {
    expect(isNewBest(101, 100, 0)).toBe(true);
    expect([isNewBest(100, 100, 0), isNewBest(101, 100, 2), isNewBest(101, 0, 0)]).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('falls back to fewer charms, then to an earlier isle', () => {
    const lines = { 3: { 2: 50 }, 4: { 0: 20, 1: 30 } };
    expect([0, 1, 3].map((held) => barFor(lines, 4, held))).toEqual([20, 30, 30]);
    expect([barFor(lines, 5, 2), barFor(lines, 3, 1), barFor({}, 4, 1)]).toEqual([30, 0, 0]);
  });

  it('counts only the first lines, so a longer crossing reaches no further', () => {
    expect(counted([10, 40, 30], 2)).toEqual([10, 40]);
    expect(counted([10, 40, 30, 500, 500], 2)).toEqual([10, 40]);
  });
});
