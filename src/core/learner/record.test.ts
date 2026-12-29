import { describe, expect, it } from 'vitest';
import { createLineScorer } from '../scorer/line.ts';
import type { LearnerRecord } from '../types.ts';
import {
  ALL_MOVES,
  applyLine,
  confusedPairs,
  DEFAULT_BARS,
  keyState,
  newRecord,
  openSitting,
  practiceShare,
  slowKeys,
  weakKeys,
} from './record.ts';

const HOUR = 3_600_000;

/** Types `typed` against `text` through the real scorer and files the result. */
function line(record: LearnerRecord, text: string, typed = text): LearnerRecord {
  const scorer = createLineScorer(text, { stepIn: 3 });
  [...typed].forEach((key, i) => {
    scorer.press({ key, t: i * 300, helped: false });
  });
  return applyLine(record, scorer.finish(), text, DEFAULT_BARS);
}

const times = (record: LearnerRecord, n: number, text: string, typed = text) => {
  let next = record;
  for (let i = 0; i < n; i++) next = line(next, text, typed);
  return next;
};

const fresh = () => openSitting(newRecord(), 0, 4 * HOUR).record;

describe('sittings', () => {
  it('starts a new one after four hours without a press', () => {
    const first = openSitting(newRecord(), 1000, 4 * HOUR);
    expect(first).toMatchObject({ isNew: true, record: { sitting: 1 } });
    expect(openSitting(first.record, 1000 + HOUR, 4 * HOUR).isNew).toBe(false);
    expect(openSitting(first.record, 1000 + 4 * HOUR, 4 * HOUR).record.sitting).toBe(2);
  });
});

describe('a key', () => {
  it('turns solid at 17, stays through a bad patch and slips at 11', () => {
    let record = times(fresh(), 16, 'f');
    expect(keyState(record.keys.f)).toBe('settling');
    record = line(record, 'f');
    expect(keyState(record.keys.f)).toBe('solid');
    record = times(record, 8, 'f', 'df');
    expect(record.keys.f).toMatchObject({ solid: true, slipped: false });
    record = line(record, 'f', 'df');
    expect(record.keys.f).toMatchObject({ solid: false, slipped: true });
    expect(weakKeys(record)).toEqual(['f']);
  });

  it('is kept only once it holds up in a later sitting, and loses that if it slips', () => {
    let record = times(fresh(), 30, 'f');
    expect(record.keys.f?.kept).toBe(false);
    record = openSitting(record, 5 * HOUR, 4 * HOUR).record;
    record = times(record, 16, 'f');
    expect(record.keys.f?.kept).toBe(false);
    record = line(record, 'f');
    expect(record.keys.f?.kept).toBe(true);
    record = times(record, 9, 'f', 'df');
    expect(record.keys.f?.kept).toBe(false);
  });

  it('takes no time from the first letter of a line, which follows no press', () => {
    const record = line(fresh(), 'fj');
    expect(record.keys.f?.times).toEqual([]);
    expect(record.keys.j?.times).toEqual([300]);
  });

  it('is left alone by letters typed with help', () => {
    const scorer = createLineScorer('f', { stepIn: 3 });
    scorer.press({ key: 'f', t: 0, helped: true });
    const record = applyLine(fresh(), scorer.finish(), 'f', DEFAULT_BARS);
    expect(record.keys.f?.judged).toBe(0);
  });
});

describe('skills', () => {
  it('files moves by direction, on the second letter', () => {
    const record = line(fresh(), 'sd fj', 'ssd fj');
    expect(record.moves['s>d']).toEqual([false]);
    expect(record.moves['f>j']).toEqual([true]);
    expect(record.moves['d>f']).toBeUndefined();
    expect(ALL_MOVES).toHaveLength(24);
  });

  it('spots a mix-up the third time and then follows both keys', () => {
    let record = times(fresh(), 2, 's', 'ds');
    expect(record.mixups).toEqual({});
    record = line(record, 's', 'ds');
    expect(record.mixups['s/d']).toEqual([false]);
    record = line(record, 'sd fd');
    // Each way round keeps its own record: S asked, and D asked.
    expect(record.mixups['s/d']).toEqual([false, true]);
    expect(record.mixups['d/s']).toEqual([true, true]);
    expect(confusedPairs(record)).toEqual(['sd']);
  });

  it('lets a mix-up go once it is right 8 of the last 10 both ways, and takes it back', () => {
    let record = line(times(fresh(), 2, 's', 'ds'), 's', 'ds');
    record = times(record, 7, 'sd');
    expect(confusedPairs(record)).toEqual(['sd']);
    record = times(record, 2, 'sd');
    expect(confusedPairs(record)).toEqual([]);
    record = times(record, 3, 's', 'ds');
    expect(confusedPairs(record)).toEqual(['sd']);
  });

  it('records whether each miss was caught within two presses', () => {
    let record = line(fresh(), 'fj dk', 'fdj dk');
    record = line(record, 'dfd jk fds lkj', 'dfd k fdsjk fds lkj');
    expect(record.noticed).toEqual([true, false]);
  });
});

describe('measures', () => {
  it('lets no key cover for another in the practice total', () => {
    const record = times(fresh(), 40, 'ffff');
    expect(practiceShare(record, 100)).toBeCloseTo(1 / 9);
  });

  it('names keys far slower than the usual one', () => {
    const record = fresh();
    for (const [key, ms] of [
      ['a', 900],
      ['s', 300],
      ['d', 320],
      ['f', 280],
    ] as const) {
      const found = record.keys[key];
      if (found) record.keys[key] = { ...found, times: [ms, ms, ms, ms, ms] };
    }
    expect(slowKeys(record, 1.5)).toEqual(['a']);
  });
});
