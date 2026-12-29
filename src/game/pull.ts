/**
 * How big a pull is, and where the thread's marks go. Both are set from the player's own past, so
 * a good line feels good on any isle and with any charms.
 */
import type { ByHeld, Marks, PullSize } from './types.ts';

/** Shares of the bar a line has to reach to be good, and to be near the best. */
const GOOD = 0.45;
const NEAR = 0.98;

/**
 * `record` is the best line on this isle outright: only beating it is a new best. `bar` is the best
 * made holding as many charms as now, which is what a line can fairly be judged against. 0 where
 * there is nothing to compare with.
 */
export function pullSize(weave: number, record: number, bar: number): PullSize {
  if (record > 0 && weave > record) return 'best';
  if (bar <= 0) return 'good';
  if (weave >= bar * NEAR) return 'near';
  return weave >= bar * GOOD ? 'good' : 'small';
}

/** The best line with `held` charms on this isle, else with fewer, else on an earlier one. */
export function barFor(lines: ByHeld, isle: number, held: number): number {
  for (let at = isle; at > 0; at--) {
    for (let n = held; n >= 0; n--) {
      const found = lines[at]?.[n];
      if (found) return found;
    }
  }
  return 0;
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
