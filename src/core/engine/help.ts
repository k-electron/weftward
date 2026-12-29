/**
 * Help belongs to a key, never to a level. It comes after a miss or a pause that is long for this
 * learner, and goes once the key is right again. The screen keeps the clock.
 */
import type { Help } from '../config/types.ts';
import { KEYS } from '../layout.ts';
import type { HelpCue, HelpDirective, Key, LearnerRecord } from '../types.ts';
import { stateOf } from './order.ts';

interface KeyHelp {
  /** Help is up until the key is right `help.leave` times in a row. */
  up: boolean;
  missesRunning: number;
  rightRunning: number;
  right: number;
  /** The key it keeps being swapped with. */
  partner: Key | null;
}

/** This learner's usual time for a key, in milliseconds. 0 until there is one. */
export function usualTime(record: LearnerRecord): number {
  const times = Object.values(record.keys)
    .flatMap((key) => key.times)
    .sort((a, b) => a - b);
  return times[times.length >> 1] ?? 0;
}

export function createHelp(newKeys: readonly Key[]) {
  const keys = new Map<Key, KeyHelp>();
  const swaps = new Map<string, number>();

  const of = (key: Key): KeyHelp => {
    let help = keys.get(key);
    if (!help) {
      help = { up: false, missesRunning: 0, rightRunning: 0, right: 0, partner: null };
      keys.set(key, help);
    }
    return help;
  };

  return {
    directive(key: Key, rules: Help, record: LearnerRecord, usual: number): HelpDirective {
      if (!rules.on) return { now: [], ifIdle: null };
      const state = stateOf(record, key);
      const rule = rules[state];
      const own = of(key);
      const cue: HelpCue = { key, show: rule.show };
      const meeting = newKeys.includes(key) && state !== 'solid' && own.right < rules.first;
      if (!own.up && !meeting) {
        const afterMs = Math.max(rule.wait * 1000, rule.times * usual);
        return { now: [], ifIdle: { afterMs, cue } };
      }
      const now = [cue];
      const other = own.partner;
      if (own.up && other && of(other).up) {
        now.push({ key: other, show: rules[stateOf(record, other)].show });
      }
      return { now, ifIdle: null };
    },

    /** A wrong try at `key`. `first` = the first one at this letter. */
    miss(key: Key, hit: string, first: boolean, rules: Help, record: LearnerRecord): void {
      const own = of(key);
      own.rightRunning = 0;
      own.missesRunning++;
      if (own.missesRunning >= rules[stateOf(record, key)].misses) own.up = true;
      if (!first || hit === key || hit === ' ' || key === ' ' || !(hit in KEYS)) return;
      const pair = [key, hit].sort().join('');
      const times = (swaps.get(pair) ?? 0) + 1;
      swaps.set(pair, times);
      if (times < rules.swapped) return;
      const other = of(hit);
      own.up = other.up = true;
      own.rightRunning = other.rightRunning = 0;
      own.partner = hit;
      other.partner = key;
    },

    /** `key` was right at the first try. */
    hit(key: Key, rules: Help): void {
      const own = of(key);
      own.right++;
      own.missesRunning = 0;
      own.rightRunning++;
      if (own.rightRunning >= rules.leave) own.up = false;
    },
  };
}
