import { describe, expect, it } from 'vitest';
import type { RunLog } from '../../app/profile.ts';
import { newRecord } from '../../core/index.ts';
import type { LetterVerdict, Requirement, RunSummary } from '../../core/types.ts';
import { headline, subline } from '../components/words.ts';
import { better, nextUp } from './story.ts';

const letters = (key: string, clean: number, missed = 0, helped = 0): LetterVerdict[] =>
  [
    ...Array<LetterVerdict['verdict']>(clean).fill('clean'),
    ...Array<LetterVerdict['verdict']>(missed).fill('missed'),
    ...Array<LetterVerdict['verdict']>(helped).fill('helped'),
  ].map((verdict, index) => ({ index, key, verdict, tries: 0, pressesLost: 0, ms: 300 }));

function summary(typed: LetterVerdict[], rest: Partial<RunSummary> = {}): RunSummary {
  return {
    level: 1,
    isle: rest.level ?? 1,
    mode: 'level',
    lines: [{ letters: typed, clean: 1, judged: 0, offHome: 0, swaps: [], duration: 1, wpm: 1 }],
    texts: [],
    clean: 0.9,
    wpm: 10,
    requirements: [],
    outcome: 'keep going',
    tiedOff: [],
    carried: [],
    changes: [],
    newlyKept: [],
    nextLevel: 1,
    stars: { before: 0, after: 0 },
    gate: null,
    ...rest,
  };
}

const run = (key: string, clean: number, missed: number): RunLog =>
  ({ level: 1, keys: { [key]: [clean, missed, 0, 0] } }) as unknown as RunLog;

const tied = (key: string): Requirement => ({
  id: `solid:${key}`,
  kind: 'solid',
  label: `${key} is solid`,
  have: 9,
  need: 17,
  met: false,
  notEnough: false,
  missing: [key],
});

describe('what got better', () => {
  it('names the keys that went solid', () => {
    const said = better(
      summary(letters('f', 20), {
        changes: [
          { key: 'f', from: 'new', to: 'solid' },
          { key: 'j', from: 'settling', to: 'solid' },
        ],
      }),
      [],
    );
    expect(said.improved).toBe(true);
    expect(said.text).toBe('F and J are solid');
  });

  it('claims nothing when nothing did: it says what was practised', () => {
    const worse = summary([...letters('f', 6, 6), ...letters('j', 8, 4)], {
      changes: [{ key: 'f', from: 'solid', to: 'settling' }],
    });
    expect(better(worse, [run('f', 11, 1)])).toEqual({
      improved: false,
      text: 'You practised F and J',
    });
  });

  it('owns up to having nothing to judge when help showed throughout', () => {
    expect(better(summary(letters(' ', 0, 0, 9)), []).text).toBe(
      'You practised space, with help showing',
    );
  });

  it('does not sum up a crossing off the few letters typed without help', () => {
    expect(better(summary(letters('f', 3, 0, 30)), []).text).toBe(
      'You practised F, mostly with help showing',
    );
  });

  it('compares a key with the last crossing that typed it enough', () => {
    const said = better(summary(letters('d', 11, 1)), [run('d', 8, 8), run('d', 1, 0)]);
    expect(said).toEqual({
      improved: true,
      text: 'D went from 50% to 92% right',
    });
  });
});

describe('what to work on next', () => {
  it('names the key a knot is waiting on, with its finger', () => {
    const at = summary([], { requirements: [tied('j')] });
    expect(nextUp(newRecord(), at, [])).toBe('Work on J next: use your right index finger.');
  });

  it('brings in the new keys of the isle ahead after a pass', () => {
    const at = summary([], { outcome: 'passed', nextLevel: 2 });
    expect(nextUp(newRecord(), at, [])).toBe(
      'D and K come next: left middle finger for D, right middle finger for K.',
    );
  });
});

describe('the headline', () => {
  it('only says a guardian has gone when it was seen to go', () => {
    const passed = summary([], { outcome: 'passed' });
    expect(headline(passed, 'Hush', false, '')).toBe('You passed the check');
    expect(headline(passed, 'Hush', true, '')).toBe('Hush has gone');
  });

  it('says the news where nothing is over, and what is left under it', () => {
    const at = summary([], { requirements: [tied(' ')] });
    expect(headline(at, 'Hush', false, 'F and J are solid')).toBe('F and J are solid');
    expect(subline(at, 'Hush', false)).toBe('One thing left here: space');
  });
});
