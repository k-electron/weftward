/** What a finished run changes: stars, loose ends, and whether the learner moves on. */
import type { PassRules, Phase } from '../config/types.ts';
import { runShare } from '../scorer/measures.ts';
import type { LearnerRecord, LineScore, LooseEnd, Requirement, RunSummary } from '../types.ts';
import { dueEnds, type Evidence, read, requirementsFor, settled, VOLUME } from './requirements.ts';
import { starGate } from './stars.ts';

export interface RunFacts {
  level: number;
  mode: RunSummary['mode'];
  pass: PassRules;
  /** Practice chosen by the engine because the learner's level is waiting for stars. */
  forStars: boolean;
  /** Practice still owed after the last check. It is no test of the level it is typed on. */
  filling: boolean;
  lines: readonly LineScore[];
  texts: readonly string[];
}

export interface Progress {
  record: LearnerRecord;
  requirements: Requirement[];
  outcome: RunSummary['outcome'];
  tiedOff: LooseEnd[];
  carried: LooseEnd[];
}

const isCheck = (phase: Phase, level: number) => level === phase.levels.length;

/** Requirements that hold the learner at a level. */
export function holding(
  phase: Phase,
  level: number,
  requirements: readonly Requirement[],
): Requirement[] {
  return requirements.filter((r) => !r.met && !(isCheck(phase, level) && VOLUME.has(r.kind)));
}

/** The first later level that asks for every key, for keys; the last level for everything else. */
function dueLevel(phase: Phase, kind: LooseEnd['kind'], from: number): number {
  const all = phase.levels.findIndex((l, i) => i >= from && l.pass.solid === 'all');
  return kind === 'key' && all >= 0 ? all + 1 : phase.levels.length;
}

function looseEndsOf(phase: Phase, from: number, unmet: readonly Requirement[]): LooseEnd[] {
  const end = (kind: LooseEnd['kind'], id: string): LooseEnd => ({
    kind,
    id,
    fromLevel: from,
    dueLevel: dueLevel(phase, kind, from),
  });
  return unmet.flatMap((r) => {
    switch (r.kind) {
      case 'solid':
      case 'unslipped':
      case 'kept':
        return r.missing.map((key) => end('key', key));
      case 'moves':
        return r.missing.map((move) => end('move', move));
      case 'pairs':
        return r.missing.map((pair) => end('pair', pair));
      case 'noticed':
      case 'even':
      case 'score':
      case 'pace':
      case 'fade':
        return [end(r.kind, r.kind)];
      default:
        return [];
    }
  });
}

const same = (a: LooseEnd, b: LooseEnd) => a.kind === b.kind && a.id === b.id;

function moveOn(record: LearnerRecord): LearnerRecord {
  return { ...record, level: record.level + 1, failedRuns: 0, runsAtLevel: 0 };
}

/** A run at the learner's own level. */
function atLevel(phase: Phase, facts: RunFacts, before: LearnerRecord): Progress {
  let record = { ...before, runsAtLevel: before.runsAtLevel + 1 };
  const evidence: Evidence = { ...facts, record, runsAtLevel: record.runsAtLevel };
  const requirements = requirementsFor(
    phase,
    facts.level,
    facts.pass,
    dueEnds(phase, facts.level, record),
    evidence,
  );
  const unmet = holding(phase, facts.level, requirements);
  const done: Progress = {
    record,
    requirements,
    outcome: 'keep going',
    tiedOff: [],
    carried: [],
  };

  if (unmet.length === 0) {
    if (!record.passed.includes(facts.level)) {
      record = { ...record, passed: [...record.passed, facts.level] };
    }
    record = isCheck(phase, facts.level) ? { ...record, checkPassed: true } : moveOn(record);
    return { ...done, record, outcome: 'passed' };
  }
  // Only short of the runs it takes: that is not a run without a pass.
  if (unmet.every((r) => r.kind === 'runs')) return done;

  record = { ...record, failedRuns: record.failedRuns + 1 };
  const { carryAfter } = phase.levels[facts.level - 1] ?? { carryAfter: null };
  if (carryAfter === null || record.failedRuns < carryAfter || isCheck(phase, facts.level)) {
    return { ...done, record };
  }
  const carried = looseEndsOf(phase, facts.level, unmet).filter(
    (end) => !record.loose.some((held) => same(held, end)),
  );
  record = moveOn({ ...record, loose: [...record.loose, ...carried] });
  return { ...done, record, outcome: 'travels on', carried };
}

/** A replay. It moves nothing on, but passing an older level's test still counts for that level. */
function practice(phase: Phase, facts: RunFacts, before: LearnerRecord): Progress {
  const evidence: Evidence = { ...facts, record: before, runsAtLevel: 0 };
  const { runs: _, ...pass } = facts.pass;
  const requirements = requirementsFor(phase, facts.level, pass, [], evidence);
  let record = before;
  const older = facts.level < record.level && !facts.filling;
  if (older && requirements.every((r) => r.met) && !record.passed.includes(facts.level)) {
    record = { ...record, passed: [...record.passed, facts.level] };
  }
  return { record, requirements, outcome: 'keep going', tiedOff: [], carried: [] };
}

function tieOff(phase: Phase, facts: RunFacts, progress: Progress): Progress {
  const { record } = progress;
  const evidence: Evidence = { ...facts, record, runsAtLevel: 0 };
  const passedNow = !facts.filling && progress.requirements.every((r) => r.met);
  const tiedOff = record.loose.filter(
    (end) =>
      !progress.carried.includes(end) &&
      ((passedNow && end.fromLevel === facts.level) || settled(phase, facts.level, end, evidence)),
  );
  const loose = record.loose.filter((end) => !tiedOff.includes(end));
  return { ...progress, record: { ...record, loose }, tiedOff };
}

/** The last level passed, the practice total in, and nothing left that may not be left. */
function phaseEnd(phase: Phase, progress: Progress): Progress {
  const { record } = progress;
  if (!record.checkPassed || record.phaseDone) return progress;
  const check = phase.levels.length;
  const { total, sessions } = phase.levels[check - 1]?.pass ?? {};
  const evidence: Evidence = { record, lines: [], texts: [], runsAtLevel: 0 };
  const volume = read(phase, check, { total, sessions }, evidence);
  const open = record.loose.some((end) => !phase.mayLeaveUnfinished.includes(end.kind));
  if (open || volume.some((r) => !r.met)) return progress;
  return { ...progress, record: { ...record, phaseDone: true }, outcome: 'phase done' };
}

function award(phase: Phase, facts: RunFacts, progress: Progress): Progress {
  if (facts.filling) return progress;
  const { level } = facts;
  let { record } = progress;
  const before = record.stars[level] ?? 0;
  const movedOn = level < record.level || (isCheck(phase, level) && record.checkPassed);
  const share = runShare(facts.lines, phase.stars.judged);
  const fine = share.enough && share.clean >= phase.stars.fine;
  if (fine && !record.fine?.includes(level)) {
    record = { ...record, fine: [...(record.fine ?? []), level] };
  }
  if (movedOn) {
    let stars = Math.max(before, record.passed.includes(level) ? 2 : 1);
    if (stars >= 2 && record.fine?.includes(level)) stars = 3;
    record = { ...record, stars: { ...record.stars, [level]: stars } };
  }
  return { ...progress, record };
}

/** Everything a completed run changes, in order. */
export function conclude(phase: Phase, facts: RunFacts, before: LearnerRecord): Progress {
  const record = { ...before, runsThisSitting: before.runsThisSitting + 1 };
  const gated = starGate(phase, record) !== null;
  const ran = facts.mode === 'level' ? atLevel : practice;
  let progress = tieOff(phase, facts, ran(phase, facts, record));
  progress = phaseEnd(phase, award(phase, facts, progress));

  // While a level waits for stars, `failedRuns` counts the tries that gained none.
  let after = progress.record;
  if (gated) {
    const gained = (after.stars[facts.level] ?? 0) > (before.stars[facts.level] ?? 0);
    let failedRuns = facts.forStars && !gained ? after.failedRuns + 1 : after.failedRuns;
    if (starGate(phase, after) === null) failedRuns = 0;
    after = { ...after, failedRuns };
  }
  return { ...progress, record: after };
}
