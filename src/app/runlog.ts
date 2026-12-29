/** Boils a finished run down to the small record the Pattern Book keeps. */
import type { RunSummary } from '../core/types.ts';
import type { RunLog } from './profile.ts';

/** A miss counts as noticed when the learner got back within this many presses. */
const NOTICED_WITHIN = 2;

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const sorted = xs.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid] ?? 0;
  return Math.round(sorted.length % 2 ? hi : (hi + (sorted[mid - 1] ?? hi)) / 2);
}

export interface RunExtra {
  at: number;
  sitting: number;
  weave: number;
  dust: number;
}

export function toRunLog(summary: RunSummary, extra: RunExtra): RunLog {
  const keys: Record<string, { clean: number; missed: number; helped: number; ms: number[] }> = {};
  const swaps: Record<string, number> = {};
  let presses = 0;
  let skips = 0;
  let noticed = 0;
  let atOnce = 0;
  let misses = 0;
  let durationMs = 0;

  for (const line of summary.lines) {
    durationMs += line.duration;
    for (const swap of line.swaps) swaps[swap] = (swaps[swap] ?? 0) + 1;
    line.letters.forEach((letter, i) => {
      keys[letter.key] ??= { clean: 0, missed: 0, helped: 0, ms: [] };
      const k = keys[letter.key] as (typeof keys)[string];
      k[letter.verdict] += 1;
      presses += 1 + letter.tries;
      // The first letter of a line has no press before it to time from.
      if (letter.verdict === 'clean' && i > 0) k.ms.push(letter.ms);
      if (letter.verdict === 'missed') {
        misses += 1;
        if (letter.slip === 'skipped') skips += 1;
        if (letter.pressesLost <= NOTICED_WITHIN) noticed += 1;
        if (letter.pressesLost === 0) atOnce += 1;
      }
    });
  }

  return {
    ...extra,
    level: summary.level,
    mode: summary.mode,
    outcome: summary.outcome,
    clean: summary.clean,
    wpm: summary.wpm,
    presses,
    durationMs,
    keys: Object.fromEntries(
      Object.entries(keys).map(([key, k]) => [key, [k.clean, k.missed, k.helped, median(k.ms)]]),
    ),
    swaps,
    skips,
    noticed: [noticed, misses],
    atOnce,
    requirements: summary.requirements.map(({ id, label, met }) => ({ id, label, met })),
  };
}
