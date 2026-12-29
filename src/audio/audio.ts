/** All the sound, made on the spot with Web Audio. Silent, never broken, where there is none. */
import type { Settings } from '../app/profile.ts';
import type { GameEvent } from '../game/types.ts';
import { type AudioApi, RECKON_MS, reckonAt, SUM_LEAD, SUM_STEP, slamAt } from './api.ts';
import * as fx from './effects.ts';
import { createGraph } from './graph.ts';
import { createMusic } from './music.ts';
import { HARMONY, type Scene } from './scale.ts';
import { createBank, createSynth } from './synth.ts';
import { createVoiceLimiter } from './voices.ts';

/** Just far enough ahead that a sound is never scheduled in the past. */
const LEAD = 0.004;
const TICK_MS = 200;
const MAX_EFFECT_VOICES = 48;
const MAX_MUSIC_VOICES = 24;
/** Charms can fire on every letter; closer together than this they blur. */
const CHARM_GAP = 0.09;

function browserContext(): BaseAudioContext | null {
  const Context = globalThis.AudioContext;
  return Context ? new Context({ latencyHint: 'interactive' }) : null;
}

function build(ctx: BaseAudioContext, settings: Settings) {
  const graph = createGraph(ctx, settings);
  const effects = createVoiceLimiter(MAX_EFFECT_VOICES);
  const tunes = createVoiceLimiter(MAX_MUSIC_VOICES);
  const bank = createBank(ctx);
  const synth = createSynth(ctx, bank, effects);
  const music = createMusic(ctx, createSynth(ctx, bank, tunes), graph);
  return { ctx, graph, synth, music, limiters: [effects, tunes] };
}

/** `makeContext` is for rendering offline; the game never passes it. */
export function createAudio(
  settings: Settings,
  makeContext: () => BaseAudioContext | null = browserContext,
): AudioApi {
  const page = globalThis.document;
  let current = settings;
  let rig: ReturnType<typeof build> | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let destroyed = false;
  let scene: Scene | null = null;
  let pace: number | null = null;
  let tension = 1;
  /** Clean words in a row just now, which each one's note climbs by. */
  let run = 0;
  let lastCharm = 0;

  const live = () => (rig && !page?.hidden ? rig : null);

  /** Offline contexts run when told to render; only a live one is woken. */
  function wake(ctx: BaseAudioContext): void {
    if ('startRendering' in ctx || ctx.state === 'running') return;
    void (ctx as AudioContext).resume?.().catch(() => {});
  }

  function visibility(): void {
    if (!rig) return;
    const { ctx, graph } = rig;
    if (page.hidden) {
      graph.fade(0);
      setTimeout(() => {
        if (page.hidden && ctx.state === 'running') {
          void (ctx as AudioContext).suspend?.().catch(() => {});
        }
      }, 60);
    } else {
      wake(ctx);
      graph.fade(1);
    }
  }

  const kit = (dest: AudioNode, synth: fx.Kit['synth']): fx.Kit => ({
    synth,
    dest,
    harmony: HARMONY[scene ?? 'crossing'],
  });

  function handle(events: readonly GameEvent[], opts: { missSound: boolean }): void {
    const on = live();
    if (!on) return;
    wake(on.ctx);
    const { graph, synth, music } = on;
    const sound = kit(graph.sfx, synth);
    const now = on.ctx.currentTime + LEAD;
    const pulled = events.some((e) => e.type === 'pull');
    // What follows a pull waits for the comb to land.
    const after = now + (pulled ? 0.55 : 0);
    let fallen = 0;
    let knots = 0;
    let slam = 0;

    for (const event of events) {
      switch (event.type) {
        case 'stitch':
          music.press();
          fx.stitch(sound, now, event.key, tension);
          break;
        case 'miss':
          music.press();
          if (opts.missSound) fx.miss(sound, now);
          break;
        case 'lost':
          music.press();
          break;
        case 'recovered':
          fx.recovered(sound, now);
          break;
        case 'group':
          tension = event.tension;
          music.setTension(tension);
          run = event.clean ? run + 1 : 0;
          if (event.clean) fx.cleanGroup(sound, now, run);
          break;
        case 'charm':
          // Those that fire as the line ends have their say at the pull.
          if (!pulled && now - lastCharm >= CHARM_GAP) {
            lastCharm = now;
            fx.charm(sound, now);
          }
          break;
        case 'pull':
          fx.pull(sound, now, event.size);
          // Each charm a step higher, then the Weave lands: the same beats as the screen.
          event.steps.forEach((step, i) => {
            const at = now + SUM_LEAD + SUM_STEP * i;
            if (step.times !== 1) fx.times(sound, at, i);
            else fx.share(sound, at, i);
          });
          slam = slamAt(event.steps.length);
          fx.slam(sound, now + slam, event.size);
          graph.duck(now, 1.8, 0.5);
          break;
        case 'felled':
          fallen += event.moths.length;
          break;
        case 'knot':
          if (event.requirement.met) fx.knot(sound, after + 0.35 + knots++ * 0.4);
          break;
        // It follows the knots that snapped in the same line.
        case 'allLoose':
          fx.allLoose(sound, after + 0.55 + knots * 0.4);
          break;
        // After the pull has had its say, so that the bell is heard.
        case 'mark':
          fx.mark(sound, now + slam + 0.75 + event.index * 0.2, event.index);
          break;
        case 'guardianLeaves': {
          const start = after + 0.9;
          fx.guardianLeaves(sound, start);
          graph.duck(start, 4.5, 0.15);
          break;
        }
      }
    }
    if (fallen > 0) fx.felled(sound, after, fallen);
  }

  return {
    unlock() {
      if (destroyed) return;
      if (!rig) {
        try {
          const ctx = makeContext();
          if (!ctx) return;
          rig = build(ctx, current);
        } catch {
          // A machine with no usable audio device: play on in silence.
          return;
        }
        page?.addEventListener('visibilitychange', visibility);
        timer = setInterval(() => live()?.music.tick(), TICK_MS);
        if (scene) rig.music.scene(scene);
        rig.music.beat(pace);
      }
      if (!page?.hidden) wake(rig.ctx);
    },
    configure(next) {
      current = next;
      rig?.graph.configure(next);
    },
    handle,
    ui(sound) {
      const on = live();
      if (on) fx.uiSound(kit(on.graph.ui, on.synth), on.ctx.currentTime + LEAD, sound);
    },
    reckon(lines, best) {
      const on = live();
      if (!on) return;
      const now = on.ctx.currentTime + LEAD;
      on.graph.duck(now, RECKON_MS / 1000, 0.4);
      fx.reckon(kit(on.graph.sfx, on.synth), now, lines, reckonAt(lines), best);
    },
    music(next) {
      // Said as a crossing begins, too: no run is carried into one.
      run = 0;
      if (next !== scene) tension = 1;
      scene = next;
      rig?.music.scene(next);
    },
    beat(wpm) {
      pace = wpm;
      rig?.music.beat(wpm);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearInterval(timer);
      page?.removeEventListener('visibilitychange', visibility);
      if (!rig) return;
      const { ctx, graph, music, limiters } = rig;
      rig = null;
      graph.fade(0);
      for (const limiter of limiters) limiter.stopAll(ctx.currentTime + 0.05);
      setTimeout(() => {
        music.destroy();
        graph.destroy();
        if (ctx.state !== 'closed') void (ctx as AudioContext).close?.().catch(() => {});
      }, 120);
    },
  };
}
