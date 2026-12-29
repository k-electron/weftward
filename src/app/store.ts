/** Shared app state. Screens read signals and call the functions here. No screen talks to storage. */
import { signal } from '@preact/signals';
import type { AudioApi } from '../audio/api.ts';
import type { RunSummary } from '../core/types.ts';
import type { StageApi } from '../render/api.ts';
import type { Profile } from './profile.ts';

export type Screen =
  | { name: 'title' }
  | { name: 'onboarding' }
  | { name: 'homerow' }
  /** Charmwright, town and shipyard. */
  | { name: 'market'; tab?: 'charms' | 'town' | 'shipyard' }
  /** `practiceLevel` replays an older isle. */
  | { name: 'crossing'; practiceLevel?: number }
  | { name: 'results' }
  | { name: 'book' }
  | { name: 'almanac'; entry?: string }
  | { name: 'settings' };

/** What the results screen shows about the crossing that just ended. */
export interface CrossingResult {
  summary: RunSummary;
  dust: number;
  weave: number;
  bestLine: number;
  felled: number;
  newRecord: boolean;
  /** Lore page found, if any. */
  page: string | null;
}

export const screen = signal<Screen>({ name: 'title' });
/** Null until loaded. Replace it with `updateProfile`, never mutate it. */
export const profile = signal<Profile | null>(null);
export const lastResult = signal<CrossingResult | null>(null);
/** Set once at boot. Both may be null in tests, or if the machine can't run them. */
export const stage = signal<StageApi | null>(null);
export const audio = signal<AudioApi | null>(null);

const trail: Screen[] = [];

export function go(next: Screen): void {
  trail.push(screen.value);
  if (trail.length > 20) trail.shift();
  screen.value = next;
}

/** Screens that are only ever gone forward into. */
const ONE_WAY: ReadonlySet<Screen['name']> = new Set(['onboarding', 'crossing', 'results']);

/**
 * Back to where the player came from. Title and Homerow are as far back as it goes: false there,
 * and nothing happens.
 */
export function back(): boolean {
  const at = screen.value.name;
  if (at === 'title' || at === 'homerow') return false;
  let prev = trail.pop();
  while (prev && ONE_WAY.has(prev.name)) prev = trail.pop();
  screen.value = prev ?? { name: profile.value?.onboarded ? 'homerow' : 'title' };
  return true;
}

type Saver = (p: Profile) => void;
let save: Saver = () => {};
export function setSaver(fn: Saver): void {
  save = fn;
}

/** The only way to change the profile. Saves too. */
export function updateProfile(change: (p: Profile) => Profile): void {
  const now = profile.value;
  if (!now) return;
  const next = change(now);
  if (next === now) return;
  profile.value = next;
  save(next);
}
