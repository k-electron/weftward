import { describe, expect, it } from 'vitest';
import type { RunLog } from '../../app/profile.ts';
import { newRecord } from '../../core/index.ts';
import type { KeyRecord } from '../../core/types.ts';
import {
  confusions,
  crossingSeries,
  findingRatio,
  keyMark,
  keyTrend,
  missEndings,
  paceSeries,
  phaseProgress,
  roughKey,
  toldApart,
} from './analysis.ts';
import { SKILL_LEVEL } from './phase.ts';

function key(extra: Partial<KeyRecord> = {}): KeyRecord {
  return {
    last: [],
    solid: false,
    slipped: false,
    kept: false,
    solidSitting: null,
    sittingFirst: [],
    clean: 0,
    judged: 0,
    wrong: [],
    times: [],
    ...extra,
  };
}

function run(extra: Partial<RunLog> = {}): RunLog {
  return {
    at: 1,
    sitting: 1,
    level: 1,
    mode: 'level',
    outcome: 'passed',
    clean: 0.9,
    wpm: 8,
    presses: 100,
    durationMs: 1000,
    weave: 0,
    dust: 0,
    keys: {},
    swaps: {},
    skips: 0,
    noticed: [0, 0],
    requirements: [],
    ...extra,
  };
}

describe('the Pattern Book sums', () => {
  it('shows a slipped key as slipped even if it was once kept', () => {
    expect(keyMark(key({ slipped: true, kept: true }))).toBe('slipped');
    expect(keyMark(key({ last: Array(12).fill(true) }))).toBe('settling');
    expect(keyMark(undefined)).toBe('new');
  });

  it('counts wrong keys by direction, most often first', () => {
    const record = newRecord();
    record.keys = {
      s: key({ last: Array(5).fill(false), wrong: ['d', 'd', 'a', 'd', null] }),
      d: key({ last: [false], wrong: ['s'] }),
    };
    expect(confusions(record).map((c) => `${c.asked}>${c.hit}:${c.count}`)).toEqual([
      's>d:3',
      's>a:1',
      'd>s:1',
    ]);
  });

  it('compares a key with the others, and only with enough presses', () => {
    const record = newRecord();
    const at = (ms: number) => key({ times: Array(10).fill(ms) });
    record.keys = { a: at(800), s: at(400), d: at(400), f: at(400) };
    expect(findingRatio(record, 'a')).toBe(2);
    record.keys.a = key({ times: [5000, 5000] });
    expect(findingRatio(record, 'a')).toBeNull();
  });

  it('gathers one key by sitting and leaves out sittings without it', () => {
    const runs = [
      run({ sitting: 1, keys: { s: [3, 1, 0, 0] } }),
      run({ sitting: 1, keys: { s: [5, 1, 0, 0] } }),
      run({ sitting: 2, keys: { f: [9, 0, 0, 0] } }),
      run({ sitting: 3, keys: { s: [10, 0, 0, 0] } }),
    ];
    expect(keyTrend(runs, 's')).toEqual([
      { sitting: 1, clean: 8, judged: 10 },
      { sitting: 3, clean: 10, judged: 10 },
    ]);
  });

  it('has nothing to say about a crossing typed nearly all with help', () => {
    expect(toldApart(run({ keys: { f: [0, 0, 40, 0] } }))).toBe(false);
    expect(toldApart(run({ keys: { f: [30, 2, 8, 300] } }))).toBe(true);
  });

  it('marks where each sitting starts', () => {
    const series = crossingSeries([run({ sitting: 1 }), run({ sitting: 1 }), run({ sitting: 2 })]);
    expect(series.map((p) => p.newSitting)).toEqual([true, false, true]);
  });

  it('splits misses into at once, within two and later', () => {
    const runs = [run({ noticed: [6, 10], atOnce: 4 }), run({ noticed: [1, 2] })];
    expect(missEndings(runs)).toEqual({ atOnce: 4, soon: 3, later: 5, total: 12 });
  });

  it('keeps pace to the levels that ask for it', () => {
    const runs = [run({ level: SKILL_LEVEL.pace - 1 }), run({ level: SKILL_LEVEL.pace })];
    expect(paceSeries(runs).map((p) => p.level)).toEqual([SKILL_LEVEL.pace]);
  });

  it('does not let extra presses on one key stand in for another', () => {
    const record = newRecord();
    record.keys = { f: key({ clean: 5000 }) };
    const progress = phaseProgress(record);
    expect(progress.practice).toBeLessThan(progress.practiceNeed / 8);
  });
});

describe('roughKey', () => {
  const tries = (right: number, of: number) =>
    Array.from({ length: of }, (_, i) => i >= of - right);

  it('names the solid key that has missed the most lately, and no steady one', () => {
    const record = newRecord();
    const set = (key: string, right: number, solid = true) => {
      const k = record.keys[key];
      if (k) Object.assign(k, { solid, last: tries(right, 12) });
    };
    set('f', 12);
    set('j', 9);
    expect(roughKey(record)).toBeNull();
    set('j', 8);
    set('k', 7);
    set('d', 2, false);
    expect(roughKey(record)).toEqual({ key: 'k', right: 7, of: 12 });
  });
});
