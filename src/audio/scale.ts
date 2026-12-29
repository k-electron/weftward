/** Pitch: which notes the music may use, and which note each strand plucks. */
import type { AudioApi } from './api.ts';

export type Scene = Parameters<AudioApi['music']>[0];

export interface Harmony {
  /** Pitch class of the tonic, 0 = C. */
  root: number;
  /** Semitones above the tonic. Five notes, so no two keys ever clash. */
  steps: readonly number[];
  /** Pad voicings in semitones above the low tonic. The first one is home. */
  chords: readonly (readonly number[])[];
}

const MAJOR = [0, 2, 4, 7, 9];
const MINOR = [0, 3, 5, 7, 10];
const MAJOR_CHORDS = [
  [0, 7, 16],
  [5, 12, 16],
  [9, 16, 24],
  [2, 9, 16],
];

export const HARMONY: Record<Scene, Harmony> = {
  title: { root: 2, steps: MAJOR, chords: MAJOR_CHORDS },
  homerow: { root: 7, steps: MAJOR, chords: MAJOR_CHORDS },
  crossing: {
    root: 9,
    steps: MINOR,
    chords: [
      [0, 7, 15],
      [-4, 3, 12],
      [3, 10, 19],
      [-2, 5, 12],
    ],
  },
  quiet: { root: 2, steps: MAJOR, chords: MAJOR_CHORDS },
};

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** The `degree`-th note of the scale (0 = first) at or above the MIDI note `from`. */
export function scaleNote(harmony: Harmony, degree: number, from: number): number {
  const notes: number[] = [];
  for (let midi = from; notes.length <= degree; midi++) {
    if (harmony.steps.includes((((midi - harmony.root) % 12) + 12) % 12)) notes.push(midi);
  }
  return notes[degree] as number;
}

/** Left hand low, right hand high. Space is a drum, not a string. */
const STRANDS = 'asdfjkl;';
export const STRING_LOW = 57;

/** 0..7 along the loom. Keys from later rows share the strings until they get their own. */
export function strandIndex(key: string): number {
  const i = STRANDS.indexOf(key);
  return i >= 0 ? i : (key.codePointAt(0) ?? 0) % STRANDS.length;
}

export function keyNote(harmony: Harmony, key: string): number {
  return scaleNote(harmony, strandIndex(key), STRING_LOW);
}

/** The pull's chord grows in three steps with the weave of the line. */
export function pullTier(weave: number): 1 | 2 | 3 {
  if (weave < 60) return 1;
  return weave < 150 ? 2 : 3;
}
