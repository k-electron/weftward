/** Where a crossing can go from here: star gates and the isle that waits for a rest. */
import { clock } from '../../app/clock.ts';
import { audio, go } from '../../app/store.ts';
import { starGate } from '../../core/index.ts';
import type { LearnerRecord, StarGate } from '../../core/types.ts';
import { PHASE } from '../book/phase.ts';

const HOUR = 3_600_000;

/** True when the level the learner is on only opens at the start of a new sitting. */
export function waitsForRest(record: LearnerRecord, now = clock.now()): boolean {
  if (record.phaseDone || record.checkPassed) return false;
  if (PHASE.levels[record.level - 1]?.opens !== 'new session') return false;
  return record.runsThisSitting > 0 && now - record.lastPressAt < PHASE.sittingGapHours * HOUR;
}

export const gateFor = (record: LearnerRecord): StarGate | null => starGate(PHASE, record);

/** Whether playing the current level for real is possible right now. */
export const canAdvance = (record: LearnerRecord): boolean =>
  !record.phaseDone && !gateFor(record) && !waitsForRest(record);

/** Sets out. The current level counts; every other one is practice. */
export function setOut(record: LearnerRecord, level: number): void {
  audio.value?.ui('choose');
  go(
    level === record.level && canAdvance(record)
      ? { name: 'crossing' }
      : { name: 'crossing', practiceLevel: level },
  );
}
