/**
 * How big a pull is, and where the thread's marks go. Both are set from the player's own past, so
 * a good line feels good on any isle and with any charms.
 */
import type { Marks, PullSize } from './types.ts';

/** `best` is the player's best line here so far; 0 where there is nothing to compare with. */
export function pullSize(weave: number, best: number): PullSize {
  if (best <= 0) return 'good';
  if (weave > best) return 'best';
  if (weave >= best * 0.85) return 'near';
  return weave >= best * 0.5 ? 'good' : 'small';
}

/** Shares of the best-ever Weave a line: comfortable, usual, and the third just past the best. */
const SHARES = [0.55, 0.8, 1];
/** Dust for passing each mark. */
export const MARK_DUST: readonly number[] = [3, 4, 6];

/** `rate` is the best Weave a line so far; `lines` the fewest this crossing can take. */
export function marksFor(rate: number, lines: number): Marks {
  const whole = rate * lines;
  return {
    at: SHARES.map((share, i) => Math.round(whole * share) + (i === SHARES.length - 1 ? 1 : 0)),
    filled: 0,
    passed: 0,
  };
}

/**
 * The Weave the marks go by: the best lines of the crossing, as many as its fewest. So it only
 * grows, a crossing that ends early loses nothing, and a long one is no easier.
 */
export function filledBy(lineWeaves: readonly number[], lines: number): number {
  return [...lineWeaves]
    .sort((a, b) => b - a)
    .slice(0, lines)
    .reduce((sum, weave) => sum + weave, 0);
}
