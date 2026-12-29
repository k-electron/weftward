/**
 * The few instruments everything is made from. Each call schedules one voice on the audio clock:
 * source -> filter -> envelope -> cut-off -> pan -> bus, all freed when the source ends.
 */
import { pluckSamples } from './pluck.ts';
import { midiToHz } from './scale.ts';
import type { Voice, VoiceLimiter } from './voices.ts';

export interface Shape {
  dest: AudioNode;
  at: number;
  /** Peak level. */
  gain: number;
  attack?: number;
  /** Time at full level before the decay. */
  hold?: number;
  decay: number;
  pan?: number;
  priority?: number;
  /** Share of the peak the decay heads for. Strings keep more, having a ring of their own. */
  tail?: number;
}

export interface Filter {
  type: BiquadFilterType;
  hz: number;
  /** Sweep to this frequency over the life of the sound. */
  to?: number;
  q?: number;
}

const PLUCK_SECONDS = 1.3;
const PLUCK_TAKES = 3;
const SILENT = 0.001;
const RELEASE = 0.04;

/** The sampled strings and noise, made once and shared by every synth on a context. */
export function createBank(ctx: BaseAudioContext) {
  const strings = new Map<string, { buffer: AudioBuffer; hz: number }>();
  let lastTake = 0;

  const white = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const whiteData = white.getChannelData(0);
  for (let i = 0; i < whiteData.length; i++) whiteData[i] = Math.random() * 2 - 1;

  return {
    white,
    string(midi: number): { buffer: AudioBuffer; hz: number } {
      // Never the same take twice in a row, so a repeated key doesn't sound like a machine.
      lastTake = (lastTake + 1 + Math.floor(Math.random() * (PLUCK_TAKES - 1))) % PLUCK_TAKES;
      const id = `${midi}:${lastTake}`;
      let found = strings.get(id);
      if (!found) {
        const made = pluckSamples(midiToHz(midi), ctx.sampleRate, PLUCK_SECONDS);
        const buffer = ctx.createBuffer(1, made.data.length, ctx.sampleRate);
        buffer.copyToChannel(made.data, 0);
        found = { buffer, hz: made.hz };
        strings.set(id, found);
      }
      return found;
    },
  };
}

export function createSynth(
  ctx: BaseAudioContext,
  bank: ReturnType<typeof createBank>,
  limiter: VoiceLimiter,
) {
  function voice(
    shape: Shape,
    build: () => AudioScheduledSourceNode[],
    filter: Filter | undefined,
    offset = 0,
  ): Voice | null {
    const { at, gain, attack = 0.004, hold = 0, decay, tail = SILENT } = shape;
    const peakAt = at + attack;
    const end = peakAt + hold + decay + RELEASE;

    // Room is asked for before any node is made, so a refused sound costs nothing.
    let cut: GainNode | null = null;
    let sources: AudioScheduledSourceNode[] = [];
    let stopped = false;
    const made: Voice = {
      start: at,
      end: end + 0.005,
      priority: shape.priority ?? 1,
      stop(when) {
        if (stopped || !cut) return;
        stopped = true;
        cut.gain.setValueAtTime(1, when);
        cut.gain.linearRampToValueAtTime(0, when + 0.03);
        for (const s of sources) s.stop(when + 0.035);
      },
    };
    if (!limiter.admit(made, ctx.currentTime)) return null;

    const env = ctx.createGain();
    cut = ctx.createGain();
    const chain: AudioNode[] = [env, cut];
    if (shape.pan !== undefined) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = shape.pan;
      chain.push(pan);
    }
    let input: AudioNode = env;
    if (filter) {
      const biquad = ctx.createBiquadFilter();
      biquad.type = filter.type;
      biquad.frequency.setValueAtTime(filter.hz, at);
      if (filter.to) biquad.frequency.exponentialRampToValueAtTime(filter.to, end);
      biquad.Q.value = filter.q ?? 0.7;
      biquad.connect(env);
      input = biquad;
    }
    sources = build();
    const nodes: AudioNode[] = [...sources, ...chain, ...(input === env ? [] : [input])];

    env.gain.value = 0;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(gain, peakAt);
    if (hold > 0) env.gain.setValueAtTime(gain, peakAt + hold);
    env.gain.exponentialRampToValueAtTime(Math.max(gain * tail, 1e-6), end - RELEASE);
    env.gain.linearRampToValueAtTime(0, end);

    chain.reduce((from, to) => {
      from.connect(to);
      return to;
    });
    (chain.at(-1) as AudioNode).connect(shape.dest);
    for (const s of sources) {
      s.connect(input);
      if ('buffer' in s) (s as AudioBufferSourceNode).start(at, offset);
      else s.start(at);
      s.stop(end + 0.005);
    }
    (sources[0] as AudioScheduledSourceNode).onended = () => {
      for (const n of nodes) n.disconnect();
      limiter.release(made);
    };
    return made;
  }

  return {
    /** A string. `cutoff` sets how bright it is. */
    pluck(o: Shape & { midi: number; cents?: number; cutoff?: number }): Voice | null {
      const build = () => {
        const { buffer, hz } = bank.string(o.midi);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = (midiToHz(o.midi) / hz) * 2 ** ((o.cents ?? 0) / 1200);
        return [source];
      };
      const filter: Filter = { type: 'lowpass', hz: o.cutoff ?? 2400, q: 0.5 };
      return voice({ tail: 0.08, ...o }, build, filter);
    },

    /** A plain oscillator, optionally gliding: knocks, bells, drums. */
    tone(o: Shape & { hz: number; to?: number; type?: OscillatorType }): Voice | null {
      const build = () => {
        const osc = ctx.createOscillator();
        osc.type = o.type ?? 'sine';
        osc.frequency.setValueAtTime(o.hz, o.at);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, o.at + o.decay);
        return [osc];
      };
      return voice(o, build, undefined);
    },

    /** Filtered noise: felt, cloth, breath, wings. */
    noise(o: Shape & { filter: Filter }): Voice | null {
      const build = () => {
        const source = ctx.createBufferSource();
        source.buffer = bank.white;
        source.loop = true;
        return [source];
      };
      return voice(o, build, o.filter, Math.random() * 1.9);
    },

    /** Several slow notes under one swell. */
    pad(o: Shape & { midis: readonly number[]; cutoff: number }): Voice | null {
      const build = () =>
        o.midis.map((midi) => {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = midiToHz(midi);
          osc.detune.value = Math.random() * 8 - 4;
          return osc;
        });
      return voice(o, build, { type: 'lowpass', hz: o.cutoff });
    },
  };
}

export type Synth = ReturnType<typeof createSynth>;
