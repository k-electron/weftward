import { describe, expect, it } from 'vitest';
import type { LinePart } from '../../core/types.ts';
import { wrapAt } from './wrap.ts';

const parts = (...texts: string[]): LinePart[] => texts.map((text) => ({ text, kind: 'word' }));

describe('wrapping a long line', () => {
  it('breaks on a space between groups, near the middle', () => {
    const text = 'asks dad fall jaffa lass';
    const at = wrapAt(text, parts(...text.split(' '))) as number;
    expect(text[at]).toBe(' ');
    expect([text.slice(0, at), text.slice(at + 1)]).toEqual(['asks dad fall', 'jaffa lass']);
  });

  it('keeps a phrase whole where it can', () => {
    const phrases = ['ask a lad', 'a flask falls', 'dad'];
    expect(wrapAt(phrases.join(' '), parts(...phrases))).toBe('ask a lad'.length);
  });

  it('never breaks inside a group', () => {
    expect(wrapAt('fjfjfjfj', parts('fjfjfjfj'))).toBeNull();
  });
});
