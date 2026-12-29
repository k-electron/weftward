import { describe, expect, it } from 'vitest';
import { loadPhase } from '../core/index.ts';
import { ALL } from '../core/layout.ts';
import { newRecord } from '../core/learner/record.ts';
import { createTypist, KINDS } from '../core/sim/learner.ts';
import { playRun } from '../core/sim/play.ts';
import type { KeyRecord, LearnerRecord, RunSummary } from '../core/types.ts';
import { DRAFT_AFTER } from '../game/crossing.ts';
import { pickTip, TIPS, type TipContext } from './advisor.ts';
import { almanac, SECTIONS } from './almanac.ts';
import { homeIsles, ISLES } from './isles.ts';
import { nextPage, PAGES, turnsUp } from './pages.ts';
import { STRANDS } from './strands.ts';
import { TUTORIAL, type TutorialTrigger, tutorialSteps } from './tutorial.ts';

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Every string a player could read. */
function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

const phase = loadPhase();
const BOOK = almanac(phase, phase.levels.length);
const EVERYTHING = strings([ISLES, STRANDS, PAGES, TUTORIAL, TIPS, BOOK]);
/** The isle where pace first counts. */
const PACED = phase.levels.findIndex((l) => l.pass.pace !== undefined) + 1;
const PACE_TALK =
  /\b(speed|fast|faster|slow|slower|quick|quickly|pace|wpm|words a minute|soft beat)\b/i;

describe('content', () => {
  it('has unique ids', () => {
    for (const set of [PAGES, TUTORIAL, TIPS, BOOK]) {
      expect(new Set(set.map((item) => item.id)).size).toBe(set.length);
    }
  });

  it('brings every isle home once the phase is done, those travelled on from too', () => {
    const passed = [1, 2, 3, 4, 5, 6, 9, 10];
    expect(homeIsles({ ...record(), passed })).not.toContain(7);
    expect(homeIsles({ ...record(), passed, phaseDone: true })).toHaveLength(ISLES.length);
  });

  it('covers every level and key', () => {
    expect(ISLES.map((i) => i.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ISLES.map((i) => i.guardian.rank)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(STRANDS.map((s) => s.key).sort()).toEqual([...ALL].sort());
  });

  it('links only to almanac entries that exist, and fills every section', () => {
    const ids = new Set(BOOK.map((e) => e.id));
    for (const entry of BOOK) {
      for (const id of entry.seeAlso) expect(ids.has(id), `${entry.id} -> ${id}`).toBe(true);
    }
    expect(new Set(BOOK.map((e) => e.section))).toEqual(new Set(SECTIONS));
  });

  it('keeps to its lengths', () => {
    for (const step of TUTORIAL) expect(words(step.text), step.id).toBeLessThanOrEqual(40);
    for (const page of PAGES) {
      expect(words(page.text), page.id).toBeGreaterThanOrEqual(60);
      expect(words(page.text), page.id).toBeLessThanOrEqual(110);
    }
    for (const tip of TIPS) {
      expect(words(tip.text), tip.id).toBeLessThanOrEqual(tip.trigger === 'line' ? 12 : 22);
    }
  });

  it('uses no dashes and never claims to see the hands', () => {
    for (const text of EVERYTHING) {
      expect(text).not.toMatch(/[\u2013\u2014]/);
      expect(text).not.toMatch(
        /wrong finger|(we|i) saw your|your finger (was|did)|i can see your/i,
      );
    }
  });

  it('says nothing about pace before the isle that counts it', () => {
    const early = [
      ...TIPS.filter((tip) => (tip.when.levels?.[0] ?? 1) < PACED).map((tip) => tip.text),
      ...strings(almanac(phase, PACED - 1).filter((e) => (e.fromLevel ?? 1) < PACED)),
      ...strings([PAGES, STRANDS]),
    ];
    for (const text of early) expect(text).not.toMatch(PACE_TALK);
    expect(strings(almanac(phase, PACED)).join(' ')).toMatch(/words a minute/);
  });

  // The cards are written out by hand, so they are held to the level file here.
  it('quotes the level file in the tutorial', () => {
    const card = (trigger: TutorialTrigger) => tutorialSteps(trigger, [])[0]?.text ?? '';
    const paced = phase.levels[PACED - 1];
    const check = phase.levels.at(-1);
    expect(card('pace')).toContain(`${paced?.pass.pace} words a minute`);
    expect(card('check')).toContain(`${(check?.pass.score ?? 0) * 100} in 100`);
    expect(card('check')).toContain(`${check?.pass.pace} words a minute`);
  });

  it('keeps what every card says where it can be looked up again', () => {
    const entryFor: Record<string, string> = {
      'tut-welcome': 'glossary',
      'tut-sit': 'start-sit',
      'tut-hands': 'start-home',
      'tut-fingers': 'q-fingers',
      'tut-eyes': 'start-eyes',
      'tut-waits': 'start-slips',
      'tut-pull': 'cross-pull',
      'tut-knots': 'cross-knots',
      'tut-stars': 'cross-stars',
      'tut-gate': 'cross-stars',
      'tut-charms': 'cross-charms',
      'tut-dust': 'market-never-easier',
      'tut-loose': 'learn-loose',
      'tut-kept': 'learn-sittings',
      'tut-silent': 'start-slips',
      'tut-pace': 'learn-no-timer',
      'tut-check': 'learn-sittings',
      'tut-loose-knot': 'cross-loose-knots',
      'tut-marks': 'cross-marks',
    };
    const ids = new Set(BOOK.map((e) => e.id));
    for (const step of TUTORIAL) expect(ids, step.id).toContain(entryFor[step.id]);
  });

  it('tells the almanac reader when charms are dealt', () => {
    const [, ...later] = DRAFT_AFTER;
    const charms = BOOK.find((e) => e.id === 'cross-charms');
    expect(strings(charms).join(' ')).toContain(`after lines ${later.join(' and ')}`);
  });
});

describe('pages and tutorial', () => {
  it('hands out pages in order and holds the last until the phase is done', () => {
    const early = PAGES.filter((p) => !p.last).map((p) => p.id);
    expect(nextPage([], false)).toBe(PAGES[0]);
    expect(nextPage(early, false)).toBeNull();
    expect(nextPage(early, true)?.last).toBe(true);
  });

  // Real learners, played through the whole phase: the story should last about as long as they do.
  it.each(['quick', 'steady', 'levels-at-90'] as const)('lasts a %s learner the phase', (kind) => {
    const typist = createTypist(KINDS[kind], 1);
    let learner = newRecord();
    let now = NOW;
    const found: string[] = [];
    const turned: number[] = [];
    let crossings = 0;
    while (!learner.phaseDone && crossings < 60) {
      now += crossings % 6 === 0 ? 86_400_000 : 360_000;
      learner = playRun(phase, learner, typist, now, crossings).record;
      crossings++;
      const page =
        learner.level >= phase.showsFrom.story ? turnsUp(found, learner, crossings) : null;
      if (page) {
        found.push(page.id);
        turned.push(crossings);
      }
    }
    const story = PAGES.length - 1;
    expect(found.length).toBeGreaterThanOrEqual(story - 2);
    // Not used up early, and never long without one.
    expect(turned.at(-1)).toBeGreaterThanOrEqual(crossings - 3);
    const gaps = turned.map((at, i) => at - (turned[i - 1] ?? at));
    expect(Math.max(...gaps)).toBeLessThanOrEqual(6);
  });

  it('does not repeat a tutorial step', () => {
    const first = tutorialSteps('onboarding', []);
    expect(first.length).toBeGreaterThan(1);
    expect(
      tutorialSteps(
        'onboarding',
        first.map((s) => s.id),
      ),
    ).toEqual([]);
  });
});

const NOW = Date.UTC(2027, 0, 10);

function key(more: Partial<KeyRecord> = {}): KeyRecord {
  return {
    last: [],
    solid: false,
    slipped: false,
    kept: false,
    solidSitting: null,
    sittingFirst: [],
    clean: 50,
    judged: 60,
    wrong: [],
    times: [],
    ...more,
  };
}

function record(more: Partial<LearnerRecord> = {}): LearnerRecord {
  return {
    keys: { f: key(), j: key(), ' ': key() },
    moves: {},
    mixups: {},
    noticed: [],
    sitting: 1,
    runsThisSitting: 0,
    lastPressAt: NOW - 60_000,
    level: 1,
    failedRuns: 0,
    runsAtLevel: 0,
    passed: [],
    stars: {},
    loose: [],
    checkPassed: false,
    phaseDone: false,
    ...more,
  };
}

function summary(more: Partial<RunSummary> = {}): RunSummary {
  return {
    level: 1,
    isle: more.level ?? 1,
    mode: 'level',
    lines: [],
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
    ...more,
  };
}

function context(more: Partial<TipContext> = {}): TipContext {
  return {
    trigger: 'before',
    record: record(),
    game: { tips: [], dust: 10 },
    now: NOW,
    seed: 1,
    ...more,
  };
}

describe('pickTip', () => {
  it('names both keys and fingers of a confused pair', () => {
    const mixups = { 's/d': [false, false, false] };
    const keys = { s: key(), d: key() };
    const tip = pickTip(context({ record: record({ level: 5, mixups, keys }) }));
    expect(tip?.id).toBe('bob-before-mixup');
    expect(tip?.text).toContain('S is your left ring finger');
    expect(tip?.text).toContain('D your left middle finger');
  });

  it('leaves alone a mix-up that has passed, however many old misses it still shows', () => {
    const passed = [false, false, true, true, true, true, true, true, true, true];
    const mixups = { 's/d': passed, 'd/s': passed };
    const keys = { s: key(), d: key() };
    const tip = pickTip(context({ record: record({ level: 5, mixups, keys }) }));
    expect(tip?.text ?? '').not.toContain('swapping');
  });

  it('says nothing about a mix-up with a key the learner has not met', () => {
    const mixups = { 'f/a': [false, false, false] };
    const tip = pickTip(context({ record: record({ mixups }) }));
    expect(tip?.text ?? '').not.toContain('swapping');
  });

  it('talks about the isle being crossed, not the one reached', () => {
    const waiting = record({ level: 10, failedRuns: 2 });
    for (let seed = 0; seed < 12; seed++) {
      const tip = pickTip(context({ record: waiting, isle: 4, seed }));
      expect(tip?.text ?? '').not.toMatch(/No help today|practice changes/);
    }
    expect(pickTip(context({ record: record({ level: 10 }) }))?.text).toMatch(/No help today/);
  });

  it('says the practice changes after two failed runs', () => {
    const tip = pickTip(context({ record: record({ level: 3, failedRuns: 2 }) }));
    expect(tip?.text).toMatch(/practice changes/);
  });

  it('points at the isle with the most stars left when a gate is shut', () => {
    const tip = pickTip(
      context({
        trigger: 'results',
        record: record({ level: 5, passed: [1, 2, 3, 4], stars: { 1: 2, 2: 1, 3: 2, 4: 2 } }),
        summary: summary({
          level: 4,
          outcome: 'passed',
          gate: { level: 5, have: 3, need: 7 },
        }),
      }),
    );
    expect(tip?.id).toMatch(/^bob-results-gate/);
    expect(tip?.text).toContain('The Two Masts');
  });

  it('waits out a cooldown, and keeps line tips rare', () => {
    const line = {
      letters: [],
      clean: 1,
      judged: 10,
      offHome: 1,
      swaps: [],
      duration: 1000,
      wpm: 10,
    };
    const first = pickTip(context({ trigger: 'line', line }));
    expect(first?.id).toMatch(/^bob-line-hand/);
    const tips = [first?.id ?? ''];
    expect(pickTip(context({ trigger: 'line', line, game: { tips, dust: 0 } }))).toBeNull();
    const later = [...tips, 'a', 'b', 'c'];
    const next = pickTip(context({ trigger: 'line', line, game: { tips: later, dust: 0 } }));
    expect(next?.id).not.toBe(first?.id);
  });

  it('only greets someone who has been away', () => {
    expect(pickTip(context({ trigger: 'return' }))).toBeNull();
    const away = context({ trigger: 'return', now: NOW + 3 * 24 * 60 * 60 * 1000 });
    expect(pickTip(away)?.id).toMatch(/^bob-return/);
  });
});
