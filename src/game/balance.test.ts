import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePhase } from '../core/config/parse.ts';
import { CHARMS } from './charms.ts';
import { FINISHES, newGameSave, TOWN } from './shop.ts';
import { keysFor, PHASE, runCrossing, runPhases, worth } from './sim.ts';
import type { CharmId } from './types.ts';

const forSale = [...CHARMS, ...TOWN, ...FINISHES].filter((x) => x.cost > 0).length;
const sum = (list: number[]) => list.reduce((n, x) => n + x, 0);

const phase = parsePhase(
  readFileSync(new URL('../core/config/phase1.yaml', import.meta.url), 'utf8'),
);

describe('the economy', () => {
  const rows = runPhases(1, 'random', phase.showsFrom.charms);
  const bought = rows.map((r) => r.bought.length);

  it('sells something after the first crossing and keeps doing so', () => {
    expect(bought[0]).toBeGreaterThan(0);
    // No more than two crossings in a row go by without a purchase, until it is all bought.
    for (let i = 2; i < bought.length && sum(bought.slice(0, i - 2)) < forSale - 3; i++) {
      expect(sum(bought.slice(i - 2, i + 1)), `crossing ${i + 1}`).toBeGreaterThan(0);
    }
  });

  it('lasts for about two phases', () => {
    expect(sum(bought.slice(0, PHASE.length))).toBeLessThan(forSale * 0.8);
    expect(sum(bought)).toBeGreaterThanOrEqual(forSale - 3);
  });
});

describe('weave', () => {
  const typist = { accuracy: 0.93, helped: 0.03, noticed: 0.75 };
  /** How many times a charmless crossing these charms weave. */
  const factor = (charms: CharmId[], level: number) =>
    worth(charms, level, 'j', typist) / worth([], level, 'j', typist);

  it('grows line by line with no charms at all, and no pay for a longer crossing', () => {
    const runs = Array.from({ length: 30 }, (_, seed) =>
      runCrossing({ level: 4, seed, save: newGameSave(), drafter: 'random', charms: false }),
    );
    const at = (line: number) => sum(runs.map((r) => r.lines[line] as number)) / runs.length;
    expect(at(4)).toBeGreaterThan(at(0) * 2.5);
    for (const run of runs) expect(run.rate).toBeCloseTo(sum(run.lines.slice(0, 5)) / 5);
  });

  it('lets a strong five weave twenty times a charmless crossing or more, and no one charm', () => {
    const strong = ['whole-cloth', 'stubborn-strand', 'weavers-knot', 'selvage', 'unbroken-bolt'];
    for (const level of [4, 9]) {
      expect(factor(strong, level)).toBeGreaterThan(20);
      expect(factor(strong, level)).toBeLessThan(60);
      const usable = CHARMS.filter((c) => (c.needs ?? []).every((k) => keysFor(level).includes(k)));
      for (const c of usable) expect(factor([c.id], level), c.id).toBeLessThan(3.5);
    }
  });

  it('rewards pairs that work together', () => {
    for (const pair of [
      ['weavers-knot', 'selvage'],
      ['weavers-knot', 'west-wind'],
    ]) {
      const [a, b] = pair as [CharmId, CharmId];
      expect(factor([a, b], 9)).toBeGreaterThan(factor([a], 9) * factor([b], 9) * 1.2);
    }
  });
});
