/** Picks how sharp to draw. 'auto' only ever steps down, so it cannot flicker back and forth. */
import type { Settings } from '../app/profile.ts';

export interface Governor {
  /** Device pixel ratio to draw at now. */
  resolution(devicePixelRatio: number): number;
  /** Feed one frame time in ms. True when the resolution should change. */
  sample(ms: number): boolean;
}

const CAPS = [2, 1.5, 1, 0.75];
const WINDOW = 90;
const TOO_SLOW_MS = 21;

export function governor(quality: Settings['quality']): Governor {
  let step = quality === 'low' ? 2 : 0;
  let total = 0;
  let count = 0;
  return {
    resolution: (dpr) => Math.min(dpr || 1, CAPS[step] as number),
    sample(ms) {
      // A hidden tab or a debugger pause is not a slow GPU.
      if (quality !== 'auto' || ms > 250) return false;
      total += ms;
      if (++count < WINDOW) return false;
      const slow = total / count > TOO_SLOW_MS && step < CAPS.length - 1;
      total = 0;
      count = 0;
      if (slow) step++;
      return slow;
    },
  };
}
