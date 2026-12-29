/** The Nine Strands: one character for each key of Phase 1. */
import type { Key } from '../core/types.ts';

export interface Strand {
  key: Key;
  name: string;
  family: 'Pins' | 'Tall Pair' | 'Ring-bound' | 'Small Hands' | 'Common Thread';
  /** Lower case, so it reads inside a sentence. */
  finger: string;
  home: string;
  lore: string;
  /** How it should feel under the finger. */
  tip: string;
}

export const STRANDS: readonly Strand[] = [
  {
    key: 'a',
    name: 'A, the left Small Hand',
    family: 'Small Hands',
    finger: 'left little finger',
    home: 'The first house, by the west gate',
    lore: 'A does more work than any other strand and is the smallest of the lot. It would like that noticed.',
    tip: 'Press with the little finger alone. If the whole hand comes too, settle back on F.',
  },
  {
    key: 's',
    name: 'S, the left Ring-bound',
    family: 'Ring-bound',
    finger: 'left ring finger',
    home: 'The second house, with the crooked chimney',
    lore: 'S swore never to go anywhere without its neighbours. It has been trying to get out of this for years.',
    tip: 'This finger is shy on its own. Let the others lift a little if they must.',
  },
  {
    key: 'd',
    name: 'D, the left Tall Pair',
    family: 'Tall Pair',
    finger: 'left middle finger',
    home: 'The third house, the one with the high ceiling',
    lore: 'D is calm, tall and often taken for F by people who are not paying attention. It corrects them politely.',
    tip: 'Press straight down with the middle finger. The index finger stays on its bump next door.',
  },
  {
    key: 'f',
    name: 'F, the left Pin',
    family: 'Pins',
    finger: 'left index finger',
    home: 'The fourth house, with a bump on the doorstep',
    lore: 'F was the first strand tied to the loom. You can find its door in the pitch dark, and many have.',
    tip: 'Slide along until you feel the bump. After any trip, the left index finger comes back here.',
  },
  {
    key: 'j',
    name: 'J, the right Pin',
    family: 'Pins',
    finger: 'right index finger',
    home: 'The fifth house, also with a bump',
    lore: 'J almost never gets into a real word around here. It has not once complained.',
    tip: 'Feel for the bump first. The right index finger rests on it between words.',
  },
  {
    key: 'k',
    name: 'K, the right Tall Pair',
    family: 'Tall Pair',
    finger: 'right middle finger',
    home: "The sixth house, as tall as D's",
    lore: 'K and D were woven on the same morning and mirror each other. Each insists the other is the mirror.',
    tip: 'The same move as D, on the other hand. Press down and let the finger spring back.',
  },
  {
    key: 'l',
    name: 'L, the right Ring-bound',
    family: 'Ring-bound',
    finger: 'right ring finger',
    home: 'The seventh house, with the long washing line',
    lore: 'L is patient. It has waited for the ring finger to feel sure, and knitted several things meanwhile.',
    tip: 'Keep the wrist still and let this finger do its own pressing. Light is fine.',
  },
  {
    key: ';',
    name: 'Semicolon, the right Small Hand',
    family: 'Small Hands',
    finger: 'right little finger',
    home: 'The eighth house, by the east gate',
    lore: 'The semicolon joins two halves of a thought that could have managed apart. Homerow loves it anyway.',
    tip: 'It sits right under the little finger. No reaching needed, just a small press.',
  },
  {
    key: ' ',
    name: 'Space, the Common Thread',
    family: 'Common Thread',
    finger: 'thumb',
    home: 'The long common in front of all eight houses',
    lore: 'Space belongs to everybody and keeps words from sitting on each other. You only notice it when it is gone.',
    tip: 'Pick one thumb and keep it. Let it rest on the bar and give it a light tap.',
  },
];

export function strandFor(key: Key): Strand | null {
  return STRANDS.find((strand) => strand.key === key) ?? null;
}
