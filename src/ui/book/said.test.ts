/** Words after a real crossing, checked against what the next one will in fact be. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickTip } from '../../content/advisor.ts';
import { newRecord, startRun } from '../../core/index.ts';
import type { LearnerRecord, LinePlan, RunSummary } from '../../core/types.ts';
import { PHASE } from './phase.ts';
import { nextUp } from './story.ts';

const NOW = Date.UTC(2027, 0, 1);

/** Types a whole crossing, every letter right first time or every letter missed first. */
function cross(record: LearnerRecord, miss: boolean) {
  const run = startRun(PHASE, { record, now: NOW, seed: 7 });
  let t = 0;
  for (let line: LinePlan | null = run.nextLine(); line; line = run.nextLine()) {
    for (const key of line.text) {
      t += 400;
      if (miss) run.press({ key: key === 'j' ? 'f' : 'j', t, helped: false });
      t += 400;
      run.press({ key, t, helped: false });
    }
  }
  return run.finish();
}

const tipFor = (record: LearnerRecord, summary: RunSummary, seed: number) =>
  pickTip({
    trigger: 'results',
    record,
    game: { tips: [] as string[], dust: 1 } as never,
    summary,
    now: NOW,
    seed,
  })?.text ?? '';

describe('the word about a change of practice', () => {
  it('is said once, before the crossing that is in fact different', () => {
    let record = { ...newRecord(), sitting: 1, lastPressAt: NOW - 1000 };
    const said: boolean[] = [];
    for (let n = 0; n < 4; n++) {
      const done = cross(record, true);
      record = done.record;
      said.push(tipFor(record, done.summary, n).includes('Next time the practice changes'));
    }
    expect(said).toEqual([false, true, false, false]);
  });

  it('does not say it changes "now" on later crossings', () => {
    const record = { ...newRecord(), level: 3, failedRuns: 3 };
    const tip = pickTip({
      trigger: 'before',
      record,
      game: { tips: [] as string[], dust: 1 } as never,
      now: NOW,
      seed: 0,
    });
    expect(tip?.text).toMatch(/practice here has changed/);
  });
});

describe('a replay that opens a star gate', () => {
  afterEach(() => void vi.useRealTimers());

  it('says the next isle is open', () => {
    const record: LearnerRecord = {
      ...newRecord(),
      level: 5,
      passed: [1, 2, 3, 4],
      stars: { 1: 1, 2: 1, 3: 2, 4: 1 },
      sitting: 1,
      lastPressAt: NOW - 1000,
    };
    for (const key of Object.values(record.keys)) {
      const known = Array(20).fill(true);
      Object.assign(key, { last: known, sittingFirst: known, solid: true, judged: 40, clean: 40 });
    }
    const done = cross(record, false);
    expect(done.summary.gate).toBeNull();
    expect(nextUp(done.record, done.summary, [])).toBe(
      'You have the stars. Buttontin is open now.',
    );
  });

  it('says when the check opens if a rest is still needed', () => {
    vi.useFakeTimers({ now: NOW + 60_000 });
    const record: LearnerRecord = {
      ...newRecord(),
      level: 10,
      passed: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      stars: { 1: 1, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 7: 2, 8: 1, 9: 1 },
      sitting: 1,
      lastPressAt: NOW - 1000,
    };
    for (const key of Object.values(record.keys)) {
      const known = Array(20).fill(true);
      Object.assign(key, { last: known, sittingFirst: known, solid: true, judged: 40, clean: 40 });
    }
    const done = cross(record, false);
    expect(done.summary.gateOpened).toBe(10);
    expect(nextUp(done.record, done.summary, [])).toMatch(/check opens at .*without playing/);
  });
});
