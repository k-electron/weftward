import { describe, expect, it } from 'vitest';
import { loadPhase } from '../core/index.ts';
import { isleIntro } from './intro.ts';
import { ISLES } from './isles.ts';

const phase = loadPhase();

describe('isle intro', () => {
  it('names each new key with its finger and where it is, one short line each', () => {
    phase.levels.forEach((level, i) => {
      const intro = isleIntro(phase, i + 1);
      if (level.newKeys.length === 0) {
        expect(intro).toMatchObject({ keys: [], lines: [ISLES[i]?.skill] });
        return;
      }
      expect(intro.keys).toEqual(expect.arrayContaining(level.newKeys));
      expect(intro.lines).toHaveLength(intro.keys.length);
      for (const line of intro.lines) {
        expect(line).toMatch(/(finger|thumb)/);
        expect(line.split(' ').length).toBeLessThanOrEqual(13);
        expect(line).not.toContain('undefined');
      }
    });
  });

  it('counts from the bumps', () => {
    const lines = phase.levels.flatMap((_, i) => isleIntro(phase, i + 1).lines);
    expect(lines).toContain('D: your left middle finger, one key left of F.');
    expect(lines).toContain('The ; key: your right little finger, three keys right of J.');
  });
});
