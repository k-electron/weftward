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
    expect(said.map((a) => [a.text, a.met])).toEqual([
      ['Moves between two fingers: 19 of 24 tried, 2 shaky', false],
      ['Crossings at this isle: 2 of 2', true],
    ]);
  });
});
