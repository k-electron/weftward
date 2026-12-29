import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createRng } from '../rng.ts';
import type { Key, LineOrder } from '../types.ts';
import { presses, readablePresses } from './goal.ts';
import { allocate, generateLine } from './index.ts';
import { NONSENSE, PHRASES, PIECES, WORDS } from './lexicon.ts';

const ALL = [...'fjdksla;'];
const SOLID = ALL;

function order(over: Partial<LineOrder> & { keys?: Key[] }): LineOrder {
  return {
    keys: ALL,
    size: 24,
    weights: {},
    wordKeys: SOLID,
    moves: { rock: 2, roll: 2, mirror: 2, cross: 1 },
    pairs: [],
    read: 0,
    kinds: {},
    longest: 9,
    goal: 'none',
    seed: 1,
    ...over,
  };
}

const fresh = (keys: string) => Object.fromEntries([...keys].map((k) => [k, 2]));
const meet = (keys: string) =>
  order({ keys: [...keys], size: 8, wordKeys: [], moves: { single: 3, any: 1 } });
const blend = { rock: 1, roll: 2, mirror: 2, cross: 2 };

/** Orders like the ones the ten levels send, for a learner who is on track. */
const LEVELS: Record<string, LineOrder> = {
  'level 1 meet': meet('fj'),
  'level 1': order({ keys: [...'fj'], size: 12, wordKeys: [], moves: { any: 1 } }),
  'level 1 rough': order({ keys: [...'fj'], size: 8, wordKeys: [], moves: { single: 1, any: 1 } }),
  cold: order({ moves: { any: 1, roll: 1, mirror: 1, cross: 1 } }),
  'level 2 meet': meet('dk'),
  'level 2': order({
    keys: [...'fjdk'],
    size: 16,
    weights: fresh('dk'),
    wordKeys: [...'fj'],
    moves: { rock: 3, pair: 2, mirror: 1 },
  }),
  'level 3': order({
    keys: [...'fjdksl'],
    size: 18,
    weights: fresh('sl'),
    wordKeys: [...'fjdk'],
    moves: { roll: 3, rock: 2, pair: 1 },
  }),
  'level 3 stuck': order({
    keys: [...'fjdksl'],
    size: 18,
    weights: fresh('sl'),
    wordKeys: [...'fjdk'],
    pairs: ['sd', 'lk'],
    moves: { mixup: 1 },
  }),
  'level 4 meet': meet('a;'),
  'level 4': order({
    size: 22,
    weights: fresh('a;'),
    wordKeys: [...'fjdksl'],
    moves: { roll: 3, rock: 2, pair: 1, mixup: 1 },
    pairs: ['af', ';j'],
    read: 0.15,
    kinds: { piece: 1 },
  }),
  'level 4 blend': order({
    size: 22,
    weights: fresh('a;'),
    wordKeys: [...'fjdksl'],
    moves: blend,
    pairs: ['af', ';j'],
    read: 0.15,
    kinds: { piece: 1 },
  }),
  'level 5': order({ read: 0.3, kinds: { piece: 4, nonsense: 2, word: 2 }, longest: 3 }),
  'level 6 left': order({
    keys: [...'asdf'],
    size: 22,
    moves: { hand: 3, roll: 1 },
    read: 0.3,
    kinds: { piece: 1, nonsense: 2, word: 3 },
    longest: 5,
    goal: 'same hand',
  }),
  'level 6 right': order({
    keys: [...'jkl;'],
    size: 22,
    moves: { hand: 3, roll: 1 },
    kinds: { piece: 1, nonsense: 2, word: 3 },
    longest: 5,
    goal: 'same hand',
  }),
  'level 7 moves': order({
    moves: { mixup: 1 },
    pairs: ['sd', 'lk'],
    weights: fresh('sdlk'),
    goal: 'mix-ups',
  }),
  'level 7': order({
    moves: { mixup: 1 },
    pairs: ['sd', 'lk'],
    weights: fresh('sdlk'),
    read: 0.55,
    kinds: { piece: 1, nonsense: 3, word: 3 },
    longest: 5,
    goal: 'mix-ups',
  }),
  'level 8': order({
    weights: { a: 1.5 },
    read: 0.75,
    kinds: { piece: 1, nonsense: 3, word: 4, phrase: 2 },
    goal: 'readable',
  }),
  'level 9': order({
    size: 34,
    weights: { a: 2 },
    read: 0.85,
    kinds: { nonsense: 2, word: 2, phrase: 6 },
    goal: 'readable',
  }),
  'level 10': order({ read: 0.6, kinds: { piece: 1, nonsense: 3, word: 3, phrase: 1 } }),
  'filling, one key owed': order({
    size: 34,
    weights: { ...Object.fromEntries(ALL.map((key) => [key, 0.35])), ';': 1 },
    moves: { rock: 1, roll: 2, mirror: 2, cross: 2 },
    read: 0.4,
    kinds: { nonsense: 2, word: 3, phrase: 2 },
    longest: 5,
    mixed: true,
  }),
};

const BANNED = /ass|kkk|kak|fak|lsd|kaff/;

function broken(o: LineOrder, text: string): string | null {
  const letters = text.replaceAll(' ', '');
  if ([...letters].some((c) => !o.keys.includes(c))) return 'untaught key';
  if (/(.)\1\1/.test(letters)) return 'three in a row';
  for (const group of text.split(' ')) {
    const bare = group.replaceAll(';', '');
    const realWord = WORDS.includes(bare) || PHRASES.some((p) => p.split(' ').includes(bare));
    if (BANNED.test(bare) && !realWord) return `rude group ${group}`;
    if (['fk', 'fks', 'fkd', 'ffs'].includes(bare)) return `rude group ${group}`;
  }
  return null;
}

const seeds = (n: number, from = 0) => Array.from({ length: n }, (_, i) => from + i);

describe.each(Object.entries(LEVELS))('%s', (name, base) => {
  const runs = seeds(200).map((seed) => {
    const o = { ...base, seed };
    return { o, line: generateLine(o), budget: allocate(o, createRng(seed)) };
  });

  it('breaks no rule and is exactly the size ordered', () => {
    for (const { o, line } of runs) {
      expect(broken(o, line.text), line.text).toBeNull();
      expect(presses(line.text), line.text).toBe(o.size);
      expect(line.text).toBe(line.parts.map((p) => p.text).join(' '));
    }
  });

  it('keeps each key near its share', () => {
    // Mix-up lines may bend the share to reach their goal.
    const room = base.goal === 'mix-ups' ? 4 : 2;
    const off = runs.filter(({ o, line, budget }) =>
      o.keys.some((k) => Math.abs(line.text.split(k).length - 1 - (budget[k] ?? 0)) > room),
    );
    expect(off.length, off[0]?.line.text).toBeLessThanOrEqual(runs.length * 0.02);
  });

  it('never makes a group of one key alone, where that was ordered', () => {
    if (!base.mixed) return;
    for (const { line } of runs) expect(line.text).not.toMatch(/(^| )(.)\2+( |$)/);
  });

  it('meets its goal', () => {
    const met = runs.filter((r) => r.line.goalMet).length;
    expect(met).toBeGreaterThanOrEqual(runs.length * 0.95);
  });

  it('keeps writing new lines', () => {
    const counts = new Map<string, number>();
    for (const { line } of runs) counts.set(line.text, (counts.get(line.text) ?? 0) + 1);
    // Two keys and a handful of presses leave few lines to choose from.
    const most = name.startsWith('level 1') || name.endsWith('meet') ? 30 : 4;
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(most);
  });
});

describe('generateLine', () => {
  it('gives the same line for the same order', () => {
    for (const o of Object.values(LEVELS)) expect(generateLine(o)).toEqual(generateLine(o));
  });

  it('holds the rules over odd orders', () => {
    const anyOrder = fc.record({
      keys: fc.subarray(ALL, { minLength: 2 }),
      wordKeys: fc.subarray(ALL),
      size: fc.integer({ min: 4, max: 40 }),
      read: fc.double({ min: 0, max: 1, noNaN: true }),
      longest: fc.integer({ min: 2, max: 9 }),
      weights: fc.dictionary(fc.constantFrom(...ALL), fc.integer({ min: 0, max: 4 })),
      pairs: fc.subarray(['sd', 'lk', 'df', 'jk', 'a;']),
      moves: fc.dictionary(
        fc.constantFrom('rock', 'roll', 'pair', 'mirror', 'cross', 'single', 'hand', 'mixup'),
        fc.integer({ min: 0, max: 3 }),
      ),
      goal: fc.constantFrom('none' as const, 'same hand', 'mix-ups', 'readable'),
      seed: fc.integer(),
    });
    fc.assert(
      fc.property(anyOrder, (over) => {
        const o = order({ ...over, kinds: { piece: 1, nonsense: 1, word: 1, phrase: 1 } });
        const line = generateLine(o);
        expect(broken(o, line.text), line.text).toBeNull();
        expect(presses(line.text)).toBe(o.size);
        for (const part of line.parts) {
          if (part.kind !== 'word' && part.kind !== 'phrase') continue;
          for (const c of part.text.replace(/[ ;]/g, '')) expect(o.wordKeys).toContain(c);
        }
      }),
      { numRuns: 1500 },
    );
  });

  it('puts real words only on keys that are ready for them', () => {
    const o = order({ read: 0.8, kinds: { word: 1, phrase: 1 }, wordKeys: [...'asdf'] });
    for (const seed of seeds(100)) {
      const words = generateLine({ ...o, seed }).parts.filter((p) => p.kind === 'word');
      for (const w of words) expect(w.text).toMatch(/^[asdf]+;?$/);
    }
  });

  it('keeps readable parts no longer than asked', () => {
    for (const seed of seeds(100)) {
      const line = generateLine({ ...(LEVELS['level 5'] as LineOrder), seed });
      for (const p of line.parts.filter((x) => ['piece', 'nonsense', 'word'].includes(x.kind))) {
        expect(p.text.replace(';', '').length).toBeLessThanOrEqual(3);
      }
    }
  });

  it('carries about the share of readable text asked for', () => {
    for (const name of ['level 5', 'level 8', 'level 9', 'level 10']) {
      const o = LEVELS[name] as LineOrder;
      const got = seeds(100).reduce(
        (sum, seed) => sum + readablePresses(generateLine({ ...o, seed }).parts),
        0,
      );
      expect(got / (100 * o.size), name).toBeGreaterThan(o.read * 0.75);
    }
  });

  it('still returns something when there is one key or none', () => {
    expect(generateLine(order({ keys: ['f'] })).text).toBe('f f');
    expect(generateLine(order({ keys: [] })).text).toBe('');
  });

  it('screens its own word lists', () => {
    const made = [...NONSENSE, ...PIECES];
    for (const w of made) expect(w).not.toMatch(BANNED);
    expect(made.filter((w) => WORDS.includes(w))).toEqual([]);
    for (const phrase of PHRASES) {
      for (const w of phrase.split(' ')) expect([...WORDS, 'a']).toContain(w);
      expect(phrase.replaceAll(' ', '')).not.toMatch(/(.)\1\1/);
    }
  });
});
