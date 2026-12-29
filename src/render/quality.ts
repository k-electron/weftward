/**
 * Picks how sharp to draw. 'auto' steps down when frames run late and tries a step back up after a
 * long smooth spell, waiting four times longer after each try that fails, so it cannot flicker.
 */
import type { Settings } from '../app/profile.ts';

export interface Governor {
  /** Pixel ratio to draw at now. */
  resolution(): number;
  /** Feed one frame time in ms. True when the resolution should change. */
  sample(ms: number): boolean;
  /** Forget the frames gathered so far, after something that says nothing about the machine. */
  rest(): void;
}

const WINDOW = 90;
const TOO_SLOW_MS = 21;
const SMOOTH_MS = 18;
/** Smooth windows before the first try at a sharper picture. */
const PATIENCE = 8;

export function governor(quality: Settings['quality'], devicePixelRatio: number): Governor {
  const dpr = devicePixelRatio || 1;
  const ladder =
    quality === 'low'
      ? [Math.min(dpr, 1) * 0.75]
      : [...new Set([2, 1.5, 1, 0.75].map((cap) => Math.min(dpr, cap)))];
  let step = 0;
  let total = 0;
  let count = 0;
  let smooth = 0;
  let patience = PATIENCE;
  let trying = false;
  /** Where the current run of steps down began, and how slow it was there. */
  let from: { step: number; ms: number } | null = null;
  let settled = quality !== 'auto';

  const rest = () => {
    total = 0;
    count = 0;
  };

  return {
    resolution: () => ladder[step] as number,
    rest,
    sample(ms) {
      // A hidden tab or a debugger pause is not a slow GPU.
      if (settled || ms > 250) return false;
      total += ms;
      if (++count < WINDOW) return false;
      const mean = total / count;
      rest();

      if (mean > TOO_SLOW_MS) {
        smooth = 0;
        if (trying) {
          trying = false;
          patience *= 4;
          step++;
          return true;
        }
        const last = step === ladder.length - 1;
        // Far fewer pixels and no faster: something else sets the pace, such as a 30 Hz screen.
        if (from && mean > from.ms * 0.9 && (last || step - from.step >= 2)) {
          step = from.step;
          settled = true;
          return true;
        }
        if (last) return false;
        from ??= { step, ms: mean };
        step++;
        return true;
      }

      trying = false;
      from = null;
      smooth = mean < SMOOTH_MS ? smooth + 1 : 0;
      if (step === 0 || smooth < patience) return false;
      smooth = 0;
      trying = true;
      step--;
      return true;
    },
  };
}
