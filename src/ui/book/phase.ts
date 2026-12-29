/** What the book needs to know about the phase, read from the level file so no level is named here. */

import type { Level } from '../../core/config/types.ts';
import { loadPhase } from '../../core/index.ts';
import type { Key } from '../../core/types.ts';

export const PHASE = loadPhase();

/** The first level that fits, counting from 1. The last level if none does. */
const levelWhere = (test: (level: Level) => boolean): number => {
  const at = PHASE.levels.findIndex(test);
  return at < 0 ? PHASE.levels.length : at + 1;
};

/** The level that brings a key in. Space is there from the start. */
export const introLevel = (key: Key): number =>
  key === ' ' ? 1 : levelWhere((l) => l.newKeys.includes(key));

/** The level where each skill is first asked for. */
export const SKILL_LEVEL = {
  even: levelWhere((l) => l.pass.even !== undefined),
  moves: levelWhere((l) => l.pass.moves === 'all'),
  mixups: levelWhere((l) => l.pass.pairs === 'own'),
  noticed: levelWhere((l) => l.pass.noticed === true),
  fade: levelWhere((l) => l.pass.fade !== undefined),
  pace: levelWhere((l) => l.pass.pace !== undefined),
  beat: levelWhere((l) => l.settings.beat !== null),
};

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
