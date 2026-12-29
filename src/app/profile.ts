/** Everything that is saved, in one versioned document. */
import type { LearnerRecord, Requirement, RunSummary } from '../core/types.ts';
import type { GameSave } from '../game/types.ts';

export const PROFILE_VERSION = 2;

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  /** 0..1 camera shake strength. */
  shake: number;
  reduceMotion: boolean;
  reduceFlash: boolean;
  /** Typing line size multiplier: 0.85 .. 1.4. */
  textSize: number;
  highContrast: boolean;
  quality: 'auto' | 'low' | 'high';
  /** The tick on the level that has one. On unless switched off. */
  softBeat?: boolean;
}

/** One finished run, kept forever for the Pattern Book. Small on purpose. */
export interface RunLog {
  at: number;
  sitting: number;
  /** The isle the crossing was about. */
  level: number;
  mode: RunSummary['mode'];
  outcome: RunSummary['outcome'];
  clean: number;
  wpm: number;
  presses: number;
  durationMs: number;
  weave: number;
  dust: number;
  /** Per key: [clean, missed, helped, median ms of clean presses]. */
  keys: Record<string, [number, number, number, number]>;
  /** "asked/hit" -> count. */
  swaps: Record<string, number>;
  skips: number;
  /** Misses noticed within two presses, and all misses. */
  noticed: [number, number];
  /** Of those, the ones caught before anything else was typed. Missing on old logs. */
  atOnce?: number;
  requirements: Pick<Requirement, 'id' | 'label' | 'met'>[];
}

export interface Profile {
  version: number;
  createdAt: number;
  onboarded: boolean;
  /** A crossing is under way. Still set on opening the game, it was cut short. */
  midCrossing?: boolean;
  learner: LearnerRecord;
  game: GameSave;
  settings: Settings;
  runs: RunLog[];
}
