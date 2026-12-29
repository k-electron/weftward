import { describe, expect, it } from 'vitest';
import { newRecord } from '../core/learner/record.ts';
import { readRequirements } from '../core/scorer/tests.ts';
import type { LetterVerdict, RunSummary } from '../core/types.ts';
import { shareLastTime, toRunLog } from './runlog.ts';

const letter = (key: string, change: Partial<LetterVerdict> = {}): LetterVerdict => ({
  index: 0,
  key,
  verdict: 'clean',
  tries: 0,
  pressesLost: 0,
  ms: 400,
  ...change,
});

describe('toRunLog', () => {
  it('totals each key and counts which misses were noticed quickly', () => {
    const summary = {
      level: 1,
      mode: 'level',
      outcome: 'keep going',
      clean: 0.5,
      wpm: 10,
      requirements: [],
      lines: [
        {
          duration: 2000,
          swaps: ['f/j', 'f/j'],
          letters: [
            letter('f', { ms: 0 }),
            letter('f', { ms: 300 }),
            letter('f', { ms: 500 }),
            letter('j', { verdict: 'missed', tries: 2, pressesLost: 1, slip: 'wrong key' }),
            letter('j', { verdict: 'missed', tries: 1, pressesLost: 5, slip: 'skipped' }),
          ],
        },
      ],
    } as unknown as RunSummary;
    const log = toRunLog(summary, { at: 1, sitting: 1, weave: 9, dust: 2 });
    // The first letter of a line has nothing to time from, so it stays out of the median.
    expect(log.keys.f).toEqual([3, 0, 0, 400]);
    expect(log.keys.j).toEqual([0, 2, 0, 0]);
    expect(log.noticed).toEqual([1, 2]);
    expect(log.skips).toBe(1);
    expect(log.presses).toBe(8);
    expect(log.swaps).toEqual({ 'f/j': 2 });
  });
});

describe('the "last time" share', () => {
  it('is the figure that crossing showed, even when help was on for most of it', () => {
    const letters = [
      ...Array.from({ length: 58 }, () => letter('f')),
      ...Array.from({ length: 42 }, () => letter('f', { verdict: 'missed', tries: 1 })),
      ...Array.from({ length: 400 }, () => letter('f', { verdict: 'helped' })),
    ];
    const lines = [{ duration: 9000, swaps: [], letters }] as unknown as RunSummary['lines'];
    const [shown] = readRequirements({
      pass: { score: 0.85 },
      record: newRecord(),
      newKeys: [],
      metKeys: [],
      runLines: lines,
      runTexts: [],
      runsAtLevel: 0,
      bars: { of: 20, solid: 17, slipped: 14, total: 300 } as never,
      totalTarget: 300,
    });
    // The share that is reported and rewarded counts the helped letters against it.
    const log = toRunLog(
      { level: 9, isle: 9, lines, clean: 0.2, requirements: [] } as unknown as RunSummary,
      { at: 1, sitting: 1, weave: 0, dust: 0 },
    );
    expect(shown?.have).toBe(58);
    expect(Math.floor(shareLastTime(log) * 100 + 1e-9)).toBe(shown?.have);
  });
});
