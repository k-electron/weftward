import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng.ts';
import { CHARMS } from './charms.ts';
import {
  bankCrossing,
  buyCharm,
  buyFinish,
  buyTown,
  FINISHES,
  latestFor,
  newGameSave,
  readByIsle,
  TOWN,
  wear,
} from './shop.ts';
import type { GameSave } from './types.ts';

const passed = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const items = [...CHARMS, ...TOWN, ...FINISHES];

describe('the shop', () => {
  it('never goes below zero or sells the same thing twice', () => {
    const rng = createRng(8);
    let save = newGameSave();
    let spent = 0;
    for (let i = 0; i < 2000; i++) {
      save = { ...save, dust: save.dust + rng.int(60) };
      const before = save.dust;
      const id = rng.pick(items).id;
      save = buyFinish(buyTown(buyCharm(save, id), id, passed), id, passed);
      spent += before - save.dust;
      expect(save.dust).toBeGreaterThanOrEqual(0);
    }
    const owned = [...save.charmsKnown, ...save.town, ...save.finishes];
    expect(new Set(owned).size).toBe(owned.length);
    expect(spent).toBe(items.reduce((n, x) => n + x.cost, 0));
  });

  it('has one id for one thing', () => {
    expect(new Set(items.map((x) => x.id)).size).toBe(items.length);
  });

  it('keeps some things until their level is passed', () => {
    const rich: GameSave = { ...newGameSave(), dust: 10_000 };
    expect(buyTown(rich, 'bell', [1, 2])).toBe(rich);
    expect(buyTown(rich, 'bell', [3]).town).toEqual(['bell']);
  });

  it('only wears what is owned', () => {
    const save = { ...newGameSave(), dust: 500 };
    expect(wear(save, 'sail-weld')).toBe(save);
    expect(wear(buyFinish(save, 'sail-weld', []), 'sail-weld').worn.sail).toBe('sail-weld');
  });

  it('banks a crossing, keeping each isle best line and best rate by charms held', () => {
    const haul = { dust: 9, weave: 50, bestLine: 20, level: 2, rate: 12, held: 1 };
    let save = bankCrossing(newGameSave(), haul);
    expect(save).toMatchObject({ dust: 9, bestLine: 20, crossings: 1 });
    save = bankCrossing(save, { ...haul, bestLine: 15, rate: 8 });
    save = bankCrossing(save, { ...haul, bestLine: 15, rate: 30, held: 2 });
    save = bankCrossing(save, { ...haul, bestLine: 40, level: 4, rate: null });
    expect(save.isleLine).toEqual({ 2: 20, 4: 40 });
    expect(save.isleMarks).toEqual({ 2: { 1: 12, 2: 30 } });
    // A first visit goes by the last isle that has something.
    expect([latestFor(save.isleLine, 3), latestFor(save.isleLine, 1)]).toEqual([20, 0]);
    expect(readByIsle(JSON.parse(JSON.stringify(save.isleLine)))).toEqual(save.isleLine);
    expect(readByIsle({ 2: 'lots', x: 4 })).toEqual({});
  });
});
