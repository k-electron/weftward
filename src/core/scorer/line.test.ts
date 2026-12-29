import { describe, expect, it } from 'vitest';
import { keyFromCode } from '../layout.ts';
import type { LineScore, LiveResult } from '../types.ts';
import { createLineScorer } from './line.ts';

const TEXT = 'dfd jk fds lkj';

/** Types every character of `typed`, 200 ms apart. */
function type(text: string, typed: string, stepIn = Number.POSITIVE_INFINITY) {
  const scorer = createLineScorer(text, { stepIn });
  const replies: LiveResult[] = [...typed].map((key, i) =>
    scorer.press({ key, t: i * 200, helped: false }),
  );
  return { score: scorer.finish(), replies };
}

/** "index key", plus the key hit instead when the reading knows it. */
const misses = (score: LineScore) =>
  score.letters
    .filter((l) => l.verdict === 'missed')
    .map((l) => `${l.index} ${l.key}${l.hit ? ` hit ${l.hit}` : ''}`);

interface Case {
  name: string;
  text: string;
  typed: string;
  stepIn?: number;
  misses: string[];
  /** Presses in the wrong place after the first miss. */
  lost: number;
}

// The worked examples of the scoring design, matching its "Scorer" column. The last four are
// knowingly wrong or half wrong about what really happened.
const CASES: Case[] = [
  {
    name: 'one slip, fixed at once',
    text: TEXT,
    typed: 'dsfd jk fds lkj',
    misses: ['1 f hit s'],
    lost: 0,
  },
  {
    name: 'four wrong tries at one letter',
    text: TEXT,
    typed: 'dfd kl;hjk fds lkj',
    misses: ['4 j hit k'],
    lost: 0,
  },
  {
    name: 'skipped J, noticed five presses later',
    text: TEXT,
    typed: 'dfd k fdsjk fds lkj',
    misses: ['4 j'],
    lost: 5,
  },
  {
    name: 'the same, with a real mistake inside',
    text: TEXT,
    typed: 'dfd k fsslkjk fds lkj',
    misses: ['4 j', '8 d hit s'],
    lost: 6,
  },
  {
    name: 'hit L for J and typed on',
    text: TEXT,
    typed: 'dfd lk fjk fds lkj',
    misses: ['4 j hit l'],
    lost: 3,
  },
  {
    name: 'same skip, screen steps in',
    text: TEXT,
    typed: 'dfd k fjk fds lkj',
    stepIn: 3,
    misses: ['4 j'],
    lost: 3,
  },
  {
    name: 'skipped the rest of a group',
    text: 'sdf jkl ads',
    typed: 'sjkldf jkl ads',
    misses: ['1 d'],
    lost: 3,
  },
  {
    name: 'a lucky match moves the cursor',
    text: 'jfk dsd kl',
    typed: 'fk dsdjfk dsd kl',
    misses: ['0 j'],
    lost: 6,
  },
  {
    name: 'strict alternation, first F skipped',
    text: 'fjfjfjfj',
    typed: 'jfjfjfjfj',
    misses: ['0 f hit j'],
    lost: 0,
  },
  { name: 'double press', text: 'dfd fdf', typed: 'ddfd fdf', misses: ['1 f hit d'], lost: 0 },
  {
    name: 'swapped pair',
    text: TEXT,
    typed: 'dfd kj fk fds lkj',
    // Space was pressed while K was waiting, so that is what K is said to have got.
    misses: ['4 j hit k', '5 k hit  '],
    lost: 0,
  },
  {
    name: 'wrong tries that fit later text',
    text: TEXT,
    typed: 'dfd l;fdjk fds lkj',
    misses: ['4 j hit l', '5 k hit ;'],
    lost: 2,
  },
  {
    name: 'left hand one key to the right',
    text: 'sdf jkl fds',
    typed: 'dfgsdf jkl fds',
    misses: ['0 s'],
    lost: 2,
  },
];

describe('worked examples', () => {
  it.each(CASES)('$name', ({ text, typed, stepIn, misses: expected, lost }) => {
    const { score } = type(text, typed, stepIn);
    expect(misses(score)).toEqual(expected);
    expect(score.letters.find((l) => l.verdict === 'missed')?.pressesLost).toBe(lost);
    expect(score.letters).toHaveLength(text.length);
    expect(score.judged).toBe(text.length);
  });
});

describe('line scorer', () => {
  it('counts one miss with every try', () => {
    const { score } = type(TEXT, 'dfd kl;hjk fds lkj');
    expect(score.letters[4]).toMatchObject({ tries: 4, slip: 'wrong key' });
    expect(score.clean).toBeCloseTo(13 / 14);
    expect(score.offHome).toBe(1);
    expect(score.swaps).toEqual(['j/k']);
  });

  it('waits on a wrong key, then says when they are lost', () => {
    const { replies } = type(TEXT, 'dfd k f');
    expect(replies.slice(4).map((r) => [r.live, r.cursor])).toEqual([
      ['wrong', 4],
      ['lost', 4],
      ['lost', 4],
    ]);
  });

  it('steps back to the miss once stepIn more presses have gone by', () => {
    const { replies } = type(TEXT, 'dfd k fjk', 3);
    expect(replies.map((r) => r.steppedBackTo)).toEqual([
      ...[null, null, null, null, null, null],
      4,
      null,
      null,
    ]);
  });

  it('moves the cursor back when luck had carried it past the missed letter', () => {
    // J is skipped; the second K lands by luck where the screen is still waiting.
    const { score, replies } = type('jk kkk fd', 'k kk', 3);
    expect(replies.some((r) => r.steppedBackTo === 0 && r.cursor === 0)).toBe(true);
    expect(misses(score)).toEqual(['0 j']);
  });

  it('keeps a miss made before help appeared, and counts helped letters neither way', () => {
    const scorer = createLineScorer('fj', { stepIn: 3 });
    scorer.press({ key: 'd', t: 0, helped: false });
    scorer.press({ key: 'f', t: 900, helped: true });
    scorer.press({ key: 'k', t: 1000, helped: true });
    scorer.press({ key: 'j', t: 1900, helped: true });
    const score = scorer.finish();
    expect(score.letters.map((l) => l.verdict)).toEqual(['missed', 'helped']);
    expect(score.judged).toBe(1);
  });

  it('ignores Backspace and Caps Lock as tries, and counts Caps Lock as off home', () => {
    const scorer = createLineScorer('f j', { stepIn: 3 });
    const keys = ['Backspace', 'CapsLock', 'f', 'Shift', ' ', 'j'];
    const last = keys.map((key, i) => scorer.press({ key, t: i * 100, helped: false })).at(-1);
    expect(last).toMatchObject({ live: 'right', lineDone: true });
    const score = scorer.finish();
    expect(score.clean).toBe(1);
    expect(score.offHome).toBe(1);
  });

  it('counts a moved hand neither way, unless something else went wrong there too', () => {
    const verdicts = (...keys: string[]) => {
      const scorer = createLineScorer('fj', { stepIn: 3 });
      keys.forEach((key, i) => {
        scorer.press({ key, t: i * 200, helped: false });
      });
      return scorer.finish().letters.map((l) => (l.hit ? `${l.verdict} ${l.hit}` : l.verdict));
    };
    for (const moved of ['g', 'h', "'", 'CapsLock']) {
      expect(verdicts(moved, 'f', 'j'), moved).toEqual(['helped', 'clean']);
    }
    expect(verdicts('g', 'd', 'f', 'j')).toEqual(['missed d', 'clean']);
    for (const code of ['Comma', 'Period', 'Slash', 'Digit8', 'KeyM']) {
      const key = keyFromCode(code);
      expect(verdicts(key, 'f', 'j'), code).toEqual([`missed ${key}`, 'clean']);
    }
  });

  it('times letters and reads the pace', () => {
    const { score } = type('fj fj fj f', 'fj fj fj f');
    expect(score.letters.map((l) => l.ms)).toEqual([0, ...new Array(9).fill(200)]);
    expect(score.duration).toBe(1800);
    expect(score.wpm).toBeCloseTo(10 / 5 / (1800 / 60_000));
  });

  it('judges only what was reached when a line is left early', () => {
    const { score } = type(TEXT, 'dfd');
    expect(score.letters.map((l) => l.index)).toEqual([0, 1, 2]);
  });

  it('answers each press and finishes a long line quickly', () => {
    const text = 'sdf jkl fds lkj asd ;lk dad fall ask salad as';
    const scorer = createLineScorer(text, { stepIn: 8 });
    const started = performance.now();
    let pressed = 0;
    // A long mash of every key, then the line typed properly from wherever it got to.
    for (; pressed < 200; pressed++) {
      scorer.press({ key: 'asdfjkl; '.charAt(pressed % 9), t: pressed, helped: false });
    }
    for (; scorer.cursor < text.length; pressed++) {
      scorer.press({ key: text.charAt(scorer.cursor), t: pressed, helped: false });
    }
    const typing = performance.now() - started;
    scorer.finish();
    expect(typing / pressed).toBeLessThan(1);
    expect(performance.now() - started - typing).toBeLessThan(50);
  });
});
