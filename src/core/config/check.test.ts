import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkText } from './check.ts';

const file = readFileSync(new URL('./phase1.yaml', import.meta.url), 'utf8');

function withChange(from: string, to: string): string[] {
  expect(file).toContain(from);
  return checkText(file.replace(from, to));
}

describe('the level file checker', () => {
  it('passes the file that ships', () => {
    expect(checkText(file)).toEqual([]);
  });

  it('turns away a setting the engine does not have', () => {
    expect(withChange('show: phrase\n', 'show: phrase\n    fade_text: yes\n')).toEqual([
      'level 8: no setting named “fade_text” exists in the engine',
    ]);
  });

  it('turns away a signal the engine does not have', () => {
    expect(
      withChange('2: { size: 24 } }', '2: { size: 24 } }\n      heart rate: { size: 3 }'),
    ).toEqual(['level 9: no signal named “heart rate” exists in the engine']);
  });

  it('finds a change of plan nobody would see', () => {
    expect(
      withChange('stuck: { 2: { steps: [{ use: meet }', 'stuck: { 3: { steps: [{ use: meet }'),
    ).toEqual([
      'level 2: the change set for 3 failures is never used: the learner is carried on at 3',
    ]);
  });

  it('finds a run too short for its test', () => {
    const problems = withChange(
      'name: Little fingers\n',
      'name: Little fingers\n    lines: [2, 2]\n',
    );
    expect(problems[0]).toMatch(
      /^level 4: A needs 20 presses, but even the longest run has only \d+$/,
    );
  });

  it('finds words asked for before there are any', () => {
    const level3 = 'moves: { roll: 3, rock: 2, pair: 1 }\n';
    expect(withChange(level3, `${level3}    read: 0.5\n    kinds: { word: 1 }\n`)).toEqual([
      'level 3: its recipe wants 50% sayable text, but its keys spell none',
    ]);
  });

  it('finds a goal the text cannot reach', () => {
    const problems = withChange('name: Steady going\n', 'name: Steady going\n    longest: 2\n');
    expect(problems[0]).toMatch(/^level 9: “readable” could not be met in \d+ of \d+ lines$/);
  });

  it('refuses a star gate that can never open', () => {
    expect(withChange('needs_stars: 7 ', 'needs_stars: 13 ')).toEqual([
      'level 5: it needs 13 stars, and the levels below can give 12 at most',
    ]);
  });
});
