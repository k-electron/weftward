/** Where a crossing can go from here: star gates and the isle that waits for a rest. */
import { clock } from '../../app/clock.ts';
import { audio, go } from '../../app/store.ts';
import { isleToRaise, waitsForRest as restNeeded, starGate } from '../../core/index.ts';
import type { LearnerRecord, StarGate } from '../../core/types.ts';
import { PHASE } from '../book/phase.ts';

/** True when the level the learner is on only opens at the start of a new sitting. */
export const waitsForRest = (record: LearnerRecord, now = clock.now()): boolean =>
  restNeeded(PHASE, record, now);

export const gateFor = (record: LearnerRecord): StarGate | null => starGate(PHASE, record);

/** Whether playing the current level for real is possible right now. */
const canAdvance = (record: LearnerRecord): boolean =>
  !record.phaseDone && !gateFor(record) && !waitsForRest(record);

/**
 * Sets out. The current level counts; any other isle picked is practice. While a star gate is shut
 * the offered isle is the engine's to choose, so the try counts and the offer can move on.
 */
export function setOut(record: LearnerRecord, level: number): void {
  audio.value?.ui('choose');
  const planned = gateFor(record)
    ? level === isleToRaise(PHASE, record)
    : level === record.level && canAdvance(record);
  go(planned ? { name: 'crossing' } : { name: 'crossing', practiceLevel: level });
}
