import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePhase } from '../core/config/parse.ts';
import { createRng } from '../core/rng.ts';
import { CHARMS } from './charms.ts';
import { createLoom } from './loom.ts';
import { FINISHES, newGameSave, TOWN } from './shop.ts';
import { keysFor, makeLine, PHASE, runCrossing, runPhases, typeText } from './sim.ts';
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
  const score = { letters: [], clean: 1, judged: 0, offHome: 0, swaps: [], duration: 0, wpm: 0 };

  function weaveWith(charms: CharmId[], level: number) {
    const rng = createRng(4);
    const loom = createLoom('j');
    loom.state.charms = charms;
    for (let i = 0; i < 40; i++) {
      const line = makeLine(rng, level);
      loom.lineStart(line.parts, line.text);
      for (const p of typeText(rng, line.text, { accuracy: 0.92, helped: 0.03, noticed: 0.75 }))
        loom.press(p.reply, p.expected, p.hit);
      loom.lineEnd(score);
    }
    return loom.state.weave;
  }

  it('rewards charms that work together well over charms picked blind', () => {
    for (const level of [4, 9]) {
      const usable = CHARMS.filter((c) => (c.needs ?? []).every((k) => keysFor(level).includes(k)));
      const rng = createRng(7);
      const blind = sum(
        Array.from({ length: 60 }, () =>
          weaveWith(
            rng
              .shuffle(usable)
              .slice(0, 3)
              .map((c) => c.id),
            level,
          ),
        ),
      );
      for (const build of [
        ['selvage', 'weavers-knot', 'long-yarn'],
        ['selvage', 'weavers-knot', 'small-hands'],
      ]) {
        expect(weaveWith(build, level) / (blind / 60)).toBeGreaterThan(1.5);
      }
    }
  });

  it('grows through a crossing', () => {
    const save = { ...newGameSave(), charmsKnown: CHARMS.map((c) => c.id) };
    const runs = Array.from({ length: 30 }, (_, seed) =>
      runCrossing({ level: 4, seed, save, drafter: 'random' }),
    );
    const at = (line: number) => sum(runs.map((r) => r.lines[line] as number)) / runs.length;
    expect(at(0)).toBeLessThan(400);
    expect(at(7)).toBeGreaterThan(at(0) * 1.4);
  });
});
