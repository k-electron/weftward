import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePhase } from '../config/parse.ts';
import { newRecord } from '../learner/record.ts';
import type { LearnerRecord, LinePlan, Run } from '../types.ts';
import { startRun } from './run.ts';

const phase = parsePhase(readFileSync(new URL('../config/phase1.yaml', import.meta.url), 'utf8'));
const NOW = Date.UTC(2027, 0, 1);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** A learner at `level` with every key known, partway through a sitting. */
function learner(level: number, change: Partial<LearnerRecord> = {}): LearnerRecord {
  const record = newRecord();
  for (const key of Object.values(record.keys)) {
    Object.assign(key, {
      last: Array(20).fill(true),
      sittingFirst: Array(20).fill(true),
      solid: true,
      kept: true,
      solidSitting: 1,
      clean: 100,
      judged: 100,
      times: Array(20).fill(400),
    });
  }
  const passed = Array.from({ length: level - 1 }, (_, i) => i + 1);
  const stars = Object.fromEntries(passed.map((n) => [n, 2]));
  return { ...record, level, passed, stars, sitting: 2, lastPressAt: NOW - MINUTE, ...change };
}

const unsolid = (record: LearnerRecord, key: string): LearnerRecord => {
  Object.assign(record.keys[key] ?? {}, { solid: false, last: Array(20).fill(false) });
  return record;
};

const start = (record: LearnerRecord, seed = 7) => startRun(phase, { record, now: NOW, seed });

function type(run: Run, plan: LinePlan, helped: (i: number) => boolean = () => false) {
  return [...plan.text].map((key, i) => run.press({ key, t: i * 400, helped: helped(i) })).at(-1);
}

function typeAll(run: Run, helped?: (i: number) => boolean) {
  for (let plan = run.nextLine(); plan; plan = run.nextLine()) type(run, plan, helped);
  return run.finish();
}

describe('the isle played while level 10 waits for a rest', () => {
  const waiting = (change: Partial<LearnerRecord>) => start(learner(10, change)).level;
  const owing = (kind: 'move' | 'pair', id: string) => ({
    loose: [{ kind, id, fromLevel: kind === 'move' ? 6 : 7, dueLevel: 10 }],
  });

  it('is the latest one that practises what is missing', () => {
    expect(waiting(owing('move', 'a>s'))).toBe(6);
    expect(waiting({ ...owing('pair', 's/d'), mixups: { 's/d': [false] } })).toBe(7);
    expect(start(unsolid(learner(10), 'k')).level).toBe(5);
    expect(waiting({})).toBe(9);
  });
});

describe('sittings', () => {
  it('dates them from the press, not from when the screen opened', () => {
    const run = start(learner(3));
    const shown = run.nextLine() as LinePlan;
    expect(shown.cold).toBe(false);

    const cold = run.wake(NOW + 5 * HOUR) as LinePlan;
    expect(cold.cold).toBe(true);
    expect(cold.help.now).toEqual([]);
    type(run, cold);
    const saved = run.record();
    expect(saved).toMatchObject({ sitting: 3, lastPressAt: NOW + 5 * HOUR });

    const soon = startRun(phase, { record: saved, now: NOW + 5 * HOUR + 2 * MINUTE, seed: 2 });
    expect(soon.nextLine()?.cold).toBe(false);
    expect(soon.wake(NOW + 5 * HOUR + 3 * MINUTE)).toBeNull();
  });

  it('opens a new one after a long break in the middle of a crossing', () => {
    const run = start(learner(3));
    expect(run.wake(NOW)).toBeNull();
    type(run, run.nextLine() as LinePlan);
    const next = run.nextLine() as LinePlan;
    const cold = run.wake(NOW + 6 * HOUR) as LinePlan;
    expect(cold).toMatchObject({ index: next.index, cold: true });
    type(run, cold);
    expect(run.record().sitting).toBe(3);
    // Once is enough.
    expect(run.wake(NOW + 6 * HOUR + MINUTE)).toBeNull();
  });
});

describe('a crossing typed mostly with help', () => {
  const replay = () => startRun(phase, { record: learner(4), now: NOW, seed: 3, practiceLevel: 2 });

  it('is not called clean and wins no third star', () => {
    const { summary } = typeAll(replay(), () => true);
    expect(summary.clean).toBe(0);
    expect(summary.stars).toEqual({ before: 2, after: 2 });
  });

  it('can still win it when enough was typed without help', () => {
    const { summary } = typeAll(replay(), (i) => i % 4 === 0);
    expect(summary.clean).toBe(1);
    expect(summary.stars.after).toBe(3);
  });
});

it('gives a lone weak key company under the same hand', () => {
  const run = start(unsolid(learner(5, { failedRuns: 2 }), ';'));
  // By the fourth line the key is solid again, so there is nothing weak left to drill.
  for (let i = 0; i < 3; i++) {
    const plan = run.nextLine() as LinePlan;
    expect(plan.text).toMatch(/^[;lj ]+$/);
    expect(plan.text).toContain(';');
    expect(plan.text).toMatch(/[lj]/);
    type(run, plan);
  }
});

it('works on a slow key where the level asks every key to come evenly', () => {
  const record = learner(5, { failedRuns: 2 });
  Object.assign(record.keys.k ?? {}, { times: Array(20).fill(1200) });
  const plan = start(record).nextLine() as LinePlan;
  // The short practice is about K and its company, not about everything.
  expect(plan.text).toMatch(/^[jkl ]+$/);
  expect(plan.why.join(' ')).toContain('Extra presses for K');
});

it('puts a key asked for into the first line, where the isle has taught it', () => {
  const taught = phase.levels.findIndex((l) => l.newKeys.includes('d')) + 1;
  for (let seed = 1; seed <= 40; seed++) {
    for (const lastPressAt of [NOW - MINUTE, NOW - 24 * HOUR]) {
      const run = startRun(phase, {
        record: learner(5, { lastPressAt }),
        now: NOW,
        seed,
        practiceLevel: taught,
        focus: ['d', 'a'],
      });
      const { text } = run.nextLine() as LinePlan;
      expect(text).toContain('d');
      // A isn't taught there yet, so asking for it asks for nothing.
      expect(run.finish().summary.focus).toEqual(['d']);
    }
  }
});

it('works on the three worst mix-ups at a time', () => {
  const pairs = ['s/d', 'k/l', 'f/j', 'a/s'];
  const mixups = Object.fromEntries(pairs.map((id) => [id, [false]]));
  const record = learner(7, { mixups });
  // Every pair but A and S has turned up often lately.
  for (const [asked, hit] of ['sd', 'kl', 'fj']) {
    const state = record.keys[asked as string];
    if (state) state.wrong = [...state.wrong, hit as string, hit as string, hit as string];
  }
  const plan = start(record).nextLine() as LinePlan;
  expect(plan.text).not.toContain('as');
  expect(plan.text).not.toContain('sa');
});

it.each([[['s/d']], [['s/d', 'k/l']], [['s/d', 'k/l', 'f/j']]])(
  'gives most of a mix-up line to the confused keys %j',
  (ids) => {
    const mixups = Object.fromEntries(ids.map((id) => [id, [false, false]]));
    const keys = ids.join('').replaceAll('/', '');
    let lines = 0;
    let met = 0;
    let confused = 0;
    let presses = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const run = start(learner(7, { mixups }), seed);
      // The five lines before the blend are the ones about mix-ups.
      for (let i = 0; i < 5; i++) {
        const plan = run.nextLine() as LinePlan;
        lines++;
        if (!plan.why.some((why) => why.includes('gave way'))) met++;
        for (const key of plan.text.replaceAll(' ', '')) {
          presses++;
          if (keys.includes(key)) confused++;
        }
        // Typed with help showing, so the pairs never count as sorted and stay under test.
        type(run, plan, () => true);
      }
    }
    expect(met / lines).toBeGreaterThanOrEqual(0.9);
    expect(confused / presses).toBeGreaterThan(0.6);
  },
);
