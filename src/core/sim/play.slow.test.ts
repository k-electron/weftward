import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePhase } from '../config/parse.ts';
import { KINDS } from './learner.ts';
import { playPhase } from './play.ts';

const phase = parsePhase(readFileSync(new URL('../config/phase1.yaml', import.meta.url), 'utf8'));

describe('made-up learners through Phase 1', () => {
  it('lets a steady learner finish, over several visits', () => {
    const journey = playPhase(phase, KINDS.steady, 1);
    expect(journey.done).toBe(true);
    expect(journey.runs).toBeGreaterThanOrEqual(15);
    expect(journey.runs).toBeLessThanOrEqual(32);
    expect(journey.sittings).toBeGreaterThanOrEqual(3);
  });

  it('almost never lets someone through with a key stuck at 70%', () => {
    const through = [1, 2, 3, 4, 5, 6, 7, 8].filter(
      (seed) => playPhase(phase, KINDS['stuck-key'], seed).done,
    );
    expect(through.length).toBeLessThanOrEqual(2);
  });
});
