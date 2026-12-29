/**
 * master <- music (through a duck) / sfx / ui, then a fade for hiding the tab, a DC blocker and the
 * limiter. UI follows the effects slider.
 */
import type { Settings } from '../app/profile.ts';
import { limiterCurve, sliderGain } from './gain.ts';

export function ramp(param: AudioParam, value: number, now: number, seconds: number): void {
  const from = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

const EFFECT_LIFT = 1.4;

export function createGraph(ctx: BaseAudioContext, settings: Settings) {
  const gain = (value: number, to: AudioNode): GainNode => {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };

  const limiter = ctx.createWaveShaper();
  limiter.curve = limiterCurve();
  limiter.connect(ctx.destination);
  const blocker = ctx.createBiquadFilter();
  blocker.type = 'highpass';
  blocker.frequency.value = 28;
  blocker.Q.value = 0.5;
  blocker.connect(limiter);

  const fade = gain(1, blocker);
  const master = gain(sliderGain(settings.master), fade);
  const duck = gain(1, master);
  const music = gain(sliderGain(settings.music), duck);
  // The effects are made soft, for typing; this lifts them all to where the big moments carry.
  const lift = gain(EFFECT_LIFT, master);
  const sfx = gain(sliderGain(settings.sfx), lift);
  const ui = gain(sliderGain(settings.sfx), lift);
  const nodes = [limiter, blocker, fade, master, duck, music, lift, sfx, ui];

  let duckUntil = 0;
  let duckLevel = 1;

  return {
    music,
    sfx,
    ui,
    configure(next: Settings): void {
      const now = ctx.currentTime;
      ramp(master.gain, sliderGain(next.master), now, 0.05);
      ramp(music.gain, sliderGain(next.music), now, 0.05);
      ramp(sfx.gain, sliderGain(next.sfx), now, 0.05);
      ramp(ui.gain, sliderGain(next.sfx), now, 0.05);
    },
    fade(to: 0 | 1): void {
      ramp(fade.gain, to, ctx.currentTime, 0.04);
    },
    /** Lower the music to `level` from `at` for `seconds`, then let it back up slowly. */
    duck(at: number, seconds: number, level: number): void {
      duckLevel = at < duckUntil ? Math.min(duckLevel, level) : level;
      duckUntil = Math.max(duckUntil, at + seconds);
      ramp(duck.gain, duckLevel, at, 0.12);
      duck.gain.setValueAtTime(duckLevel, duckUntil);
      duck.gain.linearRampToValueAtTime(1, duckUntil + 0.9);
    },
    destroy(): void {
      for (const node of nodes) node.disconnect();
    },
  };
}

export type Graph = ReturnType<typeof createGraph>;
