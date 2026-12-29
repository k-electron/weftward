import { describe, expect, it } from 'vitest';
import { createQuietGate } from './quiet.ts';

describe('quiet gate', () => {
  it('holds back a line still being typed, and opens after a gap', () => {
    const gate = createQuietGate(600);
    gate.close(0);
    for (const at of [200, 700, 1200, 1700]) expect(gate.holds(at)).toBe(true);
    expect(gate.holds(2300)).toBe(false);
    expect(gate.holds(2350)).toBe(false);
  });
});
