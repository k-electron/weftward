import { describe, expect, it } from 'vitest';
import { bankCrossing, newGameSave } from '../game/shop.ts';
import { reckon, reckonNote, type WovenLine } from './reckoning.ts';

const lines = (...weaves: number[]): WovenLine[] =>
  weaves.map((weave) => ({ weave, size: 'good' }));

const after = (weaves: number[]) =>
  bankCrossing(newGameSave(), {
    level: 4,
    dust: 0,
    weave: 0,
    bestLine: 0,
    lines: weaves,
    counting: 3,
  });

describe('the reckoning', () => {
  const before = after([10, 20, 30, 40]);
  const note = (...weaves: number[]) => reckonNote(reckon(lines(...weaves), 3, 4, before));

  it('judges the best by the first lines only, so a longer crossing reaches no further', () => {
    expect(reckon(lines(10, 20, 30, 9000), 3, 4, before)).toMatchObject({
      total: 9060,
      counted: 60,
      previous: 60,
      best: null,
    });
    expect(note(10, 20, 30, 9000)).toBe('First 3 lines: 60. Your best first 3: 60');
  });

  it('says best crossing only when the number shown is one too', () => {
    expect(note(20, 30, 40, 50)).toBe('Best crossing here');
    // More in the first lines, less in all.
    expect(note(20, 30, 40)).toBe('Your best first 3 lines here');
    expect(note(1, 2, 3)).toBe('Your best first 3 lines here: 60');
  });

  it('compares nothing on a first visit, or after a crossing left too soon to count', () => {
    for (const save of [newGameSave(), after([500, 500])])
      expect(reckonNote(reckon(lines(1, 2, 3), 3, 4, save))).toBe('');
  });
});
