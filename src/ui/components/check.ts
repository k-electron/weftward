/** The level that opens only at the start of a sitting: where it stands, in plain words. */
import { clock } from '../../app/clock.ts';
import { isleFor } from '../../content/isles.ts';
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

export const spoilWords = `${spoils}, ${rest}.`;
