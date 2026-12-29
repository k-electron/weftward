/** The plain numbers read off a line or a run. */
import { KEYS, OFF_HOME } from '../layout.ts';
import type { LetterVerdict, LineScore } from '../types.ts';

export function isOffHome(key: string, text: string): boolean {
  return OFF_HOME.includes(key) && !text.includes(key);
}

export function cleanShare(letters: readonly LetterVerdict[]): { clean: number; judged: number } {
  let clean = 0;
  let judged = 0;
  for (const l of letters) {
    if (l.verdict === 'helped') continue;
    judged++;
    if (l.verdict === 'clean') clean++;
  }
  return { clean: judged === 0 ? 1 : clean / judged, judged };
}

/** Confusions between two letter keys, "asked/hit". Space is never part of a mix-up. */
export function swapsIn(letters: readonly LetterVerdict[]): string[] {
  const swaps: string[] = [];
  for (const { key, hit } of letters) {
    if (hit && isMixable(key) && isMixable(hit)) swaps.push(`${key}/${hit}`);
  }
  return swaps;
}

export function isMixable(key: string): boolean {
  return key !== ' ' && key in KEYS;
}

export function wordsPerMinute(characters: number, ms: number): number {
  return ms > 0 ? characters / 5 / (ms / 60_000) : 0;
}

export function runClean(lines: readonly LineScore[]): { clean: number; judged: number } {
  return cleanShare(lines.flatMap((line) => line.letters));
}
