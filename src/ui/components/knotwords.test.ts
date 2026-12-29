import { describe, expect, it } from 'vitest';
import type { Requirement } from '../../core/types.ts';
import { knotCount, knotShort } from './knotwords.ts';

const knot = (more: Partial<Requirement>): Requirement => ({
  id: 'x',
  kind: 'noticed',
  label: 'You catch a slip within two presses',
  have: 1,
  need: 8,
  met: false,
  notEnough: false,
  missing: [],
  ...more,
});

describe('knot words', () => {
  it('counts in words, and calls a share a share', () => {
    expect(knotCount(knot({}))).toBe('1 of the 8 needed');
    expect(knotCount(knot({ kind: 'total', have: 83, need: 100 }))).toBe('83% done');
  });

  it('does not say a key again when the label already has it', () => {
    const space = knot({ kind: 'solid', label: 'Space is solid', missing: [' '] });
    expect(knotShort(space)).toBe('');
  });

  it('says keys are short, never "to go" beside a count', () => {
    const missing = ['a', 's', 'd', 'f', 'j', 'k', 'l'];
    expect(knotShort(knot({ kind: 'total', missing }))).toBe('7 keys short');
    expect(knotShort(knot({ kind: 'pairs', missing: ['s/d'] }))).toBe('S with D to go');
  });
});
