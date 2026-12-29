/** How far a knot has got, in words. The play screen and the results both say it with these. */
import { KEYS } from '../../core/layout.ts';
import type { Requirement } from '../../core/types.ts';

const listed = new Intl.ListFormat('en-GB', { type: 'conjunction' });

const keyName = (key: string): string => (key === ' ' ? 'space' : (KEYS[key]?.label ?? key));

/** A mix-up "s/d" as "S with D", a move "s>d" as "S then D". */
export function pairNames(id: string): string {
  const [a = '', b = a] = id.length === 2 ? [...id] : id.split(/[>/]/);
  return `${keyName(a)} ${id.includes('>') ? 'then' : 'with'} ${keyName(b)}`;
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
  if (missing.length === 0) return '';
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
