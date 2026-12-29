import { describe, expect, it } from 'vitest';
import { back, go, screen } from './store.ts';

describe('back', () => {
  it('returns to the results from the pages opened there', () => {
    go({ name: 'crossing' });
    go({ name: 'results' });
    for (const page of ['book', 'market'] as const) {
      go({ name: page });
      expect(back()).toBe(true);
      expect(screen.value.name).toBe('results');
    }
  });

  it('never steps back into a crossing', () => {
    go({ name: 'crossing' });
    go({ name: 'settings' });
    back();
    expect(screen.value.name).not.toBe('crossing');
  });
});
