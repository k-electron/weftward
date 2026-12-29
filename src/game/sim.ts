/**
 * A made-up learner who types whole crossings, for tests and for tuning the economy.
 * It speaks to a crossing the way the engine would, and nothing in the app imports it.
 */
import { createRng, type Rng } from '../core/rng.ts';
import type { Key, LinePart, LineScore, PressReply, Requirement } from '../core/types.ts';
import { CHARMS } from './charms.ts';
import { createCrossing } from './crossing.ts';
import { createLoom } from './loom.ts';
import { barFor } from './pull.ts';
import { bankCrossing, buyCharm, buyFinish, buyTown, FINISHES, newGameSave, TOWN } from './shop.ts';
import type { CharmId, Crossing, GameSave } from './types.ts';

/** Typical line length (spaces not counted) and lines a crossing, by level. */
const SIZE = [12, 16, 18, 22, 24, 22, 24, 24, 34, 24];
const LINES = [7, 8, 8, 8, 8, 8, 8, 8, 6, 8];
/** About 22 crossings for Phase 1. */
export const PHASE = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 9, 10, 10];

/** The fewest lines a crossing takes, for the thread's marks and stored bests. */
const FEWEST = 5;
/** Crossings in a made-up visit, after which the learner rests. */
export const VISIT = 4;

export function keysFor(level: number): Key[] {
  return [...['f', 'j'], ...(level > 1 ? ['d', 'k'] : []), ...(level > 2 ? ['s', 'l'] : [])]
    .concat(level > 3 ? ['a', ';'] : [])
    .concat(' ');
}

export interface SimLine {
  parts: LinePart[];
  text: string;
}

export function makeLine(rng: Rng, level: number): SimLine {
  const keys = keysFor(level).filter((k) => k !== ' ');
  const size = SIZE[level - 1] as number;
  const words: string[] = [];
  for (let left = size; left > 0; ) {
    const length = Math.min(left, 2 + rng.int(4));
    words.push(Array.from({ length }, () => rng.pick(keys)).join(''));
    left -= length;
  }
  return {
    parts: words.map((text) => ({ text, kind: 'any' })),
    text: words.join(' '),
  };
}

export const reply = (more: Partial<PressReply>): PressReply => ({
  live: 'right',
  cursor: 0,
  steppedBackTo: null,
  lineDone: false,
  help: { now: [], ifIdle: null },
  sound: false,
  handMoved: false,
  cleanLetter: true,
  ...more,
});

export interface SimPress {
  reply: PressReply;
  expected: Key;
  hit: string;
}

export interface Typist {
  /** Share of letters right first time. */
  accuracy: number;
  /** Share of the right ones typed with help showing. */
  helped: number;
  /** Share of misses noticed at once. */
  noticed: number;
}

export function typeText(rng: Rng, text: string, typist: Typist): SimPress[] {
  const presses: SimPress[] = [];
  for (let i = 0; i < text.length; i++) {
    const expected = text[i] as Key;
    const push = (more: Partial<PressReply>, hit: string = expected) =>
      presses.push({ reply: reply(more), expected, hit });
    const done = { cursor: i + 1, lineDone: i === text.length - 1 };
    if (rng.next() < typist.accuracy) {
      push({ ...done, cleanLetter: rng.next() >= typist.helped });
      continue;
    }
    push({ live: 'wrong', cursor: i, cleanLetter: false }, 'g');
    if (rng.next() >= typist.noticed) {
      push({ live: 'lost', cursor: i, cleanLetter: false }, 'g');
      push({ live: 'lost', cursor: i, cleanLetter: false, steppedBackTo: i }, 'g');
    }
    push({ ...done, cleanLetter: false });
  }
  return presses;
}

const NO_SCORE: LineScore = {
  letters: [],
  clean: 1,
  judged: 0,
  offHome: 0,
  swaps: [],
  duration: 0,
  wpm: 0,
};

const knot = (met: boolean): Requirement => ({
  id: 'solid',
  kind: 'solid',
  label: 'The new keys are solid',
  have: met ? 17 : 14,
  need: 17,
  met,
  notEnough: false,
  missing: [],
});

export function typeLine(
  crossing: Crossing,
  line: SimLine,
  presses: SimPress[],
  met: [boolean, boolean] = [false, false],
) {
  const events = crossing.lineStart(line.parts, line.text);
  for (const p of presses) events.push(...crossing.press(p.reply, p.expected, p.hit));
  events.push(...crossing.lineEnd(NO_SCORE, [knot(met[0])], [knot(met[1])]));
  return events;
}

export type Drafter = 'random' | 'thoughtful';

/** What the held charms weave over one made-up crossing, the same one every time. */
export function worth(
  charms: readonly CharmId[],
  level: number,
  weakestKey: Key | null,
  typist: Typist,
  lines = 7,
): number {
  const rng = createRng(99);
  const loom = createLoom(weakestKey);
  loom.state.charms = [...charms];
  for (let i = 0; i < lines; i++) {
    const line = makeLine(rng, level);
    loom.lineStart(line.parts, line.text);
    for (const p of typeText(rng, line.text, typist)) loom.press(p.reply, p.expected, p.hit);
    loom.lineEnd();
  }
  return loom.state.weave;
}

export interface CrossingRun {
  dust: number;
  weave: number;
  lines: number[];
  heldBest: Record<number, number>;
  spawned: number;
  felled: number;
  /** Marks passed on the thread. */
  marks: number;
  rate: number | null;
  /** Held at the end, to carry to the next crossing of the visit. */
  charms: CharmId[];
}

export function runCrossing(opts: {
  level: number;
  seed: number;
  save: GameSave;
  drafter: Drafter;
  passed?: boolean;
  /** Whether charms are dealt yet. */
  charms?: boolean;
  /** Held from earlier crossings of this visit. */
  held?: readonly CharmId[];
}): CrossingRun {
  const { level, seed, save, drafter, passed = false, charms = true, held = [] } = opts;
  const rng = createRng(seed * 7 + 1);
  const keys = keysFor(level);
  const weakestKey = rng.pick(keys.filter((k) => k !== ' '));
  const typist = { accuracy: 0.85 + rng.next() * 0.1, helped: 0.03, noticed: 0.75 };
  const crossing = createCrossing({
    level,
    seed,
    charmsKnown: save.charmsKnown,
    town: save.town,
    keysInPlay: keys,
    weakestKey,
    fewest: FEWEST,
    held,
    pick: charms,
    ...(save.isleHeld ? { bests: save.isleHeld } : {}),
    rateFor: (n) => barFor(save.isleMarks ?? {}, level, n),
  });
  const offer = crossing.draft();
  if (offer) {
    const full = crossing.full;
    const now = crossing.loom.charms;
    const options = offer.flatMap((c): { id: CharmId; drop?: CharmId; set: CharmId[] }[] =>
      full
        ? now.map((drop) => ({ id: c.id, drop, set: now.map((h) => (h === drop ? c.id : h)) }))
        : [{ id: c.id, set: [...now, c.id] }],
    );
    if (drafter === 'random') {
      const pick = rng.pick(options);
      crossing.take(pick.id, pick.drop);
    } else {
      const value = (set: readonly CharmId[]) => worth(set, level, weakestKey, typist);
      const best = options
        .map((o) => ({ ...o, v: value(o.set) }))
        .reduce((a, b) => (b.v > a.v ? b : a));
      if (full && value(now) >= best.v) crossing.skip();
      else crossing.take(best.id, best.drop);
    }
  }
  const lines: number[] = [];
  let spawned = 0;
  const count = LINES[level - 1] as number;
  for (let n = 0; n < count; n++) {
    const before = crossing.loom.weave;
    const line = makeLine(rng, level);
    const events = typeLine(crossing, line, typeText(rng, line.text, typist), [
      false,
      passed && n === count - 1,
    ]);
    for (const e of events) if (e.type === 'spawn') spawned += e.moths.length;
    lines.push(crossing.loom.weave - before);
  }
  const result = crossing.finish({
    outcome: passed ? 'passed' : 'keep going',
    requirements: [],
  });
  return {
    dust: result.dust,
    weave: result.weave,
    heldBest: result.heldBest,
    lines,
    spawned,
    felled: result.felled,
    marks: crossing.marks?.passed ?? 0,
    rate: result.rate,
    charms: crossing.loom.charms,
  };
}

/** Buys the cheapest thing on any shelf until nothing more can be had. */
export function shop(save: GameSave, passed: number[]): { save: GameSave; bought: string[] } {
  const shelves = [
    ...CHARMS.map((item) => ({ item, buy: (s: GameSave) => buyCharm(s, item.id) })),
    ...TOWN.map((item) => ({ item, buy: (s: GameSave) => buyTown(s, item.id, passed) })),
    ...FINISHES.map((item) => ({ item, buy: (s: GameSave) => buyFinish(s, item.id, passed) })),
  ].sort((a, b) => a.item.cost - b.item.cost);
  const bought: string[] = [];
  for (let next = save; ; ) {
    const shelf = shelves.find((s) => s.buy(next) !== next);
    if (!shelf) return { save: next, bought };
    next = shelf.buy(next);
    bought.push(shelf.item.id);
  }
}

export interface PhaseRow extends CrossingRun {
  crossing: number;
  level: number;
  bought: string[];
  left: number;
}

/** Two phases' worth of crossings, spending as it goes. The second replays the whole home row. */
export function runPhases(
  seed: number,
  drafter: Drafter,
  /** Finished crossings before charms are dealt, as the level file has it. */
  charmsAfter: number,
  crossings = PHASE.length * 2,
): PhaseRow[] {
  let save = newGameSave();
  const passed: number[] = [];
  let held: CharmId[] = [];
  return Array.from({ length: crossings }, (_, i) => {
    const level = PHASE[i] ?? 10;
    const passes = i < PHASE.length && PHASE[i + 1] !== level;
    const charms = i >= charmsAfter;
    if (i % VISIT === 0) held = [];
    const run = runCrossing({
      level,
      seed: seed + i,
      save,
      drafter,
      passed: passes,
      charms,
      held,
    });
    held = run.charms;
    if (passes) passed.push(level);
    save = bankCrossing(save, {
      level,
      rate: run.rate,
      held: run.charms.length,
      heldBest: run.heldBest,
      dust: run.dust,
      weave: run.weave,
      bestLine: Math.max(...run.lines),
    });
    const spent = shop(save, passed);
    save = spent.save;
    return { ...run, crossing: i + 1, level, bought: spent.bought, left: save.dust };
  });
}
