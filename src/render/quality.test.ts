import { describe, expect, it } from 'vitest';
import { type Governor, governor } from './quality.ts';

function run(g: Governor, ms: number, frames: number): void {
  for (let i = 0; i < frames; i++) g.sample(ms);
}

describe('quality governor', () => {
  it('steps down on a slow machine in auto, and stays down', () => {
    const g = governor('auto');
    expect(g.resolution(3)).toBe(2);
    run(g, 40, 90);
    expect(g.resolution(3)).toBe(1.5);
    run(g, 8, 900);
    expect(g.resolution(3)).toBe(1.5);
  });

  it('ignores a paused tab', () => {
    const g = governor('auto');
    run(g, 4000, 900);
    expect(g.resolution(2)).toBe(2);
  });

  it('does what the player asked for on high and low', () => {
    const high = governor('high');
    run(high, 40, 900);
    expect(high.resolution(2)).toBe(2);
    expect(governor('low').resolution(2)).toBe(1);
  });
});
