/**
 * Some levels open only at the start of a sitting, before anything has been typed in it. The engine
 * and the screens both ask here, so they can't disagree.
 */
import type { Phase } from '../config/types.ts';
import { openSitting } from '../learner/record.ts';
import type { LearnerRecord } from '../types.ts';

const HOUR = 3_600_000;

/** The record as it stands at `now`, with a new sitting opened if the old one has ended. */
export const sittingAt = (phase: Phase, record: LearnerRecord, now: number): LearnerRecord =>
  openSitting(record, now, phase.sittingGapHours * HOUR).record;

/** Nothing has been typed yet in this sitting. */
export function untouched(record: LearnerRecord): boolean {
  return Object.values(record.keys).every((key) => key.sittingFirst.length === 0);
}

/** True when the learner's own level has to wait for a new sitting. */
export function waitsForRest(phase: Phase, record: LearnerRecord, now: number): boolean {
  if (record.phaseDone || record.checkPassed) return false;
  if (phase.levels[record.level - 1]?.opens !== 'new session') return false;
  return !untouched(sittingAt(phase, record, now));
}
