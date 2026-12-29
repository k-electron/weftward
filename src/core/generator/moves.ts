/** Finger moves, worked out from the keyboard layout. */
import { KEYS, MIRROR } from '../layout.ts';
import type { Rng } from '../rng.ts';
import type { Key, MoveKind } from '../types.ts';
import { groupAllowed, tripleFree } from './rules.ts';

type Couple = readonly [Key, Key];

export interface MoveSource {
  rng: Rng;
  keys: readonly Key[];
  /** Presses each key still has to get. A group never takes more. */
  left: Record<Key, number>;
  pairs: readonly string[];
}

export const MAX_GROUP = 5;

const hand = (k: Key) => KEYS[k]?.hand;
const col = (k: Key) => KEYS[k]?.col ?? 0;
const sameRow = (a: Key, b: Key) => hand(a) === hand(b) && KEYS[a]?.row === KEYS[b]?.row;
const adjacent = (a: Key, b: Key) => sameRow(a, b) && Math.abs(col(a) - col(b)) === 1;

function fits(source: MoveSource, group: string): boolean {
  const used: Record<Key, number> = {};
  for (const c of group) used[c] = (used[c] ?? 0) + 1;
  return (
    group.length <= MAX_GROUP &&
    Object.entries(used).every(([k, n]) => n <= (source.left[k] ?? 0)) &&
    tripleFree(group) &&
    groupAllowed(group)
  );
}

function open(source: MoveSource): Key[] {
  return source.keys.filter((k) => (source.left[k] ?? 0) > 0);
}

/** Letters one at a time, leaning on the keys furthest from their budget. */
function mix(source: MoveSource, from: readonly Key[], length: number): string {
  const left = { ...source.left };
  let out = '';
  while (out.length < length) {
    const choices = from.filter(
      (k) => (left[k] ?? 0) > 0 && !(out.at(-1) === k && out.at(-2) === k),
    );
    if (choices.length === 0) break;
    // A doubled letter is good practice now and then, not every other group.
    const k = source.rng.weighted(choices, (c) => (left[c] ?? 0) * (out.at(-1) === c ? 0.25 : 1));
    left[k] = (left[k] ?? 0) - 1;
    out += k;
  }
  return out;
}

function couples(source: MoveSource, test: (a: Key, b: Key) => boolean): Couple[] {
  const keys = open(source);
  return keys.flatMap((a) => keys.filter((b) => a !== b && test(a, b)).map((b): Couple => [a, b]));
}

function chooseCouple(source: MoveSource, from: readonly Couple[]): Couple | null {
  if (from.length === 0) return null;
  return source.rng.weighted(
    from,
    ([a, b]) => Math.min(source.left[a] ?? 0, source.left[b] ?? 0) * (adjacent(a, b) ? 3 : 1),
  );
}

/** Two keys on one hand, neighbours for choice. */
function step(source: MoveSource, from?: (a: Key) => boolean): Couple | null {
  return chooseCouple(
    source,
    couples(source, (a, b) => sameRow(a, b) && (from?.(a) ?? true)),
  );
}

/** Runs of three or four neighbouring keys, in both directions. */
function rolls(keys: readonly Key[]): string[] {
  const out: string[] = [];
  const sorted = [...keys].sort((a, b) => col(a) - col(b));
  for (const start of sorted) {
    let run = start;
    let last = start;
    for (const next of sorted) {
      if (!adjacent(last, next) || col(next) < col(last)) continue;
      run += next;
      last = next;
      if (run.length === 3 || run.length === 4) out.push(run, [...run].reverse().join(''));
    }
  }
  return out;
}

const BUILDERS: Record<MoveKind, (source: MoveSource) => string | null> = {
  single: (s) => mix(s, s.keys, 1),

  any: (s) =>
    mix(
      s,
      s.keys,
      s.rng.weighted([2, 3, 4], (n) => (n === 3 ? 2 : 1)),
    ),

  hand: (s) => {
    const keys = open(s);
    if (keys.length === 0) return null;
    const side = hand(s.rng.weighted(keys, (k) => s.left[k] ?? 0));
    const length = s.rng.weighted([2, 3, 4, 5], (n) => [2, 4, 3, 1][n - 2] ?? 0);
    return mix(
      s,
      keys.filter((k) => hand(k) === side),
      length,
    );
  },

  pair: (s) => chooseCouple(s, couples(s, adjacent))?.join('') ?? null,

  rock: (s) => {
    const couple = step(s);
    if (!couple) return null;
    const [a, b] = couple;
    return s.rng.next() < 0.9 ? a + b + a : a + b + a + b + a;
  },

  roll: (s) => {
    const all = rolls(open(s));
    if (all.length === 0) return null;
    return s.rng.weighted(all, (run) => Math.min(...[...run].map((k) => s.left[k] ?? 0)));
  },

  mirror: (s) => {
    const both = couples(s, (a, b) => hand(a) !== hand(b) && MIRROR[a] === b);
    const first = chooseCouple(s, both);
    if (!first) return null;
    const [a, b] = first;
    const length = s.rng.weighted([2, 3, 4], (n) => [1, 2, 3][n - 2] ?? 0);
    if (length === 2) return a + b;
    if (length === 3) return a + b + a;
    const second = chooseCouple(s, both) ?? first;
    // "fjdk" or "kdjf": the second couple starts on the same side as the first.
    const [c, d] = hand(second[0]) === hand(a) ? second : [second[1], second[0]];
    return a + b + c + d;
  },

  cross: (s) => {
    const first = step(s);
    if (!first) return null;
    const side = hand(first[0]);
    const second = step(s, (k) => hand(k) !== side);
    const other = open(s).filter((k) => hand(k) !== side);
    if (second && s.rng.next() < 0.6) return first.join('') + second.join('');
    return other.length ? first.join('') + mix(s, other, 1) : null;
  },

  mixup: (s) => {
    const named = couples(s, (a, b) => s.pairs.includes(a + b) || s.pairs.includes(b + a));
    const couple = chooseCouple(s, named.length ? named : couples(s, adjacent));
    if (!couple) return null;
    const [a, b] = couple;
    const forms: [group: string, weight: number][] = [
      [a + b, 2],
      [a + b + a, 3],
      [a + b + a + b, 1],
      [a + b + b + a, 1],
      [a + b + a + b + a, 1],
      [a + a + b, 1],
      [a + b + b, 1],
      [a + a + b + a, 1],
    ];
    // A third key beside them, so one mix-up doesn't make the same few groups over and over.
    const others = open(s).filter((k) => k !== a && k !== b);
    if (others.length > 0) {
      const third = s.rng.weighted(others, (k) => (hand(k) === hand(a) ? 3 : 1));
      forms.push([third + a + b, 2], [a + b + third, 2], [third + a + b + a, 1]);
      forms.push([a + b + a + third, 1], [a + third + a + b, 1], [a + b + third + b, 1]);
    }
    return s.rng.weighted(forms, ([, weight]) => weight)[0];
  },
};

/** A group of this kind that fits what is left, or null. */
export function buildMove(kind: MoveKind, source: MoveSource): string | null {
  for (let tries = 0; tries < 4; tries++) {
    const group = BUILDERS[kind](source);
    if (group && (group.length > 1 || kind === 'single') && fits(source, group)) return group;
  }
  return null;
}
