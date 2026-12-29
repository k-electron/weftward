/** The keys as the crossing screen hands them to the core. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TUTORIAL } from '../content/tutorial.ts';
import { KEYS } from '../core/layout.ts';
import { newRecord } from '../core/learner/record.ts';
import type { LearnerRecord } from '../core/types.ts';
import type { CharmId } from '../game/types.ts';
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

/** A crossing on an isle before charms, by someone who knows every key. */
function open(change: Partial<LearnerRecord> = {}, tips = TUTORIAL.map((s) => s.id)): Session {
  const learner = { ...newRecord(), level: 2, sitting: 1, lastPressAt: clock.now() - 1000 };
  learner.stars = { 1: 2 };
  for (const key of Object.values(learner.keys)) {
    const known = Array(20).fill(true);
    Object.assign(key, { last: known, sittingFirst: known, solid: true, judged: 40, clean: 40 });
  }
  const fresh = newProfile(0, { reduceMotion: false, highContrast: false });
  profile.value = {
    ...fresh,
    learner: { ...learner, ...change },
    game: { ...fresh.game, tips },
  };
  session = startSession();
  return session;
}

const home = () => {
  press('KeyF');
  press('KeyJ');
};

describe('the crossing screen', () => {
  it('only says to go back once the screen has taken them back', () => {
    // A letter unlike the three after it, which are not doubled either: a double could be one wrong
    // key hit twice, and then the game rightly just waits. Lines are dealt at random, so look for one.
    const spot = (text: string) =>
      [...text].findIndex((c, i) => {
        const [a, b, d] = text.slice(i + 1, i + 4);
        return d !== undefined && ![a, b, d].includes(c) && a !== b && b !== d;
      });
    let { view } = open();
    while (spot(view.value.text) < 0) {
      session.destroy();
      ({ view } = open());
    }
    home();
    const { text } = view.value;
    const skip = spot(text);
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

  it('counts a card as read only once it is put away, and keys typed on do not do that', () => {
    const { view } = open({}, []);
    const tips = () => profile.value?.game.tips ?? [];
    home();
    const first = view.value.text;
    expect(view.value.explained).toMatchObject({ pull: false, knots: false });
    for (const char of first) press(codeOf(char));
    vi.advanceTimersByTime(1000);
    // Between lines: the finished line stays up under the card.
    expect(view.value).toMatchObject({ phase: 'card', text: first, cursor: first.length });
    expect(view.value.explained.pull).toBe(true);

    // Still typing, 300 ms apart.
    for (const code of ['KeyF', 'KeyJ', 'Space']) press(code);
    expect(view.value.phase).toBe('card');
    expect(tips()).not.toContain('tut-pull');

    vi.advanceTimersByTime(700);
    press('Space');
    expect(view.value).toMatchObject({ phase: 'typing', cursor: 0, tip: null });
    expect(view.value.text).not.toBe(first);
    expect(tips()).toContain('tut-pull');
  });

  it('puts a card up before the F and J prompt, which F and J do not clear', () => {
    const { view } = open({ level: 8 }, []);
    const tips = () => profile.value?.game.tips ?? [];
    session.take(view.value.cards?.[0]?.id as CharmId);
    vi.advanceTimersByTime(700);
    home();
    expect(view.value.phase).toBe('card');
    expect(tips()).not.toContain('tut-silent');

    vi.advanceTimersByTime(700);
    press('Space');
    expect(view.value).toMatchObject({ phase: 'ready', tip: null });
    expect(tips()).toContain('tut-silent');
  });

  it('shows at most two cards in a crossing', () => {
    // Three are due: quiet misses, the score, and then loose knots.
    const session = open({ level: 8 }, ['tut-knots', 'tut-charms']);
    const { view } = session;
    session.take(view.value.cards?.[0]?.id as CharmId);
    vi.advanceTimersByTime(700);
    press('Space');
    home();
    // The one before the first line.
    let shown = 1;
    for (let line = 0; line < 6 && view.value.phase !== 'ending'; line++) {
      if (view.value.phase === 'draft') session.take(view.value.cards?.[0]?.id as CharmId);
      for (const char of view.value.text) press(codeOf(char));
      vi.advanceTimersByTime(1000);
      if (view.value.phase !== 'card') continue;
      shown++;
      session.carryOn();
    }
    expect(shown).toBe(2);
    expect(view.value.explained).toMatchObject({ pull: true });
  });
});
