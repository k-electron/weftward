/**
 * The two things only a rest brings nearer: the level that opens at the start of a sitting, and,
 * once it is passed, the visits the phase still asks for. Where each stands, in plain words.
 */
import { clock } from '../../app/clock.ts';
import { isleFor } from '../../content/isles.ts';
import { startRun } from '../../core/index.ts';
import type { LearnerRecord } from '../../core/types.ts';
import { PHASE } from '../book/phase.ts';
import { gateFor, waitsForRest } from './play.ts';

const HOUR = 3_600_000;

export interface Check {
  isle: string;
  /** Nothing has been typed yet this sitting, so it can be taken now. */
  open: boolean;
  /** When it opens if nothing more is typed, epoch ms. Only meaningful while closed. */
  opensAt: number;
}

/** The learner's own level is one that waits for a new sitting, and it is still to be passed. */
export const atCheck = (record: LearnerRecord): boolean =>
  PHASE.levels[record.level - 1]?.opens === 'new session' &&
  !record.checkPassed &&
  !record.phaseDone;

/** Null unless the check is what's next and only the rest stands in its way, or nothing does. */
export function checkAhead(record: LearnerRecord, now = clock.now()): Check | null {
  if (!atCheck(record) || gateFor(record)) return null;
  return {
    isle: isleFor(record.level)?.name ?? 'The last isle',
    open: !waitsForRest(record, now),
    opensAt: record.lastPressAt + PHASE.sittingGapHours * HOUR,
  };
}

/** Null unless the check is passed and no press is owed: only a visit after a rest can finish. */
export function visitAhead(record: LearnerRecord, now = clock.now()): Check | null {
  if (!record.checkPassed || record.phaseDone) return null;
  // Read as of the last press, so that a rest since then doesn't count as a visit already made.
  const run = startRun(PHASE, { record, now: record.lastPressAt, seed: 1 });
  const owed = run.requirements().filter((r) => !r.met);
  if (owed.some((r) => r.kind !== 'sessions')) return null;
  const opensAt = record.lastPressAt + PHASE.sittingGapHours * HOUR;
  return {
    isle: isleFor(PHASE.levels.length)?.name ?? 'The last isle',
    // Nothing owed at all means the visit is under way, and a crossing left to finish.
    open: owed.length === 0 || now >= opensAt,
    opensAt,
  };
}

/** "18:40 today". */
export function whenWords(at: number, now: number): string {
  const time = new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const today = new Date(at).toDateString() === new Date(now).toDateString();
  return `${time} ${today ? 'today' : 'tomorrow'}`;
}

const rest = `after at least ${PHASE.sittingGapHours} hours without playing`;
const spoils = 'Any practice first, even a warm-up, moves it to your next visit';

export function checkWords(check: Check, now = clock.now()): string {
  if (check.open) return `${check.isle}’s check is open now, with no help. ${spoils}.`;
  return `${check.isle}’s check opens at ${whenWords(check.opensAt, now)}, after ${PHASE.sittingGapHours} hours without playing. Practice today can’t pass it, and even a warm-up moves it later.`;
}

export function visitWords(visit: Check, now = clock.now()): string {
  if (visit.open) return 'Every key has its presses. One crossing now finishes Phase 1.';
  return `Every key has its presses. Phase 1 finishes on another visit: come back at ${whenWords(visit.opensAt, now)}, after ${PHASE.sittingGapHours} hours without playing. Even a warm-up moves that later.`;
}

export const spoilWords = `${spoils}, ${rest}.`;
