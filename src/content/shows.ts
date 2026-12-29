/** Which ideas the screens speak of yet, so that a newcomer meets them one at a time. */
import type { Phase } from '../core/config/types.ts';
import type { LearnerRecord } from '../core/types.ts';
import { homeIsles } from './isles.ts';

/** `crossings` is how many have been finished: charms go by that, whatever the isle. */
export function shows(phase: Phase, record: LearnerRecord, crossings = 0) {
  const firstGate = phase.levels.findIndex((l) => l.needsStars > 0) + 1;
  return {
    /** Dust and the Market: once there is an isle home. */
    market: homeIsles(record).length > 0,
    /** Bobbin's tips. He speaks to a learner who is stuck from the start. */
    advisor: record.level >= phase.showsFrom.advisor,
    story: record.level >= phase.showsFrom.story,
    /** The three Weave marks on the thread. */
    marks: record.level >= phase.showsFrom.marks,
    book: record.level >= phase.showsFrom.book,
    /** Charm lore, rarity and the finer points of knots. */
    flavour: record.level >= phase.showsFrom.flavour,
    charms: crossings >= phase.showsFrom.charms,
    /** From the isle before the first star gate. */
    stars: record.level >= firstGate - 1,
    /** The long practice count. */
    total: record.level >= phase.showsFrom.total,
  };
}
