/** The short ready screen an isle starts with the first time: its new keys, or what it is about. */
import type { Phase } from '../core/config/types.ts';
import { fingerLabel, KEYS } from '../core/layout.ts';
import type { Key } from '../core/types.ts';
import { isleFor } from './isles.ts';

export interface Intro {
  title: string;
  lines: string[];
  /** The keys to light. Empty when the isle brings none. */
  keys: Key[];
}

const AWAY = ['', 'one key', 'two keys', 'three keys'];
const listed = new Intl.ListFormat('en-GB', { type: 'conjunction' });

const nameOf = (key: Key): string => (key === ' ' ? 'space' : (KEYS[key]?.label ?? key));

/** Which finger, and where it is from the bump on that hand. */
function keyLine(key: Key): string {
  if (key === ' ') return 'Space: the long bar, tapped with either thumb.';
  const info = KEYS[key];
  if (!info) return '';
  const finger = `your ${fingerLabel(key).toLowerCase()} finger`;
  const name = key === ';' ? 'The ; key' : info.label;
  if (info.bump) return `${name}: ${finger}, on the bump.`;
  const bump = info.hand === 'left' ? 'f' : 'j';
  const away = info.col - (KEYS[bump]?.col ?? 0);
  return `${name}: ${finger}, ${AWAY[Math.abs(away)]} ${away < 0 ? 'left' : 'right'} of ${nameOf(bump)}.`;
}

export function isleIntro(phase: Phase, level: number): Intro {
  const own = phase.levels[level - 1]?.newKeys ?? [];
  // Space arrives with the very first keys, though the level file never lists it.
  const first = phase.levels.findIndex((l) => l.newKeys.length > 0) === level - 1;
  const keys = first ? [...own, ' '] : [...own];
  if (keys.length === 0) {
    return { title: 'Rest your fingers on home', lines: [isleFor(level)?.skill ?? ''], keys };
  }
  return { title: `New keys: ${listed.format(keys.map(nameOf))}`, lines: keys.map(keyLine), keys };
}
