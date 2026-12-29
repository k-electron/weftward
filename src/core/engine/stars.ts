/**
 * Stars come from typing alone: one for moving on, two for passing the test, three for passing it
 * and one very clean crossing there. Some levels open at a total from the levels below.
 */
import type { Phase } from '../config/types.ts';
import type { LearnerRecord, StarGate } from '../types.ts';

export function starsBelow(record: LearnerRecord, level: number): number {
  let sum = 0;
  for (let n = 1; n < level; n++) sum += record.stars[n] ?? 0;
  return sum;
}

/** The gate the learner is waiting at, or null when their level is open. */
export function starGate(phase: Phase, record: LearnerRecord): StarGate | null {
  const need = phase.levels[record.level - 1]?.needsStars ?? 0;
  const have = starsBelow(record, record.level);
  return record.checkPassed || have >= need ? null : { level: record.level, have, need };
}

/**
 * The best level to replay for stars: fewest first, then one with loose ends. After two tries at a
 * gate with nothing gained it offers the next, so a test someone can't pass yet never holds them.
 */
export function isleToRaise(phase: Phase, record: LearnerRecord): number {
  const owes = (level: number) => record.loose.some((end) => end.fromLevel === level);
  const stars = (level: number) => record.stars[level] ?? 0;
  const below = phase.levels
    .slice(0, record.level - 1)
    .map((_, i) => i + 1)
    .filter((level) => stars(level) < 3)
    .sort((a, b) => stars(a) - stars(b) || Number(owes(b)) - Number(owes(a)) || a - b);
  const turn = Math.floor(record.failedRuns / 2);
  return below[turn % below.length] ?? Math.max(1, record.level - 1);
}
