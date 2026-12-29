/** What a line may never contain. No level and no goal can loosen these. */
import type { Key, LinePart } from '../types.ts';

/** Never, not even read across a space. A real word such as "lass" is fine. */
const NEVER = ['ass', 'kkk'];
/** Never inside one group. */
const NEVER_IN_A_GROUP = ['fak', 'kaff', 'kak', 'lsd'];
/** Fine as part of a longer group, not as a group of its own. */
const NEVER_ALONE = new Set(['ffs', 'fk', 'fkd', 'fks']);

interface Token {
  letters: string;
  real: boolean;
}

export function tripleFree(text: string): boolean {
  return !/(.)\1\1/.test(text.replaceAll(' ', ''));
}

export function groupAllowed(group: string): boolean {
  const letters = group.replaceAll(';', '');
  return (
    !NEVER_ALONE.has(letters) &&
    ![...NEVER, ...NEVER_IN_A_GROUP].some((bad) => letters.includes(bad))
  );
}

function tokens(parts: readonly LinePart[]): Token[] {
  return parts.flatMap((part) => {
    const real = part.kind === 'word' || part.kind === 'phrase';
    return part.text.split(' ').map((t) => ({ letters: t.replaceAll(';', ''), real }));
  });
}

/** True if a banned string is read anywhere, other than wholly inside real words. */
function readsBadly(all: readonly Token[]): boolean {
  const line = all.map((t) => t.letters).join('');
  const owner = all.flatMap((t) => Array<Token>(t.letters.length).fill(t));
  return NEVER.some((bad) => {
    for (let at = line.indexOf(bad); at !== -1; at = line.indexOf(bad, at + 1)) {
      if (!owner.slice(at, at + bad.length).every((t) => t.real)) return true;
    }
    return false;
  });
}

export function followsRules(
  parts: readonly LinePart[],
  keys: readonly Key[],
  wordKeys: readonly Key[],
): boolean {
  const text = parts.map((p) => p.text).join(' ');
  if (![...text].every((c) => c === ' ' || keys.includes(c))) return false;
  if (!tripleFree(text)) return false;
  const all = tokens(parts);
  const fine = all.every((t) =>
    t.real ? [...t.letters].every((c) => wordKeys.includes(c)) : groupAllowed(t.letters),
  );
  return fine && !readsBadly(all);
}
