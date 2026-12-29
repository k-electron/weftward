/**
 * What each moment sounds like. The world is a wooden boat in a woven sky: knocks, strings, felt,
 * small bells, breath and wings.
 */
import type { PullSize } from '../game/types.ts';
import type { UiSound } from './api.ts';
import { type Harmony, keyNote, midiToHz, scaleNote, strandIndex } from './scale.ts';
import type { Synth } from './synth.ts';

export interface Kit {
  synth: Synth;
  dest: AudioNode;
  harmony: Harmony;
}

const around = (spread: number): number => (Math.random() * 2 - 1) * spread;

/** A clean letter. Tension makes it brighter and adds overtones, so a clean line builds. */
export function stitch({ synth, dest, harmony }: Kit, at: number, key: string, tension: number) {
  if (key === ' ') {
    drum(synth, dest, at, midiToHz(36 + harmony.root));
    return;
  }
  // Tension carries through a crossing, so the strings go on brightening all the way through it.
  const lift = Math.min(Math.max(tension - 1, 0) / 4, 8);
  const midi = keyNote(harmony, key);
  const pan = (strandIndex(key) - 3.5) * 0.1;
  synth.pluck({
    dest,
    at,
    midi,
    pan,
    cents: around(6),
    cutoff: (1700 + lift * 600) * (1 + around(0.1)),
    gain: 0.24 * (1 + around(0.12)),
    decay: 0.9,
    priority: 2,
  });
  if (lift >= 2) {
    const hz = midiToHz(midi) * 2;
    synth.tone({ dest, at, pan, hz, gain: Math.min(0.009 * lift, 0.045), decay: 0.3 });
  }
  if (lift >= 5) {
    const hz = midiToHz(midi) * 3;
    synth.tone({ dest, at, pan, hz, gain: 0.012, decay: 0.2 });
  }
}

/** Thumb drum for space. The upper partial keeps it audible on small speakers. */
function drum(synth: Synth, dest: AudioNode, at: number, hz: number) {
  const tune = 1 + around(0.015);
  synth.tone({ dest, at, hz: hz * 1.7 * tune, to: hz, gain: 0.17, decay: 0.2, priority: 2 });
  synth.tone({ dest, at, hz: hz * 3 * tune, gain: 0.05, decay: 0.09, type: 'triangle' });
  synth.noise({ dest, at, gain: 0.06, decay: 0.03, filter: { type: 'lowpass', hz: 700 } });
}

/** The most steps a run of clean words climbs. Past it the note holds, short of shrill. */
const RUN_TOP = 8;

/**
 * A clean word, the `run`th in a row: the stitch goes in, and a short string answers, a step higher
 * for each. Just after the last letter's own note, so that both are heard.
 */
export function cleanGroup({ synth, dest, harmony }: Kit, at: number, run: number) {
  const midi = scaleNote(harmony, Math.min(run - 1, RUN_TOP), 62);
  const then = at + 0.075;
  synth.tone({ dest, at: then, hz: 430, to: 300, gain: 0.06, decay: 0.05, priority: 2 });
  synth.pluck({ dest, at: then, midi, cutoff: 3000, gain: 0.18, decay: 0.4, priority: 3 });
  const hz = midiToHz(midi + 12);
  synth.tone({ dest, at: then + 0.02, hz, gain: 0.018, decay: 0.16, priority: 2 });
}

/**
 * The crossing added up: a note for each line as its band drops in, rising, then one chord as the
 * total lands. A best rings on above it.
 */
export function reckon(
  { synth, dest, harmony }: Kit,
  at: number,
  lines: number,
  timing: { line: (i: number) => number; total: number },
  best: boolean,
) {
  for (let i = 0; i < lines; i++) {
    const when = at + timing.line(i) + 0.12;
    const midi = scaleNote(harmony, i, 57);
    knock(synth, dest, when, 240, 0.08);
    synth.pluck({ dest, at: when, midi, cutoff: 3200, gain: 0.3, decay: 0.45, priority: 3 });
  }
  const land = at + timing.total;
  synth.tone({ dest, at: land, hz: 165, to: 70, gain: 0.34, decay: 0.3, priority: 3 });
  knock(synth, dest, land, 220, 0.2);
  const low = 36 + harmony.root;
  synth.pad({
    dest,
    at: land,
    midis: [low + 12, low + 19, low + 24, low + 28],
    cutoff: 1300,
    attack: 0.03,
    gain: 0.09,
    decay: 1.3,
    priority: 3,
  });
  [0, 2, 3, 5].forEach((degree, i) => {
    const midi = scaleNote(harmony, degree, 69);
    const when = land + i * 0.04;
    synth.pluck({ dest, at: when, midi, cutoff: 4200, gain: 0.24, decay: 1.1, priority: 3 });
  });
  if (!best) return;
  [5, 7, 10].forEach((degree, i) => {
    const hz = midiToHz(scaleNote(harmony, degree, 76));
    bell(synth, dest, land + 0.18 + i * 0.1, hz, 0.12, 1.5, (i - 1) * 0.4);
  });
}

/** Soft felt. Short, low and without any pitch that could sound like "wrong". */
export function miss({ synth, dest }: Kit, at: number) {
  synth.noise({
    dest,
    at,
    attack: 0.008,
    gain: 0.2,
    decay: 0.09,
    filter: { type: 'lowpass', hz: 420 },
    priority: 2,
  });
  synth.tone({ dest, at, attack: 0.008, hz: 170, to: 105, gain: 0.12, decay: 0.1, priority: 2 });
}

export function recovered({ synth, dest, harmony }: Kit, at: number) {
  [3, 5].forEach((degree, i) => {
    const midi = scaleNote(harmony, degree, 64);
    synth.pluck({ dest, at: at + 0.05 + i * 0.075, midi, cutoff: 3000, gain: 0.1, decay: 0.6 });
  });
}

/** A charm paying out: a light tick, so that many in a row never pile up. */
export function charm({ synth, dest }: Kit, at: number) {
  const hz = 2100 * (1 + around(0.03));
  synth.tone({ dest, at, hz, to: hz * 0.9, gain: 0.11, decay: 0.05 });
}

/** A charm's turn in the sum: a bead on the string, each one higher than the last. */
export function share({ synth, dest, harmony }: Kit, at: number, beat: number) {
  const midi = scaleNote(harmony, 2 + beat * 2, 69);
  synth.pluck({ dest, at, midi, cutoff: 4200, gain: 0.2, decay: 0.45, priority: 3 });
  bead(synth, dest, at, 700 * (1 + beat * 0.2));
}

/** A charm multiplying the line: a knock under its string, and louder than one that adds. */
export function times({ synth, dest, harmony }: Kit, at: number, beat: number) {
  knock(synth, dest, at, 260 * (1 + beat * 0.25), 0.18);
  const midi = scaleNote(harmony, 4 + beat * 2, 69);
  synth.pluck({ dest, at: at + 0.01, midi, cutoff: 4200, gain: 0.24, decay: 0.55, priority: 3 });
}

/** The Weave lands: one blow on the hull, as heavy as the line. */
export function slam({ synth, dest, harmony }: Kit, at: number, size: PullSize) {
  const { level } = PULL[size];
  const midi = 48 + harmony.root;
  synth.tone({ dest, at, hz: 150, to: 62, gain: 0.11 * level, decay: 0.22, priority: 3 });
  knock(synth, dest, at, 220, 0.09 * level);
  synth.pluck({ dest, at, midi, cutoff: 2400, gain: 0.08 * level, decay: 0.8, priority: 3 });
}

/** A mark on the thread is passed: its bell, higher and brighter for each. */
export function mark({ synth, dest, harmony }: Kit, at: number, index: number) {
  const hz = midiToHz(scaleNote(harmony, index * 2, 76));
  bell(synth, dest, at, hz, 0.24 + index * 0.02, 1.3 + index * 0.4, (index - 1) * 0.35);
  if (index === 2) bell(synth, dest, at + 0.14, hz * 1.5, 0.18, 1.8);
}

function bead(synth: Synth, dest: AudioNode, at: number, hz: number) {
  synth.tone({ dest, at, hz, to: hz * 0.82, gain: 0.08, decay: 0.045 });
  synth.noise({ dest, at, gain: 0.1, decay: 0.022, filter: { type: 'bandpass', hz: 2400, q: 3 } });
}

/** A knock on the hull. */
function knock(synth: Synth, dest: AudioNode, at: number, hz: number, gain: number) {
  synth.tone({ dest, at, hz: hz * 1.15, to: hz, gain, decay: 0.09, priority: 2 });
  synth.tone({ dest, at, hz: hz * 2.57, gain: gain * 0.3, decay: 0.045 });
  synth.noise({
    dest,
    at,
    gain: gain * 0.5,
    decay: 0.025,
    filter: { type: 'bandpass', hz: hz * 5, q: 1.5 },
  });
}

/** A small struck bell: a fundamental and two uneven partials. */
function bell(
  synth: Synth,
  dest: AudioNode,
  at: number,
  hz: number,
  gain: number,
  decay: number,
  pan = 0,
) {
  synth.tone({ dest, at, hz, gain, decay, pan });
  synth.tone({ dest, at, hz: hz * 2.76, gain: gain * 0.32, decay: decay * 0.45, pan });
  synth.tone({ dest, at, hz: hz * 5.4, gain: gain * 0.1, decay: decay * 0.2, pan });
}

/** What each size of pull sounds like: how loud, how many strings, and how bright. */
const PULL: Record<PullSize, { level: number; degrees: readonly number[]; cutoff: number }> = {
  small: { level: 0.75, degrees: [0, 2], cutoff: 1500 },
  good: { level: 1.35, degrees: [0, 2, 3, 5], cutoff: 2600 },
  near: { level: 2.15, degrees: [0, 2, 3, 5, 7, 9], cutoff: 3600 },
  best: { level: 2.95, degrees: [0, 2, 3, 5, 7, 9], cutoff: 4400 },
};

/**
 * Threads drawn through, the comb beaten home, then a chord as big as the line. Bells and the long
 * ring come only near the player's best, and a new best runs on up past them.
 */
export function pull({ synth, dest, harmony }: Kit, at: number, size: PullSize) {
  const { level, degrees, cutoff } = PULL[size];
  const top = size === 'near' || size === 'best';
  synth.noise({
    dest,
    at,
    attack: 0.3,
    gain: 0.1 * level,
    decay: 0.22,
    filter: { type: 'bandpass', hz: 320, to: 2600, q: 1.4 },
    priority: 3,
  });
  const beat = at + 0.42;
  synth.tone({ dest, at: beat, hz: 190, to: 92, gain: 0.2 * level, decay: 0.2, priority: 3 });
  knock(synth, dest, beat, 310, 0.1 * level);

  degrees.forEach((degree, i) => {
    synth.pluck({
      dest,
      at: beat + 0.04 + i * 0.045,
      midi: scaleNote(harmony, degree, 57),
      pan: around(0.3),
      cutoff,
      gain: 0.1 * level,
      decay: top ? 1.5 : 0.9,
      priority: 3,
    });
  });
  if (!top) return;
  const midi = 36 + harmony.root;
  synth.pad({
    dest,
    at: beat,
    midis: [midi + 12, midi + 19, midi + 28],
    cutoff: 900,
    attack: 0.08,
    gain: 0.04 * level,
    decay: 1.6,
    priority: 3,
  });
  [5, 7, 9].forEach((degree, i) => {
    const hz = midiToHz(scaleNote(harmony, degree, 74));
    bell(synth, dest, beat + 0.3 + i * 0.11, hz, 0.035 * level, 1.4, (i - 1) * 0.4);
  });
  if (size !== 'best') return;
  [7, 9, 10, 12].forEach((degree, i) => {
    synth.pluck({
      dest,
      at: beat + 0.55 + i * 0.075,
      midi: scaleNote(harmony, degree, 69),
      cutoff: 5000,
      gain: 0.17,
      decay: i === 3 ? 1.6 : 0.6,
      priority: 3,
    });
  });
  bell(synth, dest, beat + 0.85, midiToHz(scaleNote(harmony, 10, 74)), 0.13, 2.4);
}

/** Dust shaken loose. A crowd of moths makes one shimmer, not thirty chimes. */
export function felled({ synth, dest, harmony }: Kit, at: number, count: number) {
  const chimes = Math.min(count, 6);
  for (let i = 0; i < chimes; i++) {
    const degree = (i * 3 + Math.floor(Math.random() * 3)) % 8;
    const hz = midiToHz(scaleNote(harmony, degree, 81));
    bell(synth, dest, at + i * 0.065 + around(0.012), hz, 0.035, 0.55, around(0.6));
  }
  if (count > chimes) {
    synth.noise({
      dest,
      at,
      attack: 0.12,
      gain: 0.025,
      decay: 0.55,
      filter: { type: 'bandpass', hz: 6200, q: 1.2 },
    });
  }
  if (count > 0) flutter(synth, dest, at, 0.05, around(0.5));
}

/** Moth wings: quick soft puffs of air. */
export function flutter(synth: Synth, dest: AudioNode, at: number, gain: number, pan: number) {
  for (let i = 0; i < 6; i++) {
    synth.noise({
      dest,
      at: at + i * 0.052 + around(0.006),
      attack: 0.012,
      gain: gain * (1 - i * 0.13),
      decay: 0.03,
      pan,
      filter: { type: 'bandpass', hz: 950, q: 0.9 },
      priority: 0,
    });
  }
}

/** A thread snaps and a bell answers. */
export function knot({ synth, dest, harmony }: Kit, at: number) {
  synth.noise({ dest, at, gain: 0.11, decay: 0.03, filter: { type: 'highpass', hz: 2600 } });
  synth.tone({ dest, at, hz: 950, to: 210, type: 'triangle', gain: 0.1, decay: 0.08 });
  bell(synth, dest, at + 0.1, midiToHz(scaleNote(harmony, 5, 69)), 0.09, 1.6);
}

/** Every knot is loose: one quick run up the strings. */
export function allLoose({ synth, dest, harmony }: Kit, at: number) {
  [0, 2, 4, 7].forEach((degree, i) => {
    synth.pluck({
      dest,
      at: at + i * 0.07,
      midi: scaleNote(harmony, degree, 69),
      cutoff: 3400,
      gain: 0.08,
      decay: i === 3 ? 1.1 : 0.6,
      priority: 2,
    });
  });
}

/**
 * A short cadence while the guardian beats its way off and away. It is the biggest moment there is,
 * well above any pull.
 */
export function guardianLeaves({ synth, dest, harmony }: Kit, at: number) {
  const low = 36 + harmony.root;
  const chords = [harmony.chords[1], harmony.chords[3], harmony.chords[0]];
  chords.forEach((chord, i) => {
    synth.pad({
      dest,
      at: at + i * 0.85,
      midis: (chord ?? []).map((step) => low + 12 + step),
      cutoff: 1100,
      attack: 0.25,
      hold: i === 2 ? 0.8 : 0.3,
      gain: 0.24,
      decay: i === 2 ? 2.2 : 0.7,
      priority: 3,
    });
  });
  [2, 3, 5, 4, 6, 5].forEach((degree, i) => {
    synth.pluck({
      dest,
      at: at + i * 0.34,
      midi: scaleNote(harmony, degree, 62),
      cutoff: 3400,
      gain: 0.8,
      decay: i === 5 ? 1.2 : 0.8,
      priority: 3,
    });
  });
  bell(synth, dest, at + 2.1, midiToHz(scaleNote(harmony, 0, 81)), 0.5, 2.6);
  // Great wings, slower and further off with each beat.
  let beat = at + 0.3;
  for (let i = 0; i < 7; i++) {
    synth.noise({
      dest,
      at: beat,
      attack: 0.09,
      gain: 0.5 * (1 - i / 8),
      decay: 0.16,
      pan: i * 0.11,
      filter: { type: 'lowpass', hz: 760 - i * 70 },
      priority: 2,
    });
    beat += 0.32 + i * 0.035;
  }
}

/**
 * The finished sky: a string for each isle as its patch is woven, over chords that grow, then bells
 * as the whole of it lights. Timed to the canvas.
 */
function finale({ synth, dest, harmony }: Kit, at: number) {
  const low = 36 + harmony.root;
  const chords: [after: number, chord: number, hold: number, gain: number][] = [
    [0, 0, 1.2, 0.02],
    [2.2, 1, 0.8, 0.028],
    [3.8, 3, 0.6, 0.035],
    [5.4, 0, 2.2, 0.05],
  ];
  for (const [after, chord, hold, gain] of chords) {
    synth.pad({
      dest,
      at: at + after,
      midis: (harmony.chords[chord] ?? []).map((step) => low + 12 + step),
      cutoff: 1000 + after * 120,
      attack: 1,
      hold,
      gain,
      decay: after > 5 ? 3 : 1.4,
      priority: 3,
    });
  }
  for (let isle = 0; isle < 10; isle++) {
    synth.pluck({
      dest,
      at: at + 0.4 + isle * 0.46,
      midi: scaleNote(harmony, isle, 55),
      pan: (isle - 4.5) * 0.12,
      cutoff: 2000 + isle * 180,
      gain: 0.08 + isle * 0.005,
      decay: 1.3,
      priority: 3,
    });
  }
  [5, 7, 9, 10].forEach((degree, i) => {
    const hz = midiToHz(scaleNote(harmony, degree, 67));
    bell(synth, dest, at + 5.5 + i * 0.22, hz, 0.05, 2.4, (i - 1.5) * 0.35);
  });
  synth.noise({
    dest,
    at: at + 4.6,
    attack: 1.2,
    gain: 0.035,
    decay: 1.6,
    filter: { type: 'bandpass', hz: 900, to: 5200, q: 0.9 },
  });
}

export function uiSound(kit: Kit, at: number, sound: UiSound) {
  const { synth, dest, harmony } = kit;
  const string = (degree: number, after: number, gain: number) =>
    synth.pluck({
      dest,
      at: at + after,
      midi: scaleNote(harmony, degree, 64),
      cutoff: 2800,
      gain,
      decay: 0.45,
    });
  switch (sound) {
    case 'finale':
      finale(kit, at);
      break;
    case 'move':
      bead(synth, dest, at, 760 * (1 + around(0.04)));
      break;
    case 'choose':
      knock(synth, dest, at, 330, 0.13);
      string(5, 0.015, 0.09);
      break;
    case 'back':
      knock(synth, dest, at, 235, 0.11);
      string(2, 0.02, 0.06);
      break;
    case 'buy':
      for (let i = 0; i < 3; i++) bead(synth, dest, at + i * 0.055, 900 + i * 190);
      knock(synth, dest, at + 0.18, 220, 0.22);
      for (const [i, degree] of [0, 2, 3, 5].entries()) string(degree, 0.2 + i * 0.05, 0.16);
      bell(synth, dest, at + 0.3, midiToHz(scaleNote(harmony, 5, 76)), 0.13, 1.6);
      bell(synth, dest, at + 0.46, midiToHz(scaleNote(harmony, 7, 76)), 0.09, 1.8, 0.3);
      break;
    // A crossing done with thread to spare: a quick climb once the last pull has sounded.
    case 'early':
      for (const [i, degree] of [2, 4, 5, 7].entries()) string(degree, 1.1 + i * 0.09, 0.15);
      bell(synth, dest, at + 1.5, midiToHz(scaleNote(harmony, 7, 76)), 0.09, 1.6);
      break;
    case 'deny':
      knock(synth, dest, at, 165, 0.09);
      knock(synth, dest, at + 0.11, 150, 0.07);
      break;
    case 'page':
      synth.noise({
        dest,
        at,
        attack: 0.07,
        gain: 0.09,
        decay: 0.15,
        filter: { type: 'bandpass', hz: 800, to: 3200, q: 0.8 },
      });
      break;
  }
}
