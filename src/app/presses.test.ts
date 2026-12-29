/** The keys as the crossing screen hands them to the core. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { KEYS } from '../core/layout.ts';
import { newRecord } from '../core/learner/record.ts';
import type { LearnerRecord } from '../core/types.ts';
import { clock } from './clock.ts';
import { type Session, startSession } from './crossing.ts';
import { newProfile } from './document.ts';
import { profile } from './store.ts';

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
  clock.offset = 0;
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function press(code: string): void {
  at += 300;
  keydown({ code, timeStamp: at, preventDefault: () => {} });
}

const codeOf = (char: string) => KEYS[char]?.code as string;

/** A first crossing, so no charms are offered, by someone who knows every key. */
function open(change: Partial<LearnerRecord> = {}): Session {
  const learner = { ...newRecord(), level: 5, sitting: 1, lastPressAt: clock.now() - 1000 };
  learner.stars = { 1: 2, 2: 2, 3: 2, 4: 2 };
  for (const key of Object.values(learner.keys)) {
    const known = Array(20).fill(true);
    Object.assign(key, { last: known, sittingFirst: known, solid: true, judged: 40, clean: 40 });
  }
  const fresh = newProfile(0, { reduceMotion: false, highContrast: false });
  profile.value = { ...fresh, learner: { ...learner, ...change } };
  session = startSession();
  return session;
}

const home = () => {
  press('KeyF');
  press('KeyJ');
};

describe('the crossing screen', () => {
  it('only says to go back once the screen has taken them back', () => {
    const { view } = open();
    home();
    const { text } = view.value;
    // A letter unlike the three after it, so typing those leaves the cursor waiting on it.
    const skip = [...text].findIndex(
      (c, i) => i + 3 < text.length && !text.slice(i + 1, i + 4).includes(c),
    );
    for (const char of text.slice(0, skip)) press(codeOf(char));
    for (const i of [1, 2]) {
      press(codeOf(text[skip + i] as string));
      expect(view.value.message ?? '').not.toContain('Back to');
    }
    press(codeOf(text[skip + 3] as string));
    expect(view.value.message).toContain('Back to');
    expect(view.value.cursor).toBe(skip);
  });

  it('only skips the pull with a key pressed during it', () => {
    const { view } = open();
    home();
    const first = view.value.text;
    for (const char of first) press(codeOf(char));
    expect(view.value.cursor).toBe(first.length);

    press('KeyX');
    expect(view.value.text).not.toBe(first);
    expect(view.value).toMatchObject({ cursor: 0, wrongs: 0 });
    expect(view.value.missed.size).toBe(0);
  });

  it('shows no red and pays no Thread for a letter only a moved hand got wrong', () => {
    const { view } = open();
    home();
    const [first, second] = view.value.text;
    press('KeyG');
    expect(view.value).toMatchObject({ cursor: 0, wrongs: 0 });
    expect(view.value.missed.size).toBe(0);
    press(codeOf(first as string));
    press('CapsLock');
    press(codeOf(second as string));
    expect(view.value).toMatchObject({ cursor: 2, thread: 0 });
  });

  it('deals a cold line to someone who left it open past a break, and dates their presses', () => {
    const { view } = open();
    const shown = view.value.text;
    clock.offset = 5 * HOUR;
    home();
    const cold = view.value.text;
    expect(cold).not.toBe(shown);
    for (const char of cold) press(codeOf(char));
    const { learner } = profile.value as NonNullable<typeof profile.value>;
    expect(learner.sitting).toBe(2);
    expect(Math.abs(learner.lastPressAt - clock.now())).toBeLessThan(1000);
  });
});
