import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePhase } from '../config/parse.ts';
import { ALL } from '../layout.ts';
import { ALL_MOVES, DEFAULT_BARS, newRecord } from '../learner/record.ts';
import type { KeyRecord, LearnerRecord, LineScore } from '../types.ts';
import { createLineScorer } from './line.ts';
import { type PassRules, type RequirementInput, readRequirements } from './tests.ts';

const { levels } = parsePhase(
  readFileSync(new URL('../config/phase1.yaml', import.meta.url), 'utf8'),
);
const passOf = (level: number): PassRules => levels[level - 1]?.pass ?? {};

/** A clean line typed at the given pace. */
function typed(text: string, msPerKey = 500): LineScore {
  const scorer = createLineScorer(text, { stepIn: 3 });
  [...text].forEach((key, i) => {
    scorer.press({ key, t: i * msPerKey, helped: false });
  });
  return scorer.finish();
}

function keyOf(record: LearnerRecord, key: string): KeyRecord {
  const found = record.keys[key];
  if (!found) throw new Error(`no record for ${key}`);
  return found;
}

/** Someone who has done everything. */
function master(): LearnerRecord {
  const record = newRecord();
  const right = new Array(20).fill(true);
  for (const key of ALL) {
    record.keys[key] = {
      ...keyOf(record, key),
      last: right,
      solid: true,
      kept: true,
      clean: 300,
      judged: 320,
      times: [400, 400, 400, 400, 400],
    };
  }
  for (const id of ALL_MOVES) record.moves[id] = [true, true, true];
  record.noticed = new Array(10).fill(true);
  record.mixups['s/d'] = new Array(10).fill(true);
  record.mixups['d/s'] = new Array(10).fill(true);
  record.sitting = 3;
  return record;
}

const TEXT = 'dfd jk fds lkj asd ;lk dad';

function read(pass: PassRules, change: Partial<RequirementInput> = {}) {
  return readRequirements({
    pass,
    record: master(),
    newKeys: ['d', 'k'],
    metKeys: ALL,
    runLines: [typed(TEXT), typed(TEXT)],
    runTexts: [TEXT, TEXT],
    runsAtLevel: 2,
    bars: DEFAULT_BARS,
    totalTarget: 300,
    ...change,
  });
}

describe('level tests', () => {
  it('can read every level in the config, and a master passes them all', () => {
    for (const [i, { pass }] of levels.entries()) {
      const unmet = read(pass).filter((r) => !r.met);
      expect(unmet, `level ${i + 1}`).toEqual([]);
    }
    expect(levels).toHaveLength(10);
  });

  it('gives each new key its own knot, and says keep going on too few presses', () => {
    const reqs = read(passOf(2), { record: newRecord() });
    expect(reqs.map((r) => [r.label, r.met, r.notEnough])).toEqual([
      ['D is solid', false, true],
      ['K is solid', false, true],
    ]);
  });

  it('names what is missing', () => {
    const record = master();
    record.keys.a = {
      ...keyOf(record, 'a'),
      solid: false,
      slipped: true,
      times: [900, 900, 900, 900, 900],
    };
    record.moves['a>s'] = [true, false, false, true, false, false, true, false, true, true];
    delete record.moves['j>k'];
    record.mixups['s/d'] = [true, false, false, true, true];
    const missing = Object.fromEntries(
      read(
        { solid: 'all', unslipped: 'old', even: 1.5, moves: 'all', pairs: 'own' },
        { record },
      ).map((r) => [r.id, r.missing]),
    );
    expect(missing).toEqual({
      'solid:all': ['a'],
      unslipped: ['a'],
      even: ['a'],
      'moves:tried': ['j>k'],
      'moves:steady': ['a>s'],
      pairs: ['s/d'],
    });
  });

  it('wants a mix-up sorted both ways round, and follows the weaker way', () => {
    const record = master();
    record.mixups['d/s'] = [true, true, true, true, true, false, false, false];
    expect(read({ pairs: 'own' }, { record })[0]).toMatchObject({
      met: false,
      have: 5,
      need: 8,
      missing: ['d/s'],
    });
    // A save from before each way had its own record.
    delete record.mixups['d/s'];
    expect(read({ pairs: 'own' }, { record })[0]).toMatchObject({ met: false, missing: ['d/s'] });
  });

  it('waives noticing for someone 95% right', () => {
    const record = { ...master(), noticed: [false, false] };
    expect(read({ noticed: true }, { record })[0]?.met).toBe(true);
    const rough = typed(TEXT);
    rough.letters = rough.letters.map((l, i) => (i % 5 ? l : { ...l, verdict: 'missed' }));
    expect(read({ noticed: true }, { record, runLines: [rough] })[0]).toMatchObject({
      met: false,
      notEnough: true,
    });
  });

  it('fails a run that is too slow or fades at the end', () => {
    const slow = read({ pace: 8 }, { runLines: [typed(TEXT, 2000)], runTexts: [TEXT] });
    expect(slow[0]).toMatchObject({ met: false, have: 6 });
    const tired = typed(TEXT);
    tired.letters = tired.letters.map((l, i) => (i > 18 ? { ...l, verdict: 'missed' } : l));
    const faded = read({ fade: 0.1, score: 0.85 }, { runLines: [typed(TEXT), tired] });
    expect(faded.map((r) => [r.kind, r.met])).toEqual([
      ['score', true],
      ['fade', false],
    ]);
  });
});
