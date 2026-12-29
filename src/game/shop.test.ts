import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng.ts';
import { CHARMS } from './charms.ts';
import {
  bankCrossing,
  buyCharm,
  buyFinish,
  buyTown,
  FINISHES,
  newGameSave,
  nextToBuy,
  readIsleBest,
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

  it('banks a crossing, keeping the best weave to each isle', () => {
    const haul = { dust: 9, weave: 50, bestLine: 20, felled: 4, level: 2 };
    let save = bankCrossing(newGameSave(), haul);
    expect(save).toMatchObject({ dust: 9, dustEver: 9, bestWeave: 50, felled: 4, crossings: 1 });
    save = bankCrossing(save, { ...haul, weave: 30 });
    save = bankCrossing(save, { ...haul, weave: 40, level: 3 });
    expect(save.isleBest).toEqual({ 2: 50, 3: 40 });
    expect(readIsleBest(JSON.parse(JSON.stringify(save.isleBest)))).toEqual(save.isleBest);
    expect(readIsleBest({ 2: 'lots', x: 4 })).toEqual({});
  });

  it('names the cheapest thing still to buy, and how far off it is', () => {
    const save = { ...newGameSave(), dust: 20 };
    expect(nextToBuy(save, [])).toMatchObject({ id: 'neat-ends', cost: 50, short: 30 });
    expect(nextToBuy({ ...save, dust: 99 }, [])).toMatchObject({ short: 0 });
    const owned = {
      ...save,
      charmsKnown: CHARMS.map((c) => c.id),
      town: TOWN.map((t) => t.id).filter((id) => id !== 'bell'),
      finishes: FINISHES.map((f) => f.id),
    };
    // The bell waits for isle 3.
    expect(nextToBuy(owned, [])).toBeNull();
    expect(nextToBuy(owned, [3])).toMatchObject({ id: 'bell', shelf: 'town' });
  });
});
