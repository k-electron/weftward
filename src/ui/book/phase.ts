/** What the book needs to know about the phase, read from the level file so no level is named here. */

import { PHASE } from '../../content/phase.ts';

export { introLevel, PHASE, SKILL_LEVEL } from '../../content/phase.ts';

export const BARS = {
  solid: PHASE.bars.solid,
  settling: PHASE.bars.settling,
  slipped: PHASE.bars.slipped,
  of: PHASE.bars.of,
  total: PHASE.total.presses,
  /** Sittings the whole phase asks for at least. */
  sittings: PHASE.levels.at(-1)?.pass.sessions ?? 1,
  /** Moves, mix-ups and noticing are judged on their last ten and pass at eight. */
  skillOf: 10,
  skillPass: 8,
};
