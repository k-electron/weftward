import { describe, expect, it } from 'vitest';
import { screen } from '../../app/store.ts';
import { isleToRaise, newRecord } from '../../core/index.ts';
import { ALL } from '../../core/layout.ts';
import type { KeyRecord } from '../../core/types.ts';
import { PHASE } from '../book/phase.ts';
import { offeredIsle, openIsle, setOut, waitsForRest } from './play.ts';

describe('setting out at a shut star gate', () => {
  const record = { ...newRecord(), level: 5, stars: { 1: 1, 2: 1, 3: 1, 4: 1 } };
  const offered = isleToRaise(PHASE, record);

  it('leaves the offered isle to the engine, so the try counts and the offer moves on', () => {
    setOut(record, offered);
    expect(screen.value).toEqual({ name: 'crossing' });
  });

  it('never sends someone asking for practice into the shut isle', () => {
    expect(openIsle(record, record.level)).toBe(offered);
    expect(openIsle(record, 2)).toBe(2);
  });

  it('keeps an isle picked by hand', () => {
    setOut(record, offered + 1);
    expect(screen.value).toEqual({ name: 'crossing', practiceLevel: offered + 1 });
  });
});

describe('waiting for a level that only opens after a rest', () => {
  const fresh = newRecord();
  const record = {
    ...fresh,
    level: 10,
    passed: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    stars: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 2, 6: 2, 7: 2, 8: 2, 9: 2 },
    sitting: 3,
    lastPressAt: Date.now(),
    // One key from an early isle still travels with the learner.
    keys: Object.fromEntries(
      ALL.map((k) => [
        k,
        {
          ...(fresh.keys[k] as KeyRecord),
          solid: k !== 'd',
          kept: k !== 'd',
          sittingFirst: [true],
        },
      ]),
    ),
    loose: [{ kind: 'key' as const, id: 'd', fromLevel: 2, dueLevel: 5 }],
  };

  it('offers the isle the engine picks to work on it, not just the last one passed', () => {
    expect(waitsForRest(record)).toBe(true);
    const offered = offeredIsle(record);
    expect(offered).toBeLessThan(9);
    expect(PHASE.levels[offered - 1]?.pass.solid).toBeDefined();

    setOut(record, offered);
    expect(screen.value).toEqual({ name: 'crossing' });
  });
});
