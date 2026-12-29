/** What the rest of the app may ask of the sound. Implemented by `createAudio` in ./audio.ts. */
import type { Settings } from '../app/profile.ts';
import type { GameEvent } from '../game/types.ts';

/**
 * How the pull reads out its sum, in seconds: each held charm has a beat, then the Weave lands. The
 * screen and the sound both go by these.
 */
export const SUM_LEAD = 0.1;
export const SUM_STEP = 0.16;
/** No sooner than the comb beats home. */
export const slamAt = (charms: number): number => Math.max(0.42, SUM_LEAD + SUM_STEP * charms);

/** How long the reckoning at a crossing's end lasts, unless a key cuts it short. */
export const RECKON_MS = 2400;
/** Seconds into it: when line `i` of `lines` drops in, and when the total lands after them all. */
export function reckonAt(lines: number): { line: (i: number) => number; total: number } {
  const step = Math.min(0.13, 1 / lines);
  return { line: (i) => 0.08 + step * i, total: 0.2 + step * lines };
}

/** 'finale' is the swell under the end of Phase 1, timed to FINALE_MS. */
export type UiSound = 'move' | 'choose' | 'back' | 'buy' | 'deny' | 'page' | 'finale' | 'early';

export interface AudioApi {
  /** Call from the first key press or click: browsers keep audio locked until then. */
  unlock(): void;
  configure(settings: Settings): void;
  /** `missSound` false = the level teaches with misses silent (from level 8). */
  handle(events: readonly GameEvent[], opts: { missSound: boolean }): void;
  ui(sound: UiSound): void;
  /** A note for each of the crossing's lines, rising, and a chord as the total lands. */
  reckon(lines: number, best: boolean): void;
  music(scene: 'title' | 'homerow' | 'crossing' | 'quiet'): void;
  /** Soft beat to follow, in words a minute, or null for none. */
  beat(wpm: number | null): void;
  destroy(): void;
}
