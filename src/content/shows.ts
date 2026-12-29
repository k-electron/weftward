/** Which ideas the screens speak of yet, so that a newcomer meets them one at a time. */
import type { Phase } from '../core/config/types.ts';
import type { LearnerRecord } from '../core/types.ts';
import { homeIsles } from './isles.ts';

export function shows(phase: Phase, record: LearnerRecord) {
  const firstGate = phase.levels.findIndex((l) => l.needsStars > 0) + 1;
  return {
    /** Dust and the Market: once there is an isle home. */
    market: homeIsles(record).length > 0,
    /** Bobbin's tips. He speaks to a learner who is stuck from the start. */
    advisor: record.level >= phase.showsFrom.advisor,
    story: record.level >= phase.showsFrom.story,
    /** The three Weave marks on the thread. */
    marks: record.level >= phase.showsFrom.marks,
    /** The Pattern Book's pages past the one about keys. */
    bookPages: record.level >= phase.showsFrom.book,
    /** Charm lore, rarity and the finer points of knots. */
    flavour: record.level >= phase.showsFrom.flavour,
    charms: record.level >= phase.showsFrom.charms,
    /** From the isle before the first star gate. */
    stars: record.level >= firstGate - 1,
    /** The long practice count: only once it is what stands before the end. */
    total: record.checkPassed || record.level >= phase.levels.length,
  };
}

/** The Pattern Book opens to someone who has finished a few crossings. */
export const bookOpen = (phase: Phase, crossings: number): boolean => crossings >= phase.bookAfter;
