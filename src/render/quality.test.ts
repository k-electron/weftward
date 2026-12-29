import { describe, expect, it } from 'vitest';
import { type Governor, governor } from './quality.ts';

/** Feeds frames whose time depends on the sharpness, and returns every change of sharpness. */
function run(g: Governor, ms: (resolution: number) => number, seconds: number): number[] {
  const changes: number[] = [];
  for (let t = 0; t < seconds * 1000; ) {
    const frame = ms(g.resolution());
    t += frame;
    if (g.sample(frame)) changes.push(g.resolution());
  }
  return changes;
}

describe('quality governor', () => {
  it('steps down until frames keep up, and back up when there is room again', () => {
    const g = governor('auto', 2);
    expect(run(g, (r) => (r > 1 ? 33 : 16.7), 10)).toEqual([1.5, 1]);
    expect(run(g, () => 16.7, 60).at(-1)).toBe(2);
  });

  it('does not flicker on a machine that only just manages', () => {
    const changes = run(governor('auto', 1), (r) => (r === 1 ? 33 : 16.7), 600);
    expect(changes.length).toBeLessThan(10);
    expect(changes.at(-1)).toBe(0.75);
  });

  it('stays sharp when drawing less does not help', () => {
    const g = governor('auto', 2);
    run(g, () => 33.3, 60);
    expect(g.resolution()).toBe(2);
  });

  it('ignores a paused tab', () => {
    const g = governor('auto', 2);
    expect(run(g, () => 4000, 900)).toEqual([]);
  });

  it('does what the player asked for on high and low', () => {
    const high = governor('high', 2);
    run(high, () => 40, 60);
    expect(high.resolution()).toBe(2);
    expect(governor('low', 2).resolution()).toBe(0.75);
    expect(governor('low', 1).resolution()).toBe(0.75);
  });
});
