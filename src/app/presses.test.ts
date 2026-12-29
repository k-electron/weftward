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
import { heldCharms } from './voyage.ts';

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

/** A crossing by someone who knows every key. Charms are dealt only with `crossings` behind them. */
function open(
  change: Partial<LearnerRecord> = {},
  tips = TUTORIAL.map((s) => s.id),
  crossings = 0,
): Session {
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
    game: { ...fresh.game, tips, crossings },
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

  it('counts a key that skips the pull when it is the new line’s first letter', () => {
    const { view } = open();
    home();
    for (const char of view.value.text) press(codeOf(char));
    // The new line isn't on screen yet, so find it by trying the letters it can start with.
    const first = view.value.text;
    for (const key of ['f', 'j', 'd', 'k']) {
      press(codeOf(key));
      if (view.value.text !== first) break;
    }
    expect(view.value.cursor).toBeLessThanOrEqual(1);
    expect(view.value.cursor === 1).toBe(view.value.thread === 1);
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
    expect(tips()).not.toContain('tut-weave');

    vi.advanceTimersByTime(700);
    press('Space');
    expect(view.value).toMatchObject({ phase: 'typing', cursor: 0, tip: null });
    expect(view.value.text).not.toBe(first);
    expect(tips()).toContain('tut-weave');
  });

  it('puts a card up before the F and J prompt, which F and J do not clear', () => {
    const { view } = open({ level: 8 }, [], 5);
    const tips = () => profile.value?.game.tips ?? [];
    session.take(view.value.cards?.[0]?.charm.id as CharmId);
    vi.advanceTimersByTime(700);
    home();
    expect(view.value.phase).toBe('card');
    expect(tips()).not.toContain('tut-silent');

    vi.advanceTimersByTime(700);
    press('Space');
    expect(view.value).toMatchObject({ phase: 'ready', tip: null });
    expect(tips()).toContain('tut-silent');
  });

  it('brings in one new idea a crossing, and leaves the rest for later', () => {
    // Three are due: quiet misses, the score, and then loose knots.
    const session = open({ level: 8 }, ['tut-sum', 'tut-knots', 'tut-voyage'], 5);
    const { view } = session;
    session.take(view.value.cards?.[0]?.charm.id as CharmId);
    vi.advanceTimersByTime(700);
    press('Space');
    home();
    // The one before the first line.
    let shown = 1;
    for (let line = 0; line < 6 && view.value.phase !== 'ending'; line++) {
      for (const char of view.value.text) press(codeOf(char));
      vi.advanceTimersByTime(1000);
      if (view.value.phase !== 'card') continue;
      shown++;
      session.carryOn();
    }
    expect(shown).toBe(1);
    expect(profile.value?.game.tips).not.toContain('tut-weave');
  });

  it('deals no charm before Tension, which the cards speak of, has been explained', () => {
    const tips = TUTORIAL.map((s) => s.id).filter((id) => id !== 'tut-sum');
    expect(open({}, tips, 5).view.value.phase).not.toBe('draft');
  });

  it('gives one pick a crossing, and keeps the charms until the learner has rested', () => {
    const first = open({}, undefined, 5);
    // The isle's new keys are on the ready screen first, and the pick follows.
    expect(first.view.value.phase).toBe('ready');
    home();
    expect(first.view.value.phase).toBe('draft');
    const taken = first.view.value.cards?.[0]?.charm.id as CharmId;
    first.take(taken);
    first.destroy();
    const saved = profile.value as NonNullable<typeof profile.value>;

    // Left early and begun again: the charm is kept, and no second pick comes of it.
    session = startSession();
    expect(session.view.value.phase).not.toBe('draft');
    expect(session.view.value.charms.map((c) => c.id)).toEqual([taken]);
    expect(heldCharms(saved, clock.now()).map((c) => c.id)).toEqual([taken]);

    // A finished crossing later there is another pick.
    session.destroy();
    profile.value = { ...saved, game: { ...saved.game, crossings: 6 } };
    session = startSession();
    home();
    expect(session.view.value.phase).toBe('draft');

    // After a rest the set is new.
    session.destroy();
    clock.offset = 5 * HOUR;
    expect(heldCharms(saved, clock.now())).toEqual([]);
    session = startSession();
    expect(session.view.value.charms).toEqual([]);
  });
});
