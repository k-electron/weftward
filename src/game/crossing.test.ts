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

describe('the charm pick', () => {
  it('leaves out charms that could hardly pay on this isle', () => {
    const offered = (more: Partial<CrossingOptions>) => {
      const all = newGameSave().charmsKnown.concat('practice-patch', 'mirror-loom');
      const seen = new Set<string>();
      for (let seed = 0; seed < 60; seed++) {
        const crossing = createCrossing(options({ seed, charmsKnown: all, ...more }));
        for (const c of crossing.draft() ?? []) seen.add(c.id);
      }
      return seen;
    };
    expect(offered({ keysInPlay: ['f', 'j', ' '] })).not.toContain('practice-patch');
    const sameHand = offered({ keysInPlay: keysFor(2), goal: 'same hand' });
    expect(sameHand).toContain('practice-patch');
    for (const id of ['hand-in-hand', 'mirror-loom', 'west-wind'])
      expect(sameHand).not.toContain(id);
  });

  const taken = (crossing: Crossing) => (crossing.draft() ?? []).map((c) => c.id);
  const five = ['first-stitch', 'short-hems', 'long-yarn', 'whole-cloth', 'common-thread'];

  it('always offers distinct, usable charms that are not held, even on the first isle', () => {
    for (let seed = 0; seed < 200; seed++) {
      const held = five.slice(0, seed % 6);
      const crossing = createCrossing(options({ seed, held, town: ['bow-window'] }));
      const offer = taken(crossing);
      expect(new Set(offer).size).toBe(offer.length);
      expect(offer.length).toBeGreaterThan(0);
      for (const id of offer) {
        expect(held).not.toContain(id);
        for (const key of charmById(id)?.needs ?? []) expect(keysFor(1)).toContain(key);
      }
    }
  });

  it('comes once, before the first line, and holds still until one is taken', () => {
    const crossing = createCrossing(options());
    const first = crossing.draft();
    expect(first).toHaveLength(3);
    expect(crossing.draft()).toEqual(first);
    crossing.take('not-offered');
    expect(crossing.loom.charms).toEqual([]);
    expect(play(crossing, 7).drafts).toHaveLength(1);
    expect(crossing.loom.charms).toHaveLength(1);
    expect(createCrossing(options({ pick: false })).draft()).toBeNull();
  });

  it('with five held, swaps one or keeps them, and never holds six', () => {
    const swap = createCrossing(options({ held: five }));
    const [offered] = taken(swap) as [string];
    swap.take(offered);
    expect(swap.loom.charms).toEqual(five);
    swap.take(offered, 'short-hems');
    expect(swap.loom.charms).toEqual(five.map((id) => (id === 'short-hems' ? offered : id)));
    expect(swap.draft()).toBeNull();

    const keep = createCrossing(options({ held: five }));
    keep.draft();
    keep.skip();
    expect([keep.loom.charms, keep.draft()]).toEqual([five, null]);
    // With room to spare there is nothing to skip.
    const room = createCrossing(options());
    room.draft();
    room.skip();
    expect(room.draft()).toHaveLength(3);
  });

  it('shows what a charm would have made of the last line, and is right about it', () => {
    expect(createCrossing(options()).preview('pin-points')).toBeNull();
    const before = createCrossing(options({ pick: false }));
    const { events } = play(before, 3);
    const woven = events.flatMap((e) => (e.type === 'pull' ? [e.weave] : []));
    const next = createCrossing(options({ last: before.last }));
    const would = next.preview('pin-points');
    expect(would?.from).toBe(woven[2]);
    expect(would?.to).toBeGreaterThan(would?.from as number);
  });

  it('deals different charms from the time before, while there are enough', () => {
    const { charmsKnown } = newGameSave();
    const taught = { level: 4, keysInPlay: keysFor(4), charmsKnown };
    for (let seed = 0; seed < 100; seed++) {
      const opening = taken(createCrossing(options({ ...taught, seed })));
      const next = options({ ...taught, seed: seed + 500, lastOpening: opening });
      const again = taken(createCrossing(next));
      expect(again.filter((id) => opening.includes(id))).toEqual([]);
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
  const sizes = (crossing: Crossing, accuracy: number, lines = 8) => {
    const rng = createRng(5);
    return Array.from({ length: lines }, () => {
      const line = makeLine(rng, 1);
      const events = typeLine(crossing, line, typeText(rng, line.text, { ...typist, accuracy }));
      return events.find((e) => e.type === 'pull')?.size;
    });
  };

  it('is the line’s own, so carried Tension makes no line big, and says new best twice', () => {
    const past = createCrossing(options({ bests: { 1: { 0: 100_000 } }, topLine: 100_000 }));
    expect(sizes(past, 0.95)).toEqual(Array(8).fill('small'));
    const first = sizes(createCrossing(options()), 0.95);
    expect(first.filter((size) => size === 'best').length).toBeGreaterThan(0);
    expect(first.filter((size) => size === 'best').length).toBeLessThanOrEqual(2);
  });

  it('counts only the first lines towards bests, however long the crossing runs', () => {
    const crossing = createCrossing(options({ fewest: 4 }));
    const rng = createRng(2);
    const weaves: number[] = [];
    for (let n = 0; n < 9; n++) {
      const line = makeLine(rng, 1);
      const events = typeLine(crossing, line, typeText(rng, line.text, typist));
      for (const e of events) if (e.type === 'pull') weaves.push(e.weave);
    }
    const haul = crossing.finish(ended('keep going'));
    expect(haul.bestLine).toBe(Math.max(...weaves.slice(0, 4)));
    expect(haul.bestLine).toBeLessThan(Math.max(...weaves));
    expect(haul.rate).toBe(weaves.slice(0, 4).reduce((n, w) => n + w) / 4);
  });
});

describe('a new best', () => {
  it('is never said of a number a line has already shown, counted or not', () => {
    // Four lines count, but the best this crossing shows comes after them.
    const first = createCrossing(options({ fewest: 4 }));
    const shown = play(first, 8).events.flatMap((e) => (e.type === 'pull' ? [e.weave] : []));
    const haul = first.finish(ended('passed'));
    expect(haul.topLine).toBe(Math.max(...shown));
    expect(haul.topLine).toBeGreaterThan(haul.bestLine);

    const next = createCrossing(options({ fewest: 4, topLine: haul.topLine }));
    for (const event of play(next, 8).events) {
      if (event.type === 'pull' && event.size === 'best')
        expect(event.weave).toBeGreaterThan(haul.topLine);
    }
  });
});

describe('the marks', () => {
  it('only ever fill, ring once each, and are not there with nothing to go by', () => {
    const crossing = createCrossing(options({ level: 2, rateFor: () => 20, fewest: 4 }));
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

  it('are set by the charms held, and again when those change', () => {
    const crossing = createCrossing(options({ rateFor: (held) => 100 * (held + 1), fewest: 4 }));
    const before = crossing.marks?.at.at(-1) as number;
    crossing.take((crossing.draft() ?? [])[0]?.id as string);
    expect(crossing.marks?.at.at(-1)).toBeGreaterThan(before);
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
  it('deals the charm after them', () => {
    const crossing = createCrossing(options({ warmup: 2 }));
    expect(crossing.draft()).toBeNull();
    play(crossing, 1);
    expect(crossing.draft()).toBeNull();
    play(crossing, 1);
    expect(crossing.draft()).toHaveLength(3);
  });
});
