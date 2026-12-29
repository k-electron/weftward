import { describe, expect, it } from 'vitest';
import type { Help } from '../../core/config/types.ts';
import { createHelp } from '../../core/engine/help.ts';
import { loadPhase } from '../../core/index.ts';
import { ALL, KEYS } from '../../core/layout.ts';
import { newRecord } from '../../core/learner/record.ts';
import type { HelpDirective, Key, KeyState, LearnerRecord } from '../../core/types.ts';
import { cueCaption, helpView } from './helpView.ts';

const phase = loadPhase();
const RULES: Help[] = phase.levels.map((level) => level.settings.help).filter((help) => help.on);
const STATES: KeyState[] = ['new', 'settling', 'solid'];

function record(states: Partial<Record<Key, KeyState>>): LearnerRecord {
  const made = newRecord();
  for (const [key, state] of Object.entries(states)) {
    const k = made.keys[key];
    if (!k) continue;
    k.solid = state === 'solid';
    k.last = state === 'new' ? [] : Array<boolean>(14).fill(true);
  }
  return made;
}

/** What the screen ends up showing once the learner has waited long enough. */
const shown = (d: HelpDirective) => (d.ifIdle ? [...d.now, d.ifIdle.cue] : d.now);

function check(cues: ReturnType<typeof shown>, wanted: Key): void {
  const view = helpView(cues, wanted);
  expect(view.lit.map((c) => c.key)).toEqual([wanted]);
  expect(view.not).not.toBe(wanted);
  if (view.not !== null) expect(view.lit[0]?.show).toBe('finger and key');
  const first = cueCaption(view).split('·')[0] ?? '';
  const finger = KEYS[wanted]?.hand === 'thumb' ? 'thumb' : KEYS[wanted]?.finger;
  expect(first.toLowerCase()).toContain(finger);
}

describe('help on screen', () => {
  it('only ever lights the wanted key, at every stage, mix-up and space', () => {
    let mixups = 0;
    for (const rules of RULES) {
      for (const wanted of ALL) {
        for (const hit of ALL.filter((k) => k !== wanted)) {
          for (const mine of STATES) {
            for (const theirs of STATES) {
              const learner = record({ [wanted]: mine, [hit]: theirs });
              const help = createHelp([]);
              check(shown(help.directive(wanted, rules, learner, 0)), wanted);
              // Swapped often enough to count as a mix-up, then each of the two is asked for.
              for (let i = 0; i < 3; i++) help.miss(wanted, hit, true, rules, learner);
              check(shown(help.directive(wanted, rules, learner, 0)), wanted);
              check(shown(help.directive(hit, rules, learner, 0)), hit);
              if (helpView(shown(help.directive(wanted, rules, learner, 0)), wanted).not) mixups++;
            }
          }
        }
      }
    }
    expect(mixups).toBeGreaterThan(0);
  });

  it('shows J, not K, when J is on its finger-only stage and K is brand new', () => {
    const rules = RULES[0] as Help;
    const learner = record({ j: 'solid', k: 'new' });
    const help = createHelp([]);
    for (let i = 0; i < 2; i++) help.miss('j', 'k', true, rules, learner);
    const view = helpView(help.directive('j', rules, learner, 0).now, 'j');

    expect(view).toEqual({ lit: [{ key: 'j', show: 'finger and key' }], not: 'k' });
    expect(cueCaption(view)).toBe('J: right index finger   ·   not K: right middle finger');
  });

  it('lights nothing when there is no cue for the wanted key', () => {
    expect(helpView([{ key: 'k', show: 'finger and key' }], 'j')).toEqual({ lit: [], not: null });
  });
});
