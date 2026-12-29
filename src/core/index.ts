/** The teaching core's front door for the app and the screens. */
import { parsePhase } from './config/parse.ts';
import text from './config/phase1.yaml?raw';
import type { Phase } from './config/types.ts';

let phase: Phase | undefined;

/** Phase 1, read once. Node scripts read the file themselves and call `parsePhase`. */
export function loadPhase(): Phase {
  phase ??= parsePhase(text);
  return phase;
}

export { ConfigError, parsePhase } from './config/parse.ts';
export type { Level, PassRules, Phase, PhaseSettings, Settings } from './config/types.ts';
export { metKeys } from './engine/order.ts';
export { waitsForRest } from './engine/rest.ts';
export { type EngineOptions, startRun } from './engine/run.ts';
export { isleToRaise, starGate, starsBelow } from './engine/stars.ts';
export { byWeakness, confusedPairs, keyState, newRecord, weakKeys } from './learner/record.ts';
export type * from './types.ts';
