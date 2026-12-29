/** Sits a made-up learner in front of real runs, over as many visits as it takes. */
import type { Phase } from '../config/types.ts';
import { startRun } from '../engine/run.ts';
import { newRecord } from '../learner/record.ts';
import type { LearnerRecord, RunSummary } from '../types.ts';
import { createTypist, type Kind, type Typist } from './learner.ts';

const DAY = 86_400_000;
const MINUTE = 60_000;
/** A visit is about half an hour: a few crossings. */
export const RUNS_A_SITTING = 6;

export function playRun(
  phase: Phase,
  record: LearnerRecord,
  typist: Typist,
  now: number,
  seed: number,
  practiceLevel?: number,
): { record: LearnerRecord; summary: RunSummary; whys: string[][] } {
  const run = startRun(phase, { record, now, seed, practiceLevel });
  const whys: string[][] = [];
  for (let plan = run.nextLine(); plan; plan = run.nextLine()) {
    whys.push(plan.why);
    typist.type(run, plan);
  }
  return { ...run.finish(), whys };
}

export interface Journey {
  done: boolean;
  runs: number;
  presses: number;
  sittings: number;
  /** Runs played to raise stars because the next level was waiting for them. */
  gateRuns: number;
  record: LearnerRecord;
  summaries: RunSummary[];
}

/** Plays until the phase is done or `maxRuns` runs have gone by. */
export function playPhase(phase: Phase, kind: Kind, seed: number, maxRuns = 30): Journey {
  const typist = createTypist(kind, seed);
  let record = newRecord();
  let now = Date.UTC(2027, 0, 1);
  let gateRuns = 0;
  const summaries: RunSummary[] = [];
  while (!record.phaseDone && summaries.length < maxRuns) {
    const next = summaries.length % RUNS_A_SITTING === 0 ? DAY : 6 * MINUTE;
    now += next;
    const waiting = summaries.at(-1)?.gate;
    const played = playRun(phase, record, typist, now, seed * 1000 + summaries.length);
    if (waiting) gateRuns++;
    record = played.record;
    summaries.push(played.summary);
  }
  return {
    done: record.phaseDone,
    runs: summaries.length,
    presses: typist.presses,
    sittings: record.sitting,
    gateRuns,
    record,
    summaries,
  };
}
