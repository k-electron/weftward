import { describe, expect, it } from 'vitest';
import type { Requirement } from '../../core/types.ts';
import { asks } from './knotwords.ts';

const knot = (rest: Partial<Requirement> & Pick<Requirement, 'kind'>): Requirement => ({
  id: rest.kind,
  label: rest.kind,
  have: 1,
  need: 8,
  met: false,
  notEnough: false,
  missing: [],
  ...rest,
});

describe('what an isle asks besides its keys', () => {
  it('shows everything that is not drawn on the keys, done or not', () => {
    const said = asks([
      knot({ kind: 'solid', id: 'solid:d', missing: ['d'] }),
      knot({ kind: 'moves', id: 'moves:tried', have: 19, need: 24 }),
      knot({ kind: 'moves', id: 'moves:steady', have: 22, need: 24 }),
      knot({ kind: 'runs', have: 2, need: 2, met: true }),
    ]);
    // 19 tried and 2 of those shaky leaves 17 that go well.
    expect(said.map((a) => [a.text, a.met])).toEqual([
      ['One-hand moves going well: 17 of 24, needs all', false],
      ['Crossings at this isle: 2 of 2', true],
    ]);
  });

  it('says how an ask has moved since before the crossing', () => {
    const noticed = (have: number) => knot({ kind: 'noticed', have });
    const score = knot({ kind: 'score', have: 82, need: 85 });
    const [slips, right] = asks([noticed(6), score], {
      requirements: [noticed(4), knot({ kind: 'score', have: 0, need: 85 })],
      last: { clean: 0.79, wpm: 9 },
    });
    expect(slips?.text).toBe('Slips caught within two presses: 6 of your last 10, needs 8 (was 4)');
    // One run's own measure is set against the last crossing here, not against nothing typed.
    expect(right?.text).toBe('Right first time: 82 in 100, needs 85 (last time 79)');
  });
});
