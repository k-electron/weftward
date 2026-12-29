/** Where a crossing can go from here: star gates and the isle that waits for a rest. */
import { clock } from '../../app/clock.ts';
import { audio, go, updateProfile } from '../../app/store.ts';
import { waitsForRest as restNeeded, starGate, startRun } from '../../core/index.ts';
import type { Key, LearnerRecord, StarGate } from '../../core/types.ts';
import { PHASE } from '../book/phase.ts';

/** True when the level the learner is on only opens at the start of a new sitting. */
export const waitsForRest = (record: LearnerRecord, now = clock.now()): boolean =>
  restNeeded(PHASE, record, now);

/** Remembers that a card or line said once has been said. */
export const noteSeen = (id: string): void =>
  updateProfile((now) => ({ ...now, game: { ...now.game, tips: [...now.game.tips, id] } }));

export const gateFor = (record: LearnerRecord): StarGate | null => starGate(PHASE, record);

/** The next star gate still ahead. One already reached and open is not ahead any more. */
export function gateAhead(record: LearnerRecord): StarGate | null {
  let have = 0;
  for (const [at, { needsStars: need }] of PHASE.levels.entries()) {
    const level = at + 1;
    const open = level <= record.level && have >= need;
    if (need > 0 && !open && !record.passed.includes(level)) return { level, need, have };
    have += record.stars[level] ?? 0;
  }
  return null;
}

/** An isle mended with every knot undone is worth this many. */
const USUAL_STARS = 2;

/**
 * A gate is worth a line when it is the next isle, or when the stars won so far, with the usual
 * number from each isle still before it, would fall short.
 */
export const gateShows = (record: LearnerRecord, gate: StarGate): boolean =>
  record.level >= gate.level - 1 ||
  gate.have + USUAL_STARS * (gate.level - record.level) < gate.need;

/** The isle the engine would play next: the learner's own, or another while that one has to wait. */
export const offeredIsle = (record: LearnerRecord, now = clock.now()): number =>
  startRun(PHASE, { record, now, seed: 1 }).isle;

/** The learner's own isle, while a star gate or the wait for a rest keeps it closed. */
export const isShut = (record: LearnerRecord, level: number, now = clock.now()): boolean =>
  level === record.level && (gateFor(record) !== null || waitsForRest(record, now));

/** Where to practise for `level`: there, or at the isle on offer while that one is shut. */
export const openIsle = (record: LearnerRecord, level: number, now = clock.now()): number =>
  isShut(record, level, now) ? offeredIsle(record, now) : level;

/**
 * Sets out. The offered isle is left to the engine, so it counts for what the engine chose it for
 * (at a shut gate, the offer can then move on). Any other isle is practice picked by hand.
 */
export function setOut(record: LearnerRecord, level: number, focus?: readonly Key[]): void {
  audio.value?.ui('choose');
  go({
    name: 'crossing',
    ...(level === offeredIsle(record) ? {} : { practiceLevel: level }),
    ...(focus?.length ? { focus } : {}),
  });
}
