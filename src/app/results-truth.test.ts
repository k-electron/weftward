/** Things the crossing screen and its results once said that were not so. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TUTORIAL } from '../content/tutorial.ts';
import { KEYS } from '../core/layout.ts';
import { newRecord } from '../core/learner/record.ts';
import type { LearnerRecord } from '../core/types.ts';
import { clock } from './clock.ts';
import { type Session, startSession } from './crossing.ts';
import { newProfile } from './document.ts';
import { lastResult, profile } from './store.ts';

const HOUR = 3_600_000;
let keydown: (e: unknown) => void = () => {};
let session: Session;
let at = 0;

beforeAll(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', {
    addEventListener: (_: string, listener: typeof keydown) => {
      keydown = listener;
    },
    removeEventListener: () => {},
  });
  vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {} });
});
afterEach(() => {
  session.destroy();
  lastResult.value = null;
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function press(code: string): void {
  at += 300;
  keydown({ code, timeStamp: at, preventDefault: () => {} });
}

interface Setup {
  learner?: Partial<LearnerRecord>;
  tips?: string[];
  crossings?: number;
  practiceLevel?: number;
}

const without = (...ids: string[]) => TUTORIAL.map((s) => s.id).filter((id) => !ids.includes(id));

/** A crossing by someone at isle 3 who knows the keys, resting `restHours` since the last press. */
function open(restHours: number, setup: Setup = {}): Session {
  const learner = {
    ...newRecord(),
    level: 3,
    sitting: 2,
    lastPressAt: clock.now() - restHours * HOUR - 1000,
    stars: { 1: 2, 2: 2 },
    passed: [1, 2],
  };
  for (const key of Object.values(learner.keys)) {
    const known = Array(20).fill(true);
    Object.assign(key, { last: known, sittingFirst: known, solid: true, judged: 40, clean: 40 });
  }
  const fresh = newProfile(0, { reduceMotion: false, highContrast: false });
  profile.value = {
    ...fresh,
    learner: { ...learner, ...setup.learner },
    game: { ...fresh.game, tips: setup.tips ?? without(), crossings: setup.crossings ?? 0 },
  };
  session = startSession(setup.practiceLevel);
  return session;
}

/** Types every line right, putting cards away, until the results are ready. */
function cross(): void {
  const { view } = session;
  press('KeyF');
  press('KeyJ');
  for (let i = 0; i < 40 && !lastResult.value; i++) {
    vi.advanceTimersByTime(1000);
    if (view.value.phase === 'card') session.carryOn();
    else if (view.value.phase === 'draft') session.skip();
    else for (const char of view.value.text) press(KEYS[char]?.code as string);
    vi.advanceTimersByTime(3000);
  }
}

const card = () => session.view.value.tip?.title;

describe('the word about kept keys', () => {
  const unread = without('tut-kept');

  it('is not said on a later visit while the lines still have their help', () => {
    const { view } = open(0, { tips: unread });
    expect(view.value.cold).toBe(false);
    expect(card()).not.toBe('Kept keys');
  });

  it('is said at the first crossing that opens cold, whatever else is waiting to be said', () => {
    for (const tips of [unread, without('tut-kept', 'tut-sum')]) {
      const { view } = open(5, { tips, crossings: 3 });
      expect(view.value.cold).toBe(true);
      expect(card()).toBe('Kept keys');
      session.destroy();
    }
    // The charms' own card would take this crossing's one new idea, so the first pick waits.
    open(5, { tips: without('tut-kept', 'tut-voyage'), crossings: 3 });
    expect(card()).toBe('Kept keys');
  });
});

describe('the results of practice', () => {
  it('ask nothing for an isle already passed', () => {
    open(0, { practiceLevel: 2 });
    cross();
    expect(lastResult.value?.summary.requirements).toEqual([]);
    expect(lastResult.value?.asked).toEqual([]);
  });

  it('still say what an isle not yet passed wants', () => {
    open(0, { practiceLevel: 2, learner: { passed: [1], stars: { 1: 2, 2: 1 } } });
    cross();
    expect(lastResult.value?.summary.requirements.length).toBeGreaterThan(0);
  });
});
