/** Chooses the sayable text (bits of words, made-up and real ones, phrases) for keys still owing presses. */
import type { Rng } from '../rng.ts';
import type { Key, LineOrder, LinePart, ReadKind } from '../types.ts';
import { confused, presses, steps } from './goal.ts';
import { NONSENSE, PHRASES, PIECES, WORDS } from './lexicon.ts';

interface Entry {
  text: string;
  kind: ReadKind;
  letters: Key[];
  longest: number;
}

const ENTRIES: readonly Entry[] = (
  [
    ['piece', PIECES],
    ['nonsense', NONSENSE],
    ['word', WORDS],
    ['phrase', PHRASES],
  ] as const
).flatMap(([kind, list]) =>
  list.map((text) => ({
    text,
    kind,
    letters: [...text.replaceAll(' ', '')],
    longest: Math.max(...text.split(' ').map((w) => w.length)),
  })),
);

/** How often a semicolon closes each kind, while the line still owes some. */
const SEMICOLON: Record<ReadKind, number> = { piece: 0.4, nonsense: 0.5, word: 0.5, phrase: 0.8 };

function usable(order: LineOrder, e: Entry): boolean {
  const allowed = e.kind === 'word' || e.kind === 'phrase' ? order.wordKeys : order.keys;
  return (
    e.longest <= order.longest &&
    e.letters.every((k) => order.keys.includes(k) && allowed.includes(k))
  );
}

/**
 * Adds readable parts until about `wanted` presses are readable or nothing more fits.
 * Takes what it uses out of `left`; a key may go `slack` presses past its budget.
 */
export function pickReadable(
  rng: Rng,
  order: LineOrder,
  left: Record<Key, number>,
  wanted: number,
  slack: number,
): LinePart[] {
  const pool = ENTRIES.filter((e) => usable(order, e));
  const kinds = Object.keys(order.kinds).length ? order.kinds : { piece: 1, nonsense: 1, word: 1 };
  const weightSum = Object.values(kinds).reduce((a, b) => a + b, 0);
  const byKind: Partial<Record<ReadKind, number>> = {};
  const parts: LinePart[] = [];
  const used = new Set<string>();
  let room = order.size;
  let got = 0;

  const overshoot = (e: Entry) => {
    const need: Record<Key, number> = {};
    for (const k of e.letters) need[k] = (need[k] ?? 0) + 1;
    return Object.entries(need).map(([k, n]) => Math.max(0, n - Math.max(0, left[k] ?? 0)));
  };

  while (got < wanted) {
    const open = pool.filter((e) => {
      const after = room - e.letters.length;
      // One lone press left over cannot make a group.
      return (
        !used.has(e.text) &&
        after >= 0 &&
        after !== 1 &&
        e.letters.length <= wanted - got + 3 &&
        overshoot(e).every((over) => over <= slack)
      );
    });
    const offered = (Object.keys(kinds) as ReadKind[]).filter((k) =>
      open.some((e) => e.kind === k),
    );
    if (offered.length === 0) break;
    // Lean to the kind furthest behind its share of presses, so long phrases get their turn.
    const kind = rng.weighted(offered, (k) => {
      const share = (wanted * (kinds[k] ?? 0)) / weightSum;
      return kinds[k] ? Math.max(0.5, share - (byKind[k] ?? 0)) : 0;
    });
    if (!kinds[kind]) break;

    const entry = rng.weighted(
      open.filter((e) => e.kind === kind),
      (e) => {
        const over = overshoot(e).reduce((a, b) => a + b, 0);
        const fit = (e.letters.length - over) / e.letters.length;
        const hits =
          order.goal === 'mix-ups'
            ? steps(e.text).filter(([a, b]) => confused(order.pairs, a, b)).length
            : 0;
        return fit ** 4 * (1 + 6 * hits);
      },
    );
    used.add(entry.text);
    let text = entry.text;
    const owed = left[';'] ?? 0;
    const after = room - entry.letters.length - 1;
    if (owed > 0 && after >= 0 && after !== 1 && rng.next() < SEMICOLON[entry.kind]) text += ';';

    for (const k of text.replaceAll(' ', '')) left[k] = (left[k] ?? 0) - 1;
    room -= presses(text);
    got += presses(text);
    byKind[entry.kind] = (byKind[entry.kind] ?? 0) + presses(text);
    parts.push({ text, kind: entry.kind });
  }
  return parts;
}
