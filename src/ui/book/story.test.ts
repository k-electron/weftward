import { describe, expect, it } from 'vitest';
import type { RunLog } from '../../app/profile.ts';
import { newRecord } from '../../core/index.ts';
import type {
  KeyRecord,
  LearnerRecord,
  LetterVerdict,
  Requirement,
  RunSummary,
} from '../../core/types.ts';
import { headline, subline } from '../components/words.ts';
import { better, nextUp, waitingWords } from './story.ts';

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
      keys: [],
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

  it('leads with the isle it was typed on, not with whatever else got better', () => {
    const at = summary([...letters('s', 9, 1), ...letters('d', 9, 1)], {
      level: 3,
      newlyKept: ['d'],
    });
    expect(better(at, []).text).toBe('You practised S');
  });

  it('says how a key asked for did', () => {
    const at = summary([...letters('d', 9, 1), ...letters('k', 10)], {
      mode: 'practice',
      level: 2,
      focus: ['d'],
      changes: [{ key: 'k', from: 'settling', to: 'solid' }],
    });
    expect(better(at, []).text).toBe('D: right first time on 9 of 10');
    expect(nextUp(newRecord(), at, [])).toBe(
      'Keep D going next time: use your left middle finger.',
    );
  });
});

describe('what to work on next', () => {
  it('never faults a key the same screen has praised', () => {
    const at = summary([], { requirements: [tied('j'), tied('f')] });
    expect(nextUp(newRecord(), at, [], ['j'])).toBe('Work on F next: use your left index finger.');
    expect(nextUp(newRecord(), at, [], ['j', 'f'])).toContain('Keep F and J going');
  });

  it('points to no isle ahead once the phase is done', () => {
    const done = { ...newRecord(), phaseDone: true, level: 10 };
    const at = summary([], { level: 10, isle: 9, outcome: 'passed', nextLevel: 10 });
    expect(nextUp(done, at, [])).not.toContain('Morrow');
  });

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

describe('while the check waits', () => {
  /** Every key kept but D, which was solid before this visit and has had `first` tries in it. */
  function waiting(first: boolean[], solid = true): LearnerRecord {
    const record = { ...newRecord(), sitting: 3 };
    for (const [key, k] of Object.entries(record.keys))
      record.keys[key] = { ...k, solid: true, solidSitting: 1, kept: true };
    const d = record.keys.d as KeyRecord;
    record.keys.d = { ...d, kept: false, solid, sittingFirst: first };
    return record;
  }

  it('puts a key that has had its turn off to the next visit', () => {
    expect(waitingWords(waiting([false, false, false, false]))).toBe(
      'D gets its next chance at your next visit. Use your left middle finger.',
    );
  });

  it('does not say the next visit of a key the visit can still keep', () => {
    expect(waitingWords(waiting([false]))).toContain('The check can do that');
  });

  it('asks for a slipped key to be made solid first', () => {
    expect(waitingWords(waiting([], false))).toContain('solid again first');
  });
});

describe('the headline', () => {
  it('only says a guardian has gone when it was seen to go', () => {
    const passed = summary([], { outcome: 'passed' });
    expect(headline(passed, 'Hush', false, '')).toBe('You passed the check');
    expect(headline(passed, 'Hush', true, '')).toBe('Hush has gone');
    const replay = summary([], { mode: 'practice' });
    expect(headline(replay, 'Vell', true, 'F is solid')).toBe('Vell has gone');
  });

  it('says the news where nothing is over, and leaves what is left to the list', () => {
    const at = summary([], { requirements: [tied(' ')] });
    expect(headline(at, 'Hush', false, 'F and J are solid')).toBe('F and J are solid');
    expect(subline(at, 'Hush', false)).toBe('');
  });
});
