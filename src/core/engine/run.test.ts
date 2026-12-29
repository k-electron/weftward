import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePhase } from '../config/parse.ts';
import { newRecord } from '../learner/record.ts';
import type { LearnerRecord, LinePlan, Run } from '../types.ts';
import { waitsForRest } from './rest.ts';
import { startRun } from './run.ts';
import { starGate } from './stars.ts';

const phase = parsePhase(readFileSync(new URL('../config/phase1.yaml', import.meta.url), 'utf8'));
const NOW = Date.UTC(2027, 0, 1);

/** Types a line without a single miss, at a gentle even pace. */
function type(run: Run, plan: LinePlan, helped = false) {
  return [...plan.text].map((key, i) => run.press({ key, t: i * 400, helped })).at(-1);
}

function typeAll(run: Run) {
  for (let plan = run.nextLine(); plan; plan = run.nextLine()) type(run, plan);
  return run.finish();
}

/** A learner at `level` who knows every key met before it, partway through a sitting. */
function learner(level: number, change: Partial<LearnerRecord> = {}): LearnerRecord {
  const record = newRecord();
  const met = [' ', ...phase.levels.slice(0, level - 1).flatMap((l) => l.newKeys)];
  for (const key of met) {
    Object.assign(record.keys[key] ?? {}, {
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
  const stars = Object.fromEntries(Array.from({ length: level - 1 }, (_, i) => [i + 1, 2]));
  return { ...record, level, stars, sitting: 2, lastPressAt: NOW - 60_000, ...change };
}

const start = (record: LearnerRecord, now = NOW) => startRun(phase, { record, now, seed: 7 });
const tomorrow = NOW + 86_400_000;

describe('a run', () => {
  it('shows help for a new key from the first letter', () => {
    const plan = start(newRecord()).nextLine();
    expect(plan?.cold).toBe(false);
    expect(plan?.help.now).toEqual([{ key: plan?.text[0], show: 'finger and key' }]);
  });

  it('opens a sitting cold, on typed keys only, with no help', () => {
    const run = start(learner(3), tomorrow);
    const plan = run.nextLine() as LinePlan;
    expect(plan.cold).toBe(true);
    expect(plan.help.now).toEqual([]);
    expect(plan.text).toMatch(/^[fjdk ]+$/);
    const reply = run.press({ key: 'x', t: 0, helped: false });
    expect(reply.help.now).toEqual([]);
  });

  it('counts the cold lines towards the longest a crossing may be', () => {
    const run = start(learner(3), tomorrow);
    let cold = 0;
    let lines = 0;
    // Helped letters teach nothing, so this crossing can only end by running out.
    for (let plan = run.nextLine(); plan; plan = run.nextLine()) {
      lines++;
      if (plan.cold) cold++;
      type(run, plan, true);
    }
    expect(cold).toBeGreaterThan(0);
    expect(lines).toBe(phase.levels[2]?.settings.lines[1]);
  });

  it('keeps keys not yet learned out of the warm-up', () => {
    const record = learner(3);
    for (const key of ['s', 'l'])
      Object.assign(record.keys[key] ?? {}, { judged: 5, last: [true] });
    expect(start(record, tomorrow).nextLine()?.text).toMatch(/^[fjdk ]+$/);
  });

  it('rescues someone stuck on a cold line, for the waiting letter only', () => {
    const run = start(learner(3), tomorrow);
    const plan = run.nextLine() as LinePlan;
    const [first, second] = plan.text;
    const cue = { key: first, show: 'finger and key' };
    expect(plan.help.ifIdle).toEqual({ afterMs: 8000, cue, sinceRight: true });
    const miss = (t: number, helped = false) => run.press({ key: 'x', t, helped });
    expect(miss(0).help.now).toEqual([]);
    expect(miss(1).help.now).toEqual([]);
    expect(miss(2).help.now).toEqual([cue]);
    const next = run.press({ key: first as string, t: 3, helped: true });
    expect(next.help.now).toEqual([]);
    // Waiting brought help for the second letter, and a wrong press doesn't take it away.
    expect(miss(9000, true).help.now).toEqual([{ key: second, show: 'finger and key' }]);
    run.press({ key: second as string, t: 9001, helped: true });
    for (const [i, key] of [...plan.text].entries()) {
      if (i > 1) run.press({ key, t: 10_000 + i * 400, helped: false });
    }
  });

  it('counts a missed letter as missed, and one rescued by waiting neither way', () => {
    const run = start(learner(3), tomorrow);
    const plan = run.nextLine() as LinePlan;
    const letters = [...plan.text];
    run.press({ key: 'x', t: 0, helped: false });
    const replies = letters.map((key, i) => run.press({ key, t: 400 + i * 400, helped: i < 2 }));
    const score = replies.at(-1)?.score;
    expect(score?.letters[0]?.verdict).toBe('missed');
    expect(score?.letters[1]?.verdict).toBe('helped');
  });

  it('gives no rescue on the last isle, where the check is', () => {
    const last = phase.levels.length;
    const plan = start(learner(last), tomorrow).nextLine() as LinePlan;
    expect(plan.help).toEqual({ now: [], ifIdle: null });
  });

  it('does not count a letter typed with help showing', () => {
    const run = start(newRecord());
    const reply = type(run, run.nextLine() as LinePlan, true);
    expect(reply?.score?.judged).toBe(0);
    expect(Object.values(run.record().keys).every((key) => key.judged === 0)).toBe(true);
  });

  it('keeps the practice but moves nothing on when left early', () => {
    const run = start(newRecord());
    type(run, run.nextLine() as LinePlan);
    const { record, summary } = run.finish();
    expect(record.keys.f?.clean).toBeGreaterThan(0);
    expect(record).toMatchObject({ level: 1, runsAtLevel: 0, failedRuns: 0, passed: [] });
    expect(summary.outcome).toBe('keep going');
  });

  it('counts a crossing towards the ones an isle takes only once it is over', () => {
    const level = phase.levels.findIndex((l) => l.pass.runs === 2) + 1;
    const crossings = (run: Run) => run.requirements().find((r) => r.kind === 'runs')?.have;
    const run = start(learner(level));
    expect(crossings(run)).toBe(0);
    type(run, run.nextLine() as LinePlan);
    expect(crossings(run)).toBe(0);
    for (let plan = run.nextLine(); plan; plan = run.nextLine()) type(run, plan);
    expect(crossings(run)).toBe(1);
    expect(run.finish().record.runsAtLevel).toBe(1);
  });

  it('changes the plan after two runs without a pass', () => {
    const fresh = start(learner(4)).nextLine() as LinePlan;
    const stuck = start(learner(4, { failedRuns: 2 })).nextLine() as LinePlan;
    expect(fresh.why.join(' ')).not.toContain('change of plan');
    expect(stuck.why.join(' ')).toContain('change of plan');
  });

  it('only opens level 10 to a rested learner', () => {
    const midSitting = start(learner(10));
    expect(midSitting.mode).toBe('practice');
    expect(midSitting.level).toBeLessThan(10);

    const nextDay = start(learner(10), tomorrow);
    expect(nextDay).toMatchObject({ level: 10, mode: 'level' });
    expect(nextDay.nextLine()?.help).toEqual({ now: [], ifIdle: null });
  });

  it('tells the screens to wait after any typing, even with no run finished', () => {
    const left = learner(10, { runsThisSitting: 0 });
    expect(waitsForRest(phase, left, NOW)).toBe(true);
    expect(waitsForRest(phase, left, tomorrow)).toBe(false);
  });
});

describe('stars and gates', () => {
  const short = learner(5, { stars: { 1: 2, 2: 1, 3: 1, 4: 2 } });

  it('replays the isle with fewest stars while the next one waits', () => {
    expect(starGate(phase, short)).toEqual({ level: 5, have: 6, need: 7 });
    expect(start(short)).toMatchObject({ level: 2, mode: 'practice' });
  });

  it('gives stars for passing an older test in practice, and ties off its loose ends', () => {
    const owing = {
      ...short,
      loose: [{ kind: 'key' as const, id: 'd', fromLevel: 2, dueLevel: 5 }],
    };
    const { record, summary } = typeAll(start(owing));
    expect(summary.stars).toEqual({ before: 1, after: 3 });
    expect(summary.tiedOff).toHaveLength(1);
    expect(summary.gate).toBeNull();
    expect(record).toMatchObject({ level: 5, loose: [], failedRuns: 0 });
  });
});

describe('a replay', () => {
  it('is not held back by a slip on a key taught later', () => {
    const record = learner(5, { stars: { 1: 2, 2: 1, 3: 2, 4: 2 } });
    Object.assign(record.keys[';'] ?? {}, { solid: false, slipped: true, last: [] });
    const run = startRun(phase, { record, now: NOW, seed: 7, practiceLevel: 2 });
    const { summary } = typeAll(run);
    expect(summary.requirements.filter((r) => !r.met)).toEqual([]);
    expect(summary.stars.after).toBeGreaterThanOrEqual(2);
  });
});

describe('after the check, with practice still owed', () => {
  const last = phase.levels.length;
  const passed = Array.from({ length: last }, (_, i) => i + 1);
  /** Has passed the last level's test, one clean press short of the total on S. */
  function owing(): LearnerRecord {
    const record = learner(last, { checkPassed: true, passed, sitting: 3 });
    for (const [key, k] of Object.entries(record.keys))
      k.clean = phase.total.presses - (key === 's' ? 1 : 0);
    return record;
  }

  it('is about the last isle, played on the one before', () => {
    const run = start(owing());
    expect(run).toMatchObject({ isle: last, level: last - 1, mode: 'practice' });
    expect(run.requirements().find((r) => r.kind === 'total')?.missing).toEqual(['s']);
    const { summary } = typeAll(run);
    expect(summary).toMatchObject({ isle: last, level: last - 1, outcome: 'phase done' });
  });

  it('gives its presses to the key that still owes them, not to keys already there', () => {
    const record = owing();
    for (const [key, k] of Object.entries(record.keys))
      k.clean = phase.total.presses + (key === ';' ? -200 : 20);
    const after = typeAll(start(record)).record;
    const gained = (key: string) => (after.keys[key]?.clean ?? 0) - (record.keys[key]?.clean ?? 0);
    for (const paid of 'asdfjkl') expect(gained(';'), paid).toBeGreaterThan(2 * gained(paid));
  });

  it('says nothing about the isle it is played on', () => {
    const record = owing();
    const isle = last - 1;
    record.passed = passed.filter((level) => level !== isle);
    record.stars = { [isle]: 1 };
    const { record: after, summary } = typeAll(start(record));
    expect(summary.outcome).toBe('phase done');
    expect(after.passed).not.toContain(isle);
    expect(after.stars[isle]).toBe(1);
  });

  it('leaves a replay picked by hand on the isle picked', () => {
    const run = startRun(phase, { record: owing(), now: NOW, seed: 7, practiceLevel: last - 1 });
    expect(run).toMatchObject({ isle: last - 1, level: last - 1 });
  });
});
