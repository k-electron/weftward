/** How far a knot has got, in words. The play screen and the results both say it with these. */
import type { RunLog } from '../../app/profile.ts';
import { keyName } from '../../core/layout.ts';
import type { Requirement } from '../../core/types.ts';
import { BARS } from '../book/phase.ts';

const listed = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** The one way the game says what "solid" asks of a key, wherever a key's count shows. */
export const SOLID_RULE = `A key is solid with ${BARS.solid} of its last ${BARS.of} right.`;

/** Whether a list of knots has a count that needs that said. */
export const asksSolid = (knots: readonly Requirement[]): boolean =>
  knots.some((k) => !k.met && k.kind === 'solid');

/** A mix-up "s/d" as "S with D", a move "s>d" as "S then D". */
export function pairNames(id: string): string {
  const [a = '', b = a] = id.length === 2 ? [...id] : id.split(/[>/]/);
  return `${keyName(a)} ${id.includes('>') ? 'then' : 'with'} ${keyName(b)}`;
}

/**
 * The knots worth showing: what is left, and what has just been done. Done before the last crossing
 * here is old news, and a knot about slips says nothing until a key slips.
 */
export function openKnots<K extends Requirement>(
  knots: readonly K[],
  done: ReadonlySet<string>,
): K[] {
  return knots.filter((k) => !k.met || (k.kind !== 'unslipped' && !done.has(k.id)));
}

/**
 * Ids of the knots that are old news: met by the end of the crossing before the latest one at
 * `isle`. Before the first crossing there, whatever is met already (`now`) was not done here.
 */
export function oldKnots(
  runs: readonly RunLog[],
  isle: number,
  now: readonly Requirement[] = [],
): Set<string> {
  const here = runs.filter((r) => r.level === isle && r.mode === 'level');
  const before = here.length ? (here.at(-2)?.requirements ?? []) : now;
  return new Set(before.filter((r) => r.met).map((r) => r.id));
}

/** "1 of the 8 needed". Empty where there is nothing sensible to count. */
export function knotCount(knot: Requirement): string {
  const { kind, need } = knot;
  const have = Math.min(knot.have, need);
  if (need <= 1 || !Number.isInteger(have) || !Number.isInteger(need)) return '';
  // Staying steady has no count, and neither has a share or a pace before anything is typed.
  if (kind === 'fade' || (have === 0 && (kind === 'score' || kind === 'pace'))) return '';
  // The practice total is a share out of 100, not a count of anything.
  if (kind === 'total') return `${have}% done`;
  return `${have} of the ${need} needed`;
}

/** What a knot still lacks: "A and S to go", "7 keys short". Empty when its label says it all. */
export function knotShort(knot: Requirement): string {
  const { kind, label } = knot;
  const missing = knot.missing;
  // A slipped key's label already names it.
  if (missing.length === 0 || kind === 'unslipped') return '';
  if (kind === 'moves') {
    return missing.length > 3
      ? `${missing.length} moves to go`
      : `${listed.format(missing.map(pairNames))} to go`;
  }
  if (kind === 'pairs' || missing.some((m) => m.includes('/'))) {
    return `${listed.format(missing.map(pairNames))} to go`;
  }
  const names = missing.map(keyName);
  // "S is solid" needs no "S to go" after it.
  // "Space is solid" starts with a capital; the key's name in mid-sentence doesn't.
  if (names.length === 1 && label.toLowerCase().startsWith(`${names[0]?.toLowerCase()} `))
    return '';
  if (names.length > 3) return `${names.length} keys short`;
  return `${listed.format(names)} ${kind === 'total' ? 'short' : 'to go'}`;
}
