/**
 * Generative music and the optional beat. Nothing here has a pulse of its own: chords, phrases and
 * silences come at uneven times, so it never tells the typist to hurry.
 */
import type { Graph } from './graph.ts';
import { HARMONY, midiToHz, type Scene, scaleNote } from './scale.ts';
import type { Synth } from './synth.ts';
import type { Voice } from './voices.ts';

type Range = readonly [number, number];

interface Mood {
  /** Seconds each chord lasts. */
  chord: Range;
  /** Seconds of rest between phrases, and notes in a phrase. */
  rest: Range;
  notes: Range;
  pluck: number;
  pad: number;
}

const MOODS: Record<Scene, Mood> = {
  title: { chord: [9, 14], rest: [3, 7], notes: [4, 7], pluck: 0.075, pad: 0.035 },
  homerow: { chord: [10, 16], rest: [4, 10], notes: [3, 7], pluck: 0.065, pad: 0.03 },
  crossing: { chord: [12, 19], rest: [6, 12], notes: [2, 4], pluck: 0.085, pad: 0.05 },
  quiet: { chord: [14, 22], rest: [12, 24], notes: [2, 3], pluck: 0.04, pad: 0.018 },
};

/** How far ahead to schedule, and how long a stop means the sky holds its breath. */
export const LOOKAHEAD = 1.5;
const BREATH_AFTER = 2.5;
const CROSSFADE = 2.5;

const between = ([low, high]: Range): number => low + Math.random() * (high - low);

interface Playing {
  scene: Scene;
  fader: GainNode;
  calm: GainNode;
  stirred: GainNode;
  voices: Set<Voice>;
  nextChord: number;
  nextNote: number;
  nextStir: number;
  chord: number;
  hushed: boolean;
  notesLeft: number;
  degree: number;
}

export function createMusic(ctx: BaseAudioContext, synth: Synth, graph: Graph) {
  let playing: Playing | null = null;
  let retired: { playing: Playing; at: number }[] = [];
  let tension = 1;
  let lastPress = Number.NEGATIVE_INFINITY;
  let mix = '';

  let beatEvery = 0;
  let nextBeat = 0;
  const ticks = new Set<Voice>();

  function keep(set: Set<Voice>, voice: Voice | null): void {
    for (const v of set) if (v.end < ctx.currentTime) set.delete(v);
    if (voice) set.add(voice);
  }

  function node(to: AudioNode, value: number): GainNode {
    const made = ctx.createGain();
    made.gain.value = value;
    made.connect(to);
    return made;
  }

  function open(scene: Scene): Playing {
    const now = ctx.currentTime;
    const fader = node(graph.music, 0);
    fader.gain.setValueAtTime(0, now);
    fader.gain.linearRampToValueAtTime(1, now + CROSSFADE);
    mix = '';
    return {
      scene,
      fader,
      calm: node(fader, 1),
      stirred: node(fader, 0),
      voices: new Set(),
      nextChord: now + 0.1,
      nextNote: now + between([1.5, 3]),
      nextStir: now + 1,
      chord: 0,
      hushed: false,
      notesLeft: 0,
      degree: 3,
    };
  }

  function retire(old: Playing): void {
    const now = ctx.currentTime;
    old.fader.gain.cancelScheduledValues(now);
    old.fader.gain.setValueAtTime(old.fader.gain.value, now);
    old.fader.gain.linearRampToValueAtTime(0, now + CROSSFADE);
    for (const v of old.voices) v.stop(now + CROSSFADE);
    retired.push({ playing: old, at: now + CROSSFADE + 0.2 });
  }

  function disconnect(p: Playing): void {
    for (const n of [p.calm, p.stirred, p.fader]) n.disconnect();
  }

  function chord(p: Playing, at: number): void {
    const mood = MOODS[p.scene];
    const { root, chords } = HARMONY[p.scene];
    const length = between(mood.chord);
    p.nextChord = at + length;
    // Now and then the pad says nothing at all. Silence is part of it, but never twice running.
    const hush = p.chord > 0 && !p.hushed && Math.random() < 0.2;
    p.hushed = hush;
    p.chord++;
    if (hush) return;
    const home = p.chord % 4 === 1;
    const steps = chords[home ? 0 : 1 + Math.floor(Math.random() * (chords.length - 1))] ?? [];
    keep(
      p.voices,
      synth.pad({
        dest: p.calm,
        at,
        midis: steps.map((step) => 36 + root + step),
        cutoff: 750,
        attack: 3,
        hold: length - 5,
        decay: 4,
        gain: mood.pad,
      }),
    );
    if (Math.random() < 0.35) {
      keep(
        p.voices,
        synth.noise({
          dest: p.calm,
          at: at + between([1, 4]),
          attack: 2.2,
          decay: 2.8,
          gain: 0.012,
          filter: { type: 'bandpass', hz: 520, to: 380, q: 1.1 },
        }),
      );
    }
  }

  function note(p: Playing, at: number): void {
    const mood = MOODS[p.scene];
    if (p.notesLeft <= 0) p.notesLeft = Math.round(between(mood.notes));
    const step = [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)] as number;
    p.degree = Math.min(9, Math.max(0, p.degree + step));
    p.notesLeft--;
    const last = p.notesLeft === 0;
    keep(
      p.voices,
      synth.pluck({
        dest: p.calm,
        at,
        midi: scaleNote(HARMONY[p.scene], p.degree, 57),
        pan: between([-0.4, 0.4]),
        cutoff: between([1400, 2600]),
        gain: mood.pluck * between([0.7, 1]),
        decay: last ? 1.25 : 1,
      }),
    );
    p.nextNote = at + (last ? between(mood.rest) : between([0.45, 1.3]));
  }

  /** The crossing's second layer: a high harp that is only heard while the line is tense. */
  function stir(p: Playing, at: number): void {
    const level = stirLevel();
    p.nextStir = at + between([0.55, 1.7]);
    if (level <= 0 || at - lastPress > BREATH_AFTER) return;
    const midi = scaleNote(HARMONY[p.scene], Math.floor(Math.random() * 6), 69);
    keep(
      p.voices,
      synth.pluck({
        dest: p.stirred,
        at,
        midi,
        pan: between([-0.6, 0.6]),
        cutoff: 3000,
        gain: 0.05,
        decay: 1,
      }),
    );
    if (level > 0.6 && Math.random() < 0.25) {
      keep(
        p.voices,
        synth.tone({
          dest: p.stirred,
          at: at + 0.1,
          hz: midiToHz(midi + 12),
          gain: 0.012,
          decay: 1.4,
        }),
      );
    }
  }

  const stirLevel = (): number => Math.min(1, Math.max(0, (tension - 1) / 30));

  function setMix(): void {
    if (playing?.scene !== 'crossing') return;
    const held = ctx.currentTime - lastPress > BREATH_AFTER;
    const calm = held ? 0.35 : 1;
    const stirred = held ? 0 : stirLevel();
    const next = `${calm}:${stirred}`;
    if (next === mix) return;
    mix = next;
    playing.calm.gain.setTargetAtTime(calm, ctx.currentTime, held ? 1.2 : 0.4);
    playing.stirred.gain.setTargetAtTime(stirred, ctx.currentTime, held ? 0.8 : 0.4);
  }

  function tick(): void {
    const now = ctx.currentTime;
    const until = now + LOOKAHEAD;
    retired = retired.filter((r) => {
      if (r.at > now) return true;
      disconnect(r.playing);
      return false;
    });
    const p = playing;
    if (p) {
      // After a stall, start again from now rather than playing what was missed all at once.
      if (p.nextChord < now) p.nextChord = now;
      if (p.nextNote < now) p.nextNote = now;
      if (p.nextStir < now) p.nextStir = now;
      while (p.nextChord < until) chord(p, p.nextChord);
      while (p.nextNote < until) note(p, p.nextNote);
      while (p.scene === 'crossing' && p.nextStir < until) stir(p, p.nextStir);
      setMix();
    }
    if (beatEvery > 0) {
      if (nextBeat < now) nextBeat = now;
      for (; nextBeat < until; nextBeat += beatEvery) {
        keep(
          ticks,
          synth.tone({ dest: graph.sfx, at: nextBeat, hz: 880, to: 720, gain: 0.04, decay: 0.035 }),
        );
      }
    }
  }

  return {
    tick,
    scene(next: Scene): void {
      if (playing?.scene === next) return;
      if (playing) retire(playing);
      tension = 1;
      playing = open(next);
      tick();
    },
    /** Words a minute, one tick a character, five characters a word. */
    beat(wpm: number | null): void {
      const every = wpm && wpm > 0 ? 12 / wpm : 0;
      if (every === beatEvery) return;
      beatEvery = every;
      for (const v of ticks) v.stop(ctx.currentTime);
      ticks.clear();
      nextBeat = ctx.currentTime + 0.1;
      tick();
    },
    setTension(next: number): void {
      tension = next;
      setMix();
    },
    press(): void {
      lastPress = ctx.currentTime;
      setMix();
    },
    destroy(): void {
      if (playing) disconnect(playing);
      for (const r of retired) disconnect(r.playing);
      playing = null;
      retired = [];
      beatEvery = 0;
    },
  };
}
