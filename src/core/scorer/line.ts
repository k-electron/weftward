/**
 * Judges one line as it is typed. The cursor waits on a wrong key; the live reading says when the
 * learner has lost their place, and `finish` charges each slip once.
 */
import type { LetterVerdict, LineScore, LineScorer, LiveResult, Press } from '../types.ts';
import { cleanShare, isOffHome, swapsIn, wordsPerMinute } from './measures.ts';
import { advance, best, type Positions, type Step, startPositions } from './reading.ts';

export function createLineScorer(text: string, opts: { stepIn: number }): LineScorer {
  let cursor = 0;
  let reached = 0;
  let positions: Positions = startPositions();
  let offHome = 0;
  /** Letters that were waiting when Caps Lock was pressed. */
  const capsAt = new Set<number>();
  let firstAt: number | null = null;
  let lastAt = 0;
  let acceptedAt: number | null = null;
  let arrived = true;
  /** Time to the first press at each letter: on the first visit, and on the latest. */
  const firstMs: (number | undefined)[] = [];
  const latestMs: (number | undefined)[] = [];

  function press({ key, t, helped }: Press): LiveResult {
    const lineDone = cursor >= text.length;
    const still: LiveResult = { live: 'wrong', cursor, steppedBackTo: null, lineDone };
    if (lineDone) return still;
    const moved = isOffHome(key, text);
    if (moved) offHome++;
    // Backspace, Caps Lock, Shift and the like are not tries at a letter.
    if (key.length !== 1) {
      if (moved) capsAt.add(cursor);
      return still;
    }

    firstAt ??= t;
    lastAt = t;
    if (arrived) {
      const ms = acceptedAt === null ? 0 : t - acceptedAt;
      firstMs[cursor] ??= ms;
      latestMs[cursor] = ms;
      arrived = false;
    }

    const at = cursor;
    const right = key === text[at];
    positions = advance(text, positions, at, key, helped);
    if (right) {
      acceptedAt = t;
      cursor++;
      reached = Math.max(reached, cursor);
      arrived = true;
    }

    const reading = best(positions);
    let steppedBackTo: number | null = null;
    if (reading.missed !== null && reading.astray >= opts.stepIn) {
      steppedBackTo = Math.min(reading.missed, cursor);
      cursor = steppedBackTo;
      arrived = true;
      positions = positions.map((p) => p && { ...p, astray: 0 });
    }

    let live: LiveResult['live'] = 'right';
    if (steppedBackTo !== null) live = 'lost';
    else if (!right) live = reading.astray >= 2 ? 'lost' : 'wrong';
    return { live, cursor, steppedBackTo, lineDone: cursor >= text.length };
  }

  function finish(): LineScore {
    const steps: Step[] = [];
    for (let s = best(positions).step; s; s = s.prev) steps.push(s);
    steps.reverse();

    const slips: (number[] | undefined)[] = [];
    steps.forEach((s, i) => {
      for (const index of [s.skipped, s.fit ? null : s.aim]) {
        if (index === null) continue;
        slips[index] ??= [];
        slips[index].push(i);
      }
    });
    /** The press each letter was last accepted on. */
    const accepted: (Step | undefined)[] = [];
    for (const step of steps) if (step.key === text[step.cursor]) accepted[step.cursor] = step;

    const letters: LetterVerdict[] = [];
    for (let index = 0; index < text.length; index++) {
      const own = slips[index] ?? [];
      if (index >= reached && own.length === 0) continue;
      const first = own.find((i) => {
        const s = steps[i] as Step;
        // A hand that has moved says nothing about whether the letter is known.
        if (s.skipped !== index && isOffHome(s.key, text)) return false;
        // Help was only showing for the letter the screen was waiting on.
        return !(s.helped && s.cursor === index);
      });
      const tries = own.filter((i) => {
        const s = steps[i] as Step;
        return !s.fit && s.aim === index;
      }).length;
      const letter: LetterVerdict = {
        index,
        key: text[index] as string,
        verdict: 'clean',
        tries,
        pressesLost: 0,
        ms: (first === undefined ? latestMs[index] : firstMs[index]) ?? 0,
      };
      if (first !== undefined) {
        const s = steps[first] as Step;
        const lost = pressesAstray(steps, first);
        letter.verdict = 'missed';
        letter.pressesLost = lost;
        if (s.skipped === index) letter.slip = lost >= 2 ? 'skipped' : 'unsure';
        else {
          letter.slip = 'wrong key';
          letter.hit = s.key;
        }
      } else {
        const on = accepted[index];
        // Help, a moved hand, or a key that only landed by luck while astray: it counts neither way.
        const excused = own.length > 0 || capsAt.has(index);
        if (excused || !on || on.helped || on.aim !== index) letter.verdict = 'helped';
      }
      letters.push(letter);
    }

    const duration = firstAt === null ? 0 : lastAt - firstAt;
    return {
      letters,
      ...cleanShare(letters),
      offHome,
      swaps: swapsIn(letters),
      duration,
      wpm: wordsPerMinute(reached, duration),
    };
  }

  return {
    get cursor() {
      return cursor;
    },
    press,
    finish,
  };
}

/** Right keys in the wrong place from this press until they were back at the waiting letter. */
function pressesAstray(steps: readonly Step[], from: number): number {
  let count = 0;
  for (let i = from; i < steps.length; i++) {
    const s = steps[i] as Step;
    if (i > from && s.aim === s.cursor) break;
    if (s.fit && s.aim !== s.cursor) count++;
  }
  return count;
}
