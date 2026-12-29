/**
 * The end of a crossing, added up: a band for each line, the total, and how it stands against the
 * best on this isle. Only the first lines count towards a best, as for the marks, so a longer
 * crossing reaches no further. Every word here is true of the numbers beside it.
 */
import { counted, sum } from '../game/pull.ts';
import type { GameSave, PullSize } from '../game/types.ts';

export interface WovenLine {
  weave: number;
  /** How big its pull was. */
  size: PullSize;
}

export interface Reckoning {
  lines: readonly WovenLine[];
  /** How many of the first lines count towards a best. */
  counting: number;
  /** The whole crossing. */
  total: number;
  /** The lines that count. */
  counted: number;
  /** The best of those on this isle before, or null with none to compare. */
  previous: number | null;
  /** 'crossing': the best whole crossing here. 'start': the best counted lines only. */
  best: 'crossing' | 'start' | null;
}

/** `before` is the save as it was on setting out. */
export function reckon(
  lines: readonly WovenLine[],
  counting: number,
  isle: number,
  before: GameSave,
): Reckoning {
  const weaves = lines.map((line) => line.weave);
  const total = sum(weaves);
  const first = sum(counted(weaves, counting));
  const previous = before.isleCross?.[isle]?.[counting] ?? null;
  let best: Reckoning['best'] = null;
  if (previous !== null && first > previous) {
    best = total > (before.isleTotal?.[isle] ?? 0) ? 'crossing' : 'start';
  }
  return { lines, counting, total, counted: first, previous, best };
}

/** The line under the total. Empty when there is nothing to compare with. */
export function reckonNote({ lines, counting, counted, previous, best }: Reckoning): string {
  const number = (n: number) => n.toLocaleString('en-GB');
  if (best === 'crossing') return 'Best crossing here';
  if (previous === null) return '';
  const longer = lines.length > counting;
  const first = `First ${counting} lines: ${number(counted)}.`;
  if (best === 'start') {
    return longer ? `${first} Your best yet here` : `Your best first ${counting} lines here`;
  }
  return longer
    ? `${first} Your best first ${counting}: ${number(previous)}`
    : `Your best first ${counting} lines here: ${number(previous)}`;
}
