/** What the help draws: the key that is wanted, and at most the one it keeps being swapped with. */
import { fingerLabel, keyName } from '../../core/layout.ts';
import type { HelpCue, Key } from '../../core/types.ts';
import { sentence } from '../components/words.ts';

export interface HelpView {
  /** Lit: the answer, and never anything else. */
  lit: readonly HelpCue[];
  /** Outlined only, and marked "not": the key mixed up with it. */
  not: Key | null;
}

export function helpView(cues: readonly HelpCue[], wanted: Key): HelpView {
  const answer = cues.find((c) => c.key === wanted);
  if (!answer) return { lit: [], not: null };
  const not = cues.find((c) => c.key !== wanted)?.key ?? null;
  // Beside another key the answer must be the plainer of the two, whatever stage its help is on.
  return { lit: [not === null ? answer : { key: wanted, show: 'finger and key' }], not };
}

export const notLabel = (key: Key): string => `not ${keyName(key)}`;

/** "Left ring finger", with the key only when the cue may show it. The answer comes first. */
export function cueCaption({ lit, not }: HelpView): string {
  const answers = lit.map((c) => {
    const finger = c.key === ' ' ? 'Either thumb' : `${fingerLabel(c.key)} finger`;
    if (c.show !== 'finger and key') return finger;
    return `${sentence(keyName(c.key))}: ${finger.toLowerCase()}`;
  });
  const other = not === null ? [] : [`${notLabel(not)}: ${fingerLabel(not).toLowerCase()} finger`];
  return [...answers, ...other].join('   ·   ');
}
