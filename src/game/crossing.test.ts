import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng.ts';
import type { Requirement, RunSummary } from '../core/types.ts';
import { charmById } from './charms.ts';
import { type CrossingOptions, createCrossing } from './crossing.ts';
import { newGameSave } from './shop.ts';
import { keysFor, makeLine, type SimPress, type Typist, typeLine, typeText } from './sim.ts';
import type { Crossing, GameEvent } from './types.ts';

const options = (more: Partial<CrossingOptions> = {}): CrossingOptions => ({
  level: 1,
  seed: 3,
  charmsKnown: newGameSave().charmsKnown,
  town: [],
  keysInPlay: keysFor(1),
  weakestKey: 'j',
  ...more,
});

const typist: Typist = { accuracy: 0.9, helped: 0.05, noticed: 0.7 };

const ended = (outcome: RunSummary['outcome'], requirements: Requirement[] = []) => ({
  outcome,
  requirements,
});

/** Plays lines, taking the first charm offered. */
function play(crossing: Crossing, lines: number, level = 1) {
  const rng = createRng(11);
  const events: GameEvent[] = [];
  const drafts: string[][] = [];
  for (let n = 0; n < lines; n++) {
    const offer = crossing.draft();
    if (offer) {
      drafts.push(offer.map((c) => c.id));
      crossing.take((offer[0] as (typeof offer)[number]).id);
    }
    const line = makeLine(rng, level);
    events.push(...typeLine(crossing, line, typeText(rng, line.text, typist)));
  }
  return { events, drafts };
}

describe('drafts', () => {
  it('always offers distinct, usable, new charms at level 1', () => {
    for (let seed = 0; seed < 200; seed++) {
      const crossing = createCrossing(options({ seed, town: ['bow-window'] }));
      const { drafts } = play(crossing, 7);
      expect(drafts).toHaveLength(3);
      for (const [n, offer] of drafts.entries()) {
        expect(new Set(offer).size).toBe(4);
        const held = crossing.loom.charms.slice(0, n);
        for (const id of offer) {
          expect(held).not.toContain(id);
          for (const key of charmById(id)?.needs ?? []) expect(keysFor(1)).toContain(key);
        }
      }
    }
  });

  it('comes before lines 1, 3 and 5, and holds still until one is taken', () => {
    const crossing = createCrossing(options());
    const first = crossing.draft();
    expect(first).toHaveLength(3);
    expect(crossing.draft()).toEqual(first);
    crossing.take('not-offered');
    expect(crossing.loom.charms).toEqual([]);
    const due: number[] = [];
    for (let line = 0; line < 8; line++) {
      if (crossing.draft()) due.push(line);
      play(crossing, 1);
    }
    expect(due).toEqual([0, 2, 4]);
  });

  it('deals different charms from the time before, while there are enough', () => {
    const { charmsKnown } = newGameSave();
    for (let seed = 0; seed < 100; seed++) {
      const first = createCrossing(options({ seed, charmsKnown }));
      const opening = (first.draft() ?? []).map((c) => c.id);
      const next = createCrossing(options({ seed: seed + 500, lastOpening: opening }));
      const again = (next.draft() ?? []).map((c) => c.id);
      expect(again.filter((id) => opening.includes(id))).toEqual([]);
      next.take(again[0] as string);
      play(next, 2);
      expect((next.draft() ?? []).filter((c) => again.includes(c.id))).toEqual([]);
    }
  });

  it('rerolls once, only with the spinning house', () => {
    const plain = createCrossing(options());
    plain.draft();
    expect(plain.reroll()).toBeNull();

    const spun = createCrossing(options({ town: ['spinning-house'] }));
    spun.draft();
    const again = spun.reroll();
    expect(again).toEqual(spun.draft());
    expect([spun.rerolls, spun.reroll()]).toEqual([0, null]);
  });
});

describe('a crossing', () => {
  it('replays the same from the same seed', () => {
    const run = (seed: number) => play(createCrossing(options({ seed })), 7);
    expect(run(5)).toEqual(run(5));
    expect(run(5)).not.toEqual(run(6));
  });

  it('counts the dust and moths it reports', () => {
    const crossing = createCrossing(options({ town: ['sieve-shed'] }));
    const { events } = play(crossing, 7);
    const felled = events.flatMap((e) => (e.type === 'felled' ? [e] : []));
    const dust = felled.reduce((n, e) => n + e.dust, 0);
    expect(dust).toBe(crossing.dust);
    expect(crossing.finish(ended('keep going'))).toMatchObject({
      dust,
      weave: crossing.loom.weave,
      felled: felled.reduce((n, e) => n + e.moths.length, 0),
    });
  });

  it('lets moths fly off without taking any dust back', () => {
    const crossing = createCrossing(options());
    play(crossing, 1);
    const before = crossing.dust;
    crossing.lineStart([{ text: 'fjfjfj', kind: 'any' }], 'fjfjfj');
    expect(crossing.moths.length).toBeGreaterThan(0);
    const wrong: SimPress = typeText(createRng(1), 'f', { ...typist, accuracy: 0 })[0] as SimPress;
    const events: GameEvent[] = [];
    for (let i = 0; i < 200; i++) events.push(...crossing.press(wrong.reply, 'f', 'g'));
    expect(events.some((e) => e.type === 'escaped')).toBe(true);
    expect(crossing.moths).toHaveLength(0);
    expect(crossing.dust).toBe(before);
  });

  const knot = (id: string, met: boolean, kind: Requirement['kind'] = 'moves'): Requirement => ({
    id,
    kind,
    label: id,
    have: met ? 17 : 14,
    need: 17,
    met,
    notEnough: false,
    missing: [],
  });
  const score = { letters: [], clean: 1, judged: 0, offHome: 0, swaps: [], duration: 0, wpm: 0 };

  /** One line that leaves the knots as given. */
  function line(crossing: Crossing, before: Requirement[], after: Requirement[], last = false) {
    crossing.lineStart([{ text: 'fjfj', kind: 'any' }], 'fjfj');
    return crossing
      .lineEnd(score, before, after, last)
      .flatMap((e) => (e.type === 'knot' ? [e.requirement.id] : [e.type]))
      .filter((t) => t !== 'pull' && t !== 'felled');
  }

  it('unties each knot once, keeps it loose, and says when all of them are', () => {
    const crossing = createCrossing(options());
    const none = [knot('a', false), knot('b', false)];
    expect(line(crossing, none, [knot('a', true), knot('b', false)])).toEqual(['a']);
    // 'a' is lost again while 'b' comes loose: not every knot holds, so no signal yet.
    const swapped = [knot('a', false), knot('b', true)];
    expect(line(crossing, none, swapped)).toEqual(['b']);
    expect(crossing.knots.map((r) => r.met)).toEqual([true, true]);
    const both = [knot('a', true), knot('b', true)];
    expect(line(crossing, swapped, both)).toEqual(['allLoose']);
    expect(line(crossing, both, both)).toEqual([]);
    expect(crossing.finish(ended('keep going', swapped)).retied).toEqual([swapped[0]]);
  });

  it('shows a key that really slips as undone, whatever it showed before', () => {
    const crossing = createCrossing(options());
    const held = [knot('solid:d', true, 'solid')];
    const lost = [knot('solid:d', false, 'solid')];
    line(crossing, held, held);
    line(crossing, held, lost);
    expect(crossing.knots.map((r) => r.met)).toEqual([false]);
  });

  it('says nothing about finishing once the run is over, or on a replay', () => {
    const met = [knot('a', true)];
    const open = [knot('a', false)];
    expect(line(createCrossing(options()), open, met, true)).toEqual(['a']);
    expect(line(createCrossing(options({ practice: true })), open, met)).toEqual(['a']);
  });

  it('sends the guardian off only at a finish that wins the isle, with every moth left', () => {
    const goes = (outcome: RunSummary['outcome'], finalIsle: boolean) => {
      const crossing = createCrossing(options({ finalIsle }));
      line(crossing, [], [knot('a', true)]);
      const out = crossing.moths.reduce((n, m) => n + m.dust, 0);
      const before = crossing.dust;
      const haul = crossing.finish(ended(outcome));
      const gone = haul.events.some((e) => e.type === 'guardianLeaves');
      if (gone) {
        expect(crossing.moths).toHaveLength(0);
        expect(haul.dust).toBe(before + out);
      }
      return gone;
    };
    expect(goes('passed', false)).toBe(true);
    expect(goes('phase done', true)).toBe(true);
    // The last isle's guardian waits for the whole phase.
    expect(goes('passed', true)).toBe(false);
    expect(goes('keep going', false)).toBe(false);
    expect(goes('travels on', false)).toBe(false);
  });
});

describe('the size of a line', () => {
  it('calls no line a new best on a first visit, and can call a poor one small', () => {
    const sizes = (more: Partial<CrossingOptions>, accuracy: number) => {
      const crossing = createCrossing(options(more));
      const rng = createRng(5);
      return Array.from({ length: 6 }, () => {
        const line = makeLine(rng, 1);
        const events = typeLine(crossing, line, typeText(rng, line.text, { ...typist, accuracy }));
        return events.find((e) => e.type === 'pull')?.size;
      });
    };
    expect(sizes({}, 0.95)).not.toContain('best');
    expect(sizes({ bestLine: 500, held: { 1: { 0: 500 } } }, 0.3)).toContain('small');
  });
});

describe('the marks', () => {
  it('only ever fill, ring once each, and are not there with nothing to go by', () => {
    const crossing = createCrossing(options({ level: 2, rate: 20, fewest: 4 }));
    let filled = 0;
    const rung: number[] = [];
    for (let n = 0; n < 8; n++) {
      const { events } = play(crossing, 1, 2);
      for (const event of events) if (event.type === 'mark') rung.push(event.index);
      expect(crossing.marks?.filled).toBeGreaterThanOrEqual(filled);
      filled = crossing.marks?.filled ?? 0;
    }
    expect(rung).toEqual([0, 1, 2]);
    expect(createCrossing(options()).marks).toBeNull();
  });
});

describe('the swarm', () => {
  it('never crowds the sky, and lets the ones left drift off at the next line', () => {
    const crossing = createCrossing(options({ level: 9 }));
    const rng = createRng(4);
    const missed: Typist = { accuracy: 0.3, helped: 0, noticed: 0.2 };
    for (let n = 0; n < 6; n++) {
      const line = makeLine(rng, 9);
      typeLine(crossing, line, typeText(rng, line.text, missed));
      expect(crossing.moths.length).toBeLessThanOrEqual(8);
    }
  });
});

describe('a sitting that opens with cold lines', () => {
  it('deals the first charms after them', () => {
    const crossing = createCrossing(options({ warmup: 2 }));
    expect(crossing.draft()).toBeNull();
    play(crossing, 1);
    expect(crossing.draft()).toBeNull();
    play(crossing, 1);
    expect(crossing.draft()).toHaveLength(3);
  });
});
