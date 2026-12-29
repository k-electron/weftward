/** Whether a finished line does what its level asks of it. */
import { KEYS } from '../layout.ts';
import type { Key, LineOrder, LinePart } from '../types.ts';

const READABLE = new Set<LinePart['kind']>(['piece', 'nonsense', 'word', 'phrase']);

export function presses(text: string): number {
  return text.replaceAll(' ', '').length;
}

export function readablePresses(parts: readonly LinePart[]): number {
  return parts.reduce((sum, p) => sum + (READABLE.has(p.kind) ? presses(p.text) : 0), 0);
}

/** Moves from one key straight to the next. A space breaks the move. */
export function steps(text: string): [Key, Key][] {
  return text
    .split(' ')
    .flatMap((group) => [...group].slice(1).map((to, i): [Key, Key] => [group[i] as Key, to]));
}

export function confused(pairs: readonly string[], a: Key, b: Key): boolean {
  return a !== b && (pairs.includes(a + b) || pairs.includes(b + a));
}

export function meetsGoal(order: LineOrder, parts: readonly LinePart[]): boolean {
  if (order.goal === 'none') return true;
  if (order.goal === 'readable') {
    const wanted = Math.round(order.read * order.size);
    return readablePresses(parts) >= Math.ceil((wanted * 2) / 3);
  }
  const moves = parts.flatMap((p) => steps(p.text));
  if (order.goal === 'mix-ups') {
    const hits = moves.filter(([a, b]) => confused(order.pairs, a, b)).length;
    return moves.length > 0 && hits * 2 >= moves.length;
  }
  const hands = new Set(parts.flatMap((p) => [...p.text.replaceAll(' ', '')].map(handOf)));
  const same = moves.filter(([a, b]) => handOf(a) === handOf(b)).length;
  return hands.size <= 1 || same >= moves.length * 0.6;
}

function handOf(key: Key) {
  return KEYS[key]?.hand;
}
