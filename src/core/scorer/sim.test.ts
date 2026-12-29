import { describe, expect, it } from 'vitest';
import { simulate, type Typist } from './sim.test-helper.ts';

// The design's made-up learners. It reports 88 to 98% of misses found and 95 to 100% of blame
// right; the floors here are looser so a change of seed does not break the build.
const LEARNERS: [string, Typist, number][] = [
  ['usual, screen steps in', { wrong: 0.08, skip: 0.02, typeOn: 0.4, notice: 0.4 }, 3],
  ['slow to notice, screen waits', { wrong: 0.1, skip: 0.03, typeOn: 0.7, notice: 0.2 }, 99],
  ['careful', { wrong: 0.03, skip: 0.005, typeOn: 0.3, notice: 0.5 }, 3],
];

describe('on made-up learners', () => {
  it.each(LEARNERS)('%s: finds misses and blames the right letters', (_, typist, stepIn) => {
    const tally = simulate(typist, 400, stepIn, 7);
    expect(tally.found / tally.missed).toBeGreaterThan(0.85);
    expect(tally.rightlyBlamed / tally.blamed).toBeGreaterThan(0.92);
  });
});
