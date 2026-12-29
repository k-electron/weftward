import { describe, expect, it } from 'vitest';
import { HARMONY, keyNote, midiToHz, pullTier, scaleNote } from './scale.ts';

const home = [...'asdfjkl;'];

describe('the strands as notes', () => {
  it.each(Object.entries(HARMONY))('%s: rise from left hand to right, all in the scale', (_, h) => {
    const notes = home.map((key) => keyNote(h, key));
    expect(notes).toEqual([...notes].sort((a, b) => a - b));
    expect(new Set(notes).size).toBe(8);
    for (const midi of notes) expect(h.steps).toContain((((midi - h.root) % 12) + 12) % 12);
  });

  it('follows the harmony of the scene', () => {
    const inTitle = home.map((key) => keyNote(HARMONY.title, key));
    expect(home.map((key) => keyNote(HARMONY.crossing, key))).not.toEqual(inTitle);
  });

  it('gives a note to a key from a later row', () => {
    expect(keyNote(HARMONY.title, 'q')).toBeGreaterThan(0);
  });

  it('counts scale degrees across octaves', () => {
    expect(scaleNote(HARMONY.title, 5, 62)).toBe(scaleNote(HARMONY.title, 0, 62) + 12);
    expect(midiToHz(69)).toBe(440);
  });
});

describe('pull chord', () => {
  it('grows in three steps with the weave', () => {
    expect([0, 80, 400].map(pullTier)).toEqual([1, 2, 3]);
  });
});
