/**
 * A crossing: the Weftward flies at an isle tied up by a guardian, moths come on one beat per
 * press, needles leave the words, and each finished line weaves a band of sky.
 */
import { Container } from 'pixi.js';
import type { GameEvent } from '../../game/types.ts';
import type { StageScene } from '../api.ts';
import { wornColors } from '../finishes.ts';
import { createComb } from '../fx/comb.ts';
import { createDust } from '../fx/dust.ts';
import { createNeedles, type Point2 } from '../fx/needles.ts';
import { yarn } from '../fx/rope.ts';
import { createTether } from '../fx/tether.ts';
import {
  type Frame,
  fellLine,
  type PullShape,
  pullShape,
  TEXT_LINE,
  worldPerPx,
} from '../layout.ts';
import { clamp, damp, easeInOut, easeOut, lerp, ramp, rng } from '../math.ts';
import { buildGuardian } from '../models/guardian.ts';
import { buildIsle } from '../models/isle.ts';
import { createMoths } from '../models/moths.ts';
import { buildShuttle } from '../models/shuttle.ts';
import { DYE, mix } from '../palette.ts';
import { PITCH_Y } from '../sky/shader.ts';
import { SkyMode } from '../sky/sky.ts';
import { createWorld } from '../world.ts';
import type { Env, Scene } from './scene.ts';

const PULL_TIME = 1.15;
/** Seconds between a last press and the swarm all but freezing. */
const BEAT_GLOW = 0.32;

export function createCrossingScene(
  env: Env,
  request: Extract<StageScene, { name: 'crossing' }>,
): Scene {
  const { sky, textures } = env;
  const world = createWorld();
  const colors = wornColors(request.worn);
  const rand = rng(request.seed);
  const thread = colors.thread;

  const node = new Container();
  const trail = yarn(textures.thread, 3.2, thread[0], 26);
  const mooring = new Container();
  mooring.addChild(trail.node);
  const tether = createTether(textures);
  const comb = createComb();
  const needles = createNeedles(textures);
  const dust = createDust(textures);
  node.addChild(comb.node, mooring, world.view, tether.node, needles.node, dust.node);

  const shuttle = buildShuttle(world, colors);
  const isleNode = world.mesh(buildIsle(request.level * 13 + 1), 'wood');
  const guardian = buildGuardian(world, env.renderer, request.level);
  const moths = createMoths(world, (spot, amount) => {
    dust.puff(spot.x, spot.y, Math.min(16, 6 + amount), DYE.dust, true);
    dust.puff(spot.x, spot.y, 5, 0xb9ab97, false, 0.7);
  });
  world.view.root.addChild(isleNode, guardian.node, moths.node, shuttle.node);

  // Three or four knots at first; more appear if the level asks for more.
  tether.tie(3 + Math.min(2, Math.floor((request.level - 1) / 3)));

  let frame: Frame = { w: 1, h: 1, u: 1 };
  let time = 0;
  let swarmClock = rand() * 10;
  let sinceBeat = 10;
  let mended = clamp(request.mended);
  let mendedShown = mended;
  /** 0 far .. 1 close; grows with every line. */
  let near = 0;
  let nearShown = 0;
  let pull: { t: number; shape: PullShape; struck: boolean } | null = null;
  /** Seconds since the guardian slipped its last knot, or -1. */
  let leaving = -1;
  let flinch = 0;

  const isle: Point2 = { x: 0, y: 0 };
  let isleRadius = 100;
  const perch: Point2 = { x: 0, y: 0 };
  const sink: Point2 = { x: 0, y: 0 };
  const belly: Point2 = { x: 0, y: 0 };
  const stake: Point2 = { x: 0, y: 0 };

  function place(dt: number, shake: Point2): void {
    const { w, h, u } = frame;
    const still = env.settings().reduceMotion;
    const drift = still ? 0 : 1;
    const k = easeInOut(nearShown);
    isle.x = lerp(0.68, 0.79, k) * w;
    isle.y = lerp(0.31, 0.37, k) * h + Math.sin(time * 0.5) * 3 * u * drift;
    isleRadius = lerp(100, 162, k) * u;

    const camera = world.view.camera;
    const px = worldPerPx(10, h);
    camera.position.set(
      (-shake.x + Math.sin(time * 0.13) * 7 * drift * u) * px,
      (shake.y + Math.cos(time * 0.17) * 4 * drift * u) * px,
      0,
    );

    const isleDepth = 14;
    isleNode.position.copyFrom(world.at(isle.x, isle.y, isleDepth, frame));
    isleNode.scale.set(isleRadius * worldPerPx(isleDepth, h));
    isleNode.rotation.set(0.2, 0.35 + Math.sin(time * 0.11) * 0.06 * drift, 0);

    const gone = Math.max(leaving, 0);
    // She steps out into open sky to spread her wings, then climbs away.
    const out = easeInOut((gone - 0.7) / 2);
    const rise = easeInOut((gone - 3.2) / 3.6);
    perch.x = lerp(lerp(isle.x, w * 0.62, out), w * 0.5, rise);
    perch.y = lerp(isle.y - isleRadius * 0.98, h * 0.29, out) - rise * (h * 0.29 + 320 * u);
    perch.y += Math.sin(time * 0.9) * 3 * u * drift;
    const guardianDepth = 12.4;
    guardian.node.position.copyFrom(world.at(perch.x, perch.y, guardianDepth, frame));
    const span = isleRadius * lerp(0.98, 1.65, ramp(gone, 0.8, 2.8));
    guardian.node.scale.set(span * worldPerPx(guardianDepth, h) * (1 - flinch * 0.03));
    guardian.node.rotation.set(
      0,
      0,
      still ? 0 : Math.sin(time * 0.4) * 0.03 + rise * Math.sin(gone) * 0.08,
    );

    const flying = ramp(gone, 3, 3.9);
    const breathe = Math.sin(swarmClock * 1.7) * 0.07 + flinch * 0.14;
    const beat = flying * Math.sin(gone * (still ? 2 : 4.6)) * 0.55;
    const open = leaving < 0 ? 0.62 : lerp(0.62, 1, easeOut((gone - 0.8) / 1.5));
    guardian.pose(open, breathe * (1 - flying) + beat, leaving < 0 ? 0.3 : ramp(gone, 0.9, 2.4));

    belly.x = perch.x - isleRadius * 0.08;
    belly.y = perch.y + isleRadius * 0.3;
    stake.x = isle.x - isleRadius * 1.02;
    stake.y = isle.y + isleRadius * 0.02;

    // The Weftward rides low on the left, nose towards the isle.
    const bob = Math.sin(time * 1.1) * 6 * u * drift;
    const sx = lerp(0.17, 0.24, k) * w;
    const sy = h * 0.855 + bob;
    const depth = 9;
    shuttle.node.position.copyFrom(world.at(sx, sy, depth, frame));
    shuttle.node.scale.set(146 * u * worldPerPx(depth, h));
    shuttle.node.rotation.set(0.14, 0.42, 0.1 + Math.sin(time * 1.1 + 1) * 0.025 * drift);
    shuttle.sail.scale.z = 1 + Math.sin(time * 1.6) * 0.14 * drift;
    shuttle.spool.rotation.x += dt * (0.1 + Math.max(0, 1 - sinceBeat / BEAT_GLOW) * 6);
    shuttle.pennant.rotation.y = Math.sin(time * 3.1) * 0.3 * drift;
    shuttle.bird.rotation.z = Math.max(0, 1 - sinceBeat / BEAT_GLOW) * -0.16;
    sink.x = sx - 30 * u;
    sink.y = sy - 16 * u;

    const sternX = sx - 146 * u;
    trail.lay(
      sternX,
      sy - 4 * u,
      sx - w * 0.2,
      sy + 66 * u,
      -20,
      sy + 34 * u + Math.sin(time * 0.7) * 12 * u * drift,
    );
  }

  function startPull(weave: number): void {
    const shape = pullShape(weave);
    pull = { t: 0, shape, struck: false };
    mended += (1 - mended) * shape.gain;
    near += (1 - near) * 0.2;
  }

  function updatePull(dt: number): void {
    const u = sky.u;
    u.uBand.fill(0);
    comb.node.visible = false;
    if (!pull) return;
    pull.t += dt;
    const { t, shape } = pull;
    const { h } = frame;
    const still = env.settings().reduceMotion;
    const s = clamp(h / 900, 0.8, 1.6);
    const pitch = PITCH_Y * s;
    const bandH = shape.rows * pitch;
    const top = Math.round((h * TEXT_LINE - bandH / 2) / pitch) * pitch;

    if (still) {
      u.uBand[0] = top;
      u.uBand[1] = bandH;
      u.uBand[2] = 1;
      u.uBand[3] = Math.min(ramp(t, 0, 0.35), 1 - ramp(t, 0.7, PULL_TIME));
    } else {
      // Beaten down into the cloth: the band slides to the fell and is taken in.
      const pack = easeInOut((t - 0.66) / 0.36);
      const rest = Math.max(top, fellLine(mendedShown, frame) - bandH * 0.45);
      const bandTop = lerp(top, rest, pack);
      u.uBand[0] = bandTop;
      u.uBand[1] = bandH * lerp(1, 0.8, pack);
      u.uBand[2] = clamp(t / 0.68);
      u.uBand[3] = 1 - ramp(t, 0.98, PULL_TIME);

      const drop = clamp((t - 0.42) / 0.24);
      comb.node.visible = t > 0.42;
      comb.node.y = bandTop - (1 - drop * drop) * 90 * s;
      comb.node.alpha = Math.min(drop * 2, 1 - ramp(t, 0.95, PULL_TIME));
      if (!pull.struck && t >= 0.66) {
        pull.struck = true;
        env.kick(shape.shake);
        const puffs = 5 + shape.tier * 3;
        for (let i = 0; i < puffs; i++) {
          dust.puff(
            ((i + rand()) / puffs) * frame.w,
            top + rand() * bandH,
            2,
            0xd9ceb4,
            false,
            0.8,
          );
        }
      }
    }
    if (t >= PULL_TIME) pull = null;
  }

  function handle(events: readonly GameEvent[]): void {
    let pressed = false;
    let pulled = false;
    for (const e of events) {
      switch (e.type) {
        case 'stitch': {
          pressed = true;
          const from = env.anchor(e.index);
          const [target] = moths.nearest(1);
          const to = target?.spot ?? perch;
          if (from)
            needles.fly(from, to, thread[e.index % thread.length] as number, 60 + rand() * 70);
          if (target) moths.hit(target.id);
          else flinch = 1;
          break;
        }
        case 'group': {
          const from = env.anchor(e.index) ?? env.anchor(Math.max(0, e.index - 1));
          if (!e.clean || !from) break;
          const targets = moths.nearest(5);
          for (let i = 0; i < 5; i++) {
            const to = targets[i]?.spot ?? perch;
            needles.fly(
              { x: from.x - (4 - i) * 13 * frame.u, y: from.y },
              to,
              DYE.verdigris,
              80 + i * 34,
            );
          }
          // The game's volley reaches the two nearest.
          for (const t of targets.slice(0, 2)) moths.hit(t.id);
          dust.puff(from.x, from.y - 10, 6, 0x93cbb7, false, 0.5);
          break;
        }
        case 'miss': {
          pressed = true;
          const from = env.anchor(e.index);
          if (from) needles.droop(from);
          break;
        }
        case 'lost':
          pressed = true;
          break;
        case 'stepBack': {
          const to = env.anchor(e.to);
          if (to)
            needles.fly(
              { x: to.x + 120 * frame.u, y: to.y - 6 },
              { x: to.x, y: to.y },
              0xcbbfa5,
              46,
            );
          break;
        }
        case 'recovered': {
          const at = env.anchor(e.index);
          if (at) dust.puff(at.x, at.y - 8, 8, 0x93cbb7, false, 0.5);
          break;
        }
        case 'charm':
          dust.puff(sink.x, sink.y - 40 * frame.u, 14, DYE.weld, false, 0.9);
          break;
        case 'spawn':
          moths.spawn(e.moths);
          break;
        case 'pull':
          pulled = true;
          startPull(e.weave);
          break;
        case 'felled':
          for (const fell of e.moths) {
            const spot = moths.spotOf(fell.id);
            // A pull takes them as the shuttle's thread passes; a needle when it lands.
            const delay = pulled && spot ? 0.14 + 0.42 * clamp(spot.x / frame.w) : 0.22;
            moths.fell(fell.id, fell.dust, delay);
          }
          break;
        case 'escaped':
          moths.leave(e.ids);
          break;
        case 'knot':
          tether.knot(e.requirement.id, e.requirement.met);
          break;
        case 'guardianLeaves':
          leaving = 0;
          tether.release();
          moths.leave('all');
          break;
      }
    }
    if (pressed) {
      moths.beat();
      sinceBeat = 0;
    }
  }

  return {
    node,
    layout(f) {
      frame = f;
      sky.u.uMode = SkyMode.crossing;
      sky.u.uCalm[0] = f.h * TEXT_LINE;
      sky.u.uCalm[1] = 56 * f.u + 16;
      sky.u.uCalm[2] = 0.72;
      comb.build(f.w, f.u);
    },

    update(dt, now, shake) {
      time = now;
      const still = env.settings().reduceMotion;
      sinceBeat += dt;
      // Time moves when you type: a press runs the swarm, silence all but stops it.
      swarmClock += dt * (0.035 + 0.965 * Math.max(0, 1 - sinceBeat / BEAT_GLOW));
      flinch = Math.max(0, flinch - dt * 4);
      mendedShown = damp(mendedShown, mended, pull && pull.t < 0.66 && !still ? 0 : 3.5, dt);
      nearShown = damp(nearShown, near, 1.4, dt);

      let fell = fellLine(mendedShown, frame);
      if (leaving >= 0) {
        leaving += dt;
        // The whole sky weaves itself upwards behind the guardian.
        fell = lerp(fell, -60, easeInOut((leaving - 1.6) / 3.4));
        sky.u.uCalm[2] = 0.72 + ramp(leaving, 1.3, 4) * 0.14;
        if (leaving > 3 && leaving < 6.8 && rand() < dt * 26) {
          dust.puff(
            perch.x + (rand() - 0.5) * 160 * frame.u,
            perch.y + 60 * frame.u,
            1,
            mix(DYE.weld, DYE.linen, rand()),
            false,
            0.4,
          );
        }
        const glow = ramp(leaving, 3.2, 5.4);
        sky.u.uGlow[0] = isle.x;
        sky.u.uGlow[1] = isle.y - isleRadius * 0.4;
        sky.u.uGlow[2] = isleRadius * 3.6;
        sky.u.uGlow[3] = glow;
      }
      sky.u.uFell = fell;

      place(dt, shake);
      updatePull(dt);
      tether.update(dt, time, belly, stake, frame.u, dust, still);
      moths.update(dt, swarmClock, frame);
      needles.update(dt, frame.u);
      dust.update(dt, sink, frame.u);
    },

    handle,

    destroy() {
      moths.clear();
      guardian.destroy();
      world.destroy();
      node.destroy({ children: true });
    },
  };
}
