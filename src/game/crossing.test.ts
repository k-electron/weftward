import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng.ts';
import { charmById } from './charms.ts';
import { type CrossingOptions, createCrossing, PASS_DUST } from './crossing.ts';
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

  it('comes before lines 1, 4 and 7, and holds still until one is taken', () => {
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
    expect(due).toEqual([0, 3, 6]);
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
    expect(crossing.finish(false)).toMatchObject({
      dust,
      weave: crossing.loom.weave,
      felled: felled.reduce((n, e) => n + e.moths.length, 0),
    });
    expect(crossing.finish(true).dust).toBe(dust + PASS_DUST);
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

  it('ties each knot once and lets the guardian leave when all are met', () => {
    const crossing = createCrossing(options());
    const rng = createRng(2);
    const type = (met: [boolean, boolean]) => {
      const line = makeLine(rng, 1);
      return typeLine(crossing, line, typeText(rng, line.text, typist), met)
        .map((e) => e.type)
        .filter((t) => t === 'knot' || t === 'guardianLeaves');
    };
    expect(type([false, false])).toEqual([]);
    expect(type([false, true])).toEqual(['knot', 'guardianLeaves']);
    expect(type([true, true])).toEqual([]);
  });
});
