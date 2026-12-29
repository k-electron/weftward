import { describe, expect, it } from 'vitest';
import { filledBy, pullSize } from './pull.ts';

describe('the size of a pull', () => {
  it("goes by the player's own best line, not by a fixed number", () => {
    const sizes = (best: number) => [10, 60, 90, 101].map((weave) => pullSize(weave, best));
    expect(sizes(100)).toEqual(['small', 'good', 'near', 'best']);
    expect(sizes(1000)).toEqual(['small', 'small', 'small', 'small']);
    // Nothing to go by yet.
    expect(pullSize(40, 0)).toBe('good');
  });

  it('counts only the best lines, so a longer crossing reaches no further', () => {
    expect(filledBy([10, 40, 30], 2)).toBe(70);
    expect(filledBy([10, 40, 30, 5, 5], 2)).toBe(70);
  });
});
