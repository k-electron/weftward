/** How a line is split up on screen: into phrases, and into two rows when it is too long. */
import type { LinePart } from '../../core/types.ts';

/** The first and last letter of the part being typed, for text that comes a phrase at a time. */
export function phraseAt(parts: readonly LinePart[], cursor: number) {
  let next = 0;
  let start = 0;
  let end = 0;
  for (const part of parts) {
    if (next > cursor) break;
    start = next;
    end = start + part.text.length - 1;
    next = end + 2;
  }
  return { start, end };
}

/**
 * The space to end the first of two rows on: the one that leaves them closest in length. Between
 * parts if there is such a place, else between words. Null if the line is all one group.
 */
export function wrapAt(text: string, parts: readonly LinePart[]): number | null {
  let end = -1;
  const seams = parts.slice(0, -1).map((part) => {
    end += part.text.length + 1;
    return end;
  });
  const spaces = seams.length ? seams : [...text].flatMap((c, i) => (c === ' ' ? [i] : []));
  const longest = (at: number) => Math.max(at + 1, text.length - at - 1);
  return spaces.length ? spaces.reduce((a, b) => (longest(b) < longest(a) ? b : a)) : null;
}
