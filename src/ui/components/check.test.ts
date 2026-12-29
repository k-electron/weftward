import { describe, expect, it } from 'vitest';
import { newRecord } from '../../core/index.ts';
import { ALL } from '../../core/layout.ts';
import type { KeyRecord, LearnerRecord } from '../../core/types.ts';
import { PHASE } from '../book/phase.ts';
import { checkAhead, checkWords } from './check.ts';

const HOUR = 3_600_000;
const last = PHASE.levels.length;
const now = Date.now();

function atTheCheck(typed: boolean, stars = 3): LearnerRecord {
  const fresh = newRecord();
  return {
    ...fresh,
    level: last,
    passed: Array.from({ length: last - 1 }, (_, i) => i + 1),
    stars: Object.fromEntries(Array.from({ length: last - 1 }, (_, i) => [i + 1, stars])),
    sitting: 3,
    lastPressAt: now - HOUR,
    keys: Object.fromEntries(
      ALL.map((k) => [k, { ...(fresh.keys[k] as KeyRecord), sittingFirst: typed ? [true] : [] }]),
    ),
  };
}

describe('the check that waits for a new sitting', () => {
  it('is closed once something was typed, and says when it opens', () => {
    const closed = checkAhead(atTheCheck(true), now);
    expect(closed).toMatchObject({
      open: false,
      opensAt: now + (PHASE.sittingGapHours - 1) * HOUR,
    });
    if (closed) expect(checkWords(closed, now)).toContain('even a warm-up');
  });

  it('is open after the rest, whatever was typed before it', () => {
    expect(checkAhead(atTheCheck(true), now + PHASE.sittingGapHours * HOUR)?.open).toBe(true);
    expect(checkAhead(atTheCheck(false), now)?.open).toBe(true);
  });

  it('is not spoken of while stars still keep it shut', () => {
    expect(checkAhead(atTheCheck(false, 1), now)).toBeNull();
  });
});
