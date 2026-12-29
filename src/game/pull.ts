/**
 * How big a pull is, and where the thread's marks go. Both are set from the player's own past, so
 * a good line feels good on any isle and with any charms.
 */
import type { ByHeld, Marks, PullSize } from './types.ts';

/** Shares of the bar a line has to reach to be good, and to be near the best. */
const GOOD = 0.45;
const NEAR = 0.98;

/** The most times one crossing says "New best!". */
export const BESTS_A_CROSSING = 2;

/**
 * `worth` is the line's own Weave, woven again as if Tension had started at 1, so that late lines
 * aren't always big. `bar` is the best such line holding as many charms (0 with nothing to compare).
 */
export function pullSize(worth: number, bar: number): Exclude<PullSize, 'best'> {
  if (bar <= 0) return 'good';
  if (worth >= bar * NEAR) return 'near';
  return worth >= bar * GOOD ? 'good' : 'small';
}

/**
 * "New best!" is said of the number on screen, so it goes by that: `weave` against `top`, the most
 * any line has shown before this one (0 with none), and `said` new bests so far this crossing.
 */
export const isNewBest = (weave: number, top: number, said: number): boolean =>
  top > 0 && weave > top && said < BESTS_A_CROSSING;

/**
 * The number for `held` charms on this isle, else for fewer, else on an earlier isle. 0 with none.
 */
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

/** `rate` is the best Weave a line with as many charms; `lines` the fewest the crossing can take. */
export function marksFor(rate: number, lines: number): Marks {
  const whole = rate * lines;
  return {
    at: SHARES.map((share, i) => Math.round(whole * share) + (i === SHARES.length - 1 ? 1 : 0)),
    filled: 0,
    passed: 0,
  };
}

/**
 * The lines of a crossing that marks and stored bests count: the first ones, as many as its fewest.
 * So a longer crossing pays no more.
 */
export function counted(lineWeaves: readonly number[], lines: number): number[] {
  return lines > 0 ? lineWeaves.slice(0, lines) : [...lineWeaves];
}

export const sum = (list: readonly number[]): number => list.reduce((n, x) => n + x, 0);
