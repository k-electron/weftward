/** The keyboard as data. Later phases add rows here, not code elsewhere. */
import type { FingerName, Hand, Key } from './types.ts';

export interface KeyInfo {
  key: Key;
  /** Physical position, `KeyboardEvent.code`. */
  code: string;
  label: string;
  hand: Hand;
  finger: FingerName;
  row: 'top' | 'home' | 'bottom' | 'space';
  /** Column on the row, left to right, for drawing. */
  col: number;
  bump?: boolean;
}

export const KEYS: Record<Key, KeyInfo> = Object.fromEntries(
  (
    [
      ['a', 'KeyA', 'A', 'left', 'little', 0],
      ['s', 'KeyS', 'S', 'left', 'ring', 1],
      ['d', 'KeyD', 'D', 'left', 'middle', 2],
      ['f', 'KeyF', 'F', 'left', 'index', 3],
      ['j', 'KeyJ', 'J', 'right', 'index', 6],
      ['k', 'KeyK', 'K', 'right', 'middle', 7],
      ['l', 'KeyL', 'L', 'right', 'ring', 8],
      [';', 'Semicolon', ';', 'right', 'little', 9],
    ] as const
  ).map(([key, code, label, hand, finger, col]): [Key, KeyInfo] => [
    key,
    { key, code, label, hand, finger, row: 'home', col, bump: key === 'f' || key === 'j' },
  ]),
);
KEYS[' '] = {
  key: ' ',
  code: 'Space',
  label: 'space',
  hand: 'thumb',
  finger: 'thumb',
  row: 'space',
  col: 4,
};

/**
 * A key's name in words. The bare `;` belongs on key caps only: in a sentence it reads as
 * punctuation.
 */
export const keyName = (key: string): string =>
  key === ';' ? 'semicolon' : (KEYS[key]?.label ?? (key.length === 1 ? key.toUpperCase() : key));

/** Left hand outside in, then right hand inside out: a s d f j k l ; */
export const HOME: readonly Key[] = ['a', 's', 'd', 'f', 'j', 'k', 'l', ';'];
export const LEFT: readonly Key[] = ['a', 's', 'd', 'f'];
export const RIGHT: readonly Key[] = ['j', 'k', 'l', ';'];
export const ALL: readonly Key[] = [...HOME, ' '];

/** Keys that hint the hand has drifted. Reported, never judged. */
export const OFF_HOME: readonly string[] = ['g', 'h', "'", 'CapsLock'];

/** Each key's twin under the other hand: f<->j, d<->k, s<->l, a<->; */
export const MIRROR: Record<Key, Key> = {
  a: ';',
  s: 'l',
  d: 'k',
  f: 'j',
  j: 'f',
  k: 'd',
  l: 's',
  ';': 'a',
};

/** Keys outside this phase that still type a character. */
const PRINTED: Record<string, string> = {
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  IntlBackslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
};

/** Physical code -> what the core calls it. Reads position, so Caps Lock never matters. */
export function keyFromCode(code: string): string {
  for (const info of Object.values(KEYS)) if (info.code === code) return info.key;
  if (code.startsWith('Key')) return code.slice(3).toLowerCase();
  if (code.startsWith('Digit')) return code.slice(5);
  return PRINTED[code] ?? code;
}

export function fingerLabel(key: Key): string {
  const info = KEYS[key];
  if (!info) return '';
  return info.hand === 'thumb'
    ? 'Thumb'
    : `${info.hand === 'left' ? 'Left' : 'Right'} ${info.finger}`;
}
