/** Where a crossing can go from here: star gates and the isle that waits for a rest. */
import { clock } from '../../app/clock.ts';
import { audio, go } from '../../app/store.ts';
import { waitsForRest as restNeeded, starGate, startRun } from '../../core/index.ts';
import type { LearnerRecord, StarGate } from '../../core/types.ts';
import { PHASE } from '../book/phase.ts';

/** True when the level the learner is on only opens at the start of a new sitting. */
export const waitsForRest = (record: LearnerRecord, now = clock.now()): boolean =>
  restNeeded(PHASE, record, now);

export const gateFor = (record: LearnerRecord): StarGate | null => starGate(PHASE, record);

/** The isle the engine would play next: the learner's own, or another while that one has to wait. */
export const offeredIsle = (record: LearnerRecord, now = clock.now()): number =>
  startRun(PHASE, { record, now, seed: 1 }).level;

/**
 * Sets out. The offered isle is left to the engine, so it counts for what the engine chose it for
 * (at a shut gate, the offer can then move on). Any other isle is practice picked by hand.
 */
export function setOut(record: LearnerRecord, level: number): void {
  audio.value?.ui('choose');
  go(
    level === offeredIsle(record)
      ? { name: 'crossing' }
      : { name: 'crossing', practiceLevel: level },
  );
}
