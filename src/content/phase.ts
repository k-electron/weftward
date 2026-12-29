/** Which isle does what, read from the level file so that no words or screens name a number. */
import type { Level } from '../core/config/types.ts';
import { loadPhase } from '../core/index.ts';
import type { Key } from '../core/types.ts';

export const PHASE = loadPhase();

/** The first level that fits, counting from 1. The last level if none does. */
export const levelWhere = (test: (level: Level) => boolean): number => {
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
  check: levelWhere((l) => l.opens === 'new session'),
};
