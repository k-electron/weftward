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

/** 'finale' is the swell under the end of Phase 1, timed to FINALE_MS. */
export type UiSound = 'move' | 'choose' | 'back' | 'buy' | 'deny' | 'page' | 'finale' | 'early';

export interface AudioApi {
  /** Call from the first key press or click: browsers keep audio locked until then. */
  unlock(): void;
  configure(settings: Settings): void;
  /** `missSound` false = the level teaches with misses silent (from level 8). */
  handle(events: readonly GameEvent[], opts: { missSound: boolean }): void;
  ui(sound: UiSound): void;
  music(scene: 'title' | 'homerow' | 'crossing' | 'quiet'): void;
  /** Soft beat to follow, in words a minute, or null for none. */
  beat(wpm: number | null): void;
  destroy(): void;
}
