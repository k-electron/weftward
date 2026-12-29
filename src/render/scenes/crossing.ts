/**
 * A crossing: the Weftward flies at an isle tied up by a guardian, moths come on one beat per
 * press, needles leave the words, and each finished line weaves a band of sky. At the end of the
 * crossing that shows the skill, the guardian is cut loose and goes.
 */
import { Container3D } from '@pixi/3d';
import { Container, Sprite, type Texture } from 'pixi.js';
import type { GameEvent, PullSize } from '../../game/types.ts';
import { LEAVE_MS, type StageScene } from '../api.ts';
import { dyesFor } from '../dyes.ts';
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
import { berthFor, buildLandmarkIsle } from '../models/landmarks.ts';
import { createMoths } from '../models/moths.ts';
import { PORTRAIT, paintGuardian } from '../models/portrait.ts';
import { buildShuttle } from '../models/shuttle.ts';
import { DYE, mix } from '../palette.ts';
import { PITCH_Y } from '../sky/shader.ts';
import { SkyMode } from '../sky/sky.ts';
import { createWorld } from '../world.ts';
import type { Env, Scene } from './scene.ts';

const PULL_TIME = 1.15;
/** The comb lands, in step with its knock. */
const STRIKE = 0.42;
const LEAVE = LEAVE_MS / 1000;
/** Seconds into the farewell when the isle is itself again. */
const MENDS_AT = 0.95;
/** Seconds between a last press and the swarm all but freezing. */
const BEAT_GLOW = 0.32;
/** Half the width of the middle column, where the charms and the sum stand, in the page's rem. */
const MIDDLE = 16;

/** A few soft flashes, used over and over. */
function createBursts(texture: Texture) {
  const node = new Container();
  const flashes = Array.from({ length: 8 }, () => {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.visible = false;
    node.addChild(sprite);
    return { sprite, age: 1, size: 0 };
  });
  let next = 0;
  return {
    node,
    pop(x: number, y: number, size: number) {
      const flash = flashes[next] as (typeof flashes)[number];
      next = (next + 1) % flashes.length;
      flash.sprite.position.set(x, y);
      flash.sprite.tint = DYE.weld;
      flash.age = 0;
      flash.size = size;
    },
    update(dt: number) {
      for (const flash of flashes) {
        flash.age = Math.min(1, flash.age + dt / 0.28);
        const { sprite, age, size } = flash;
        sprite.visible = age < 1;
        if (!sprite.visible) continue;
        sprite.width = sprite.height = size * (0.8 + 1.4 * easeOut(age));
        sprite.alpha = 0.85 * (1 - age);
      }
    },
  };
}

export function createCrossingScene(
  env: Env,
  request: Extract<StageScene, { name: 'crossing' }>,
): Scene {
  const { sky, textures } = env;
  const world = createWorld();
  const colors = wornColors(request.worn);
  const rand = rng(request.seed);
  const thread = colors.thread;

  const dyes = dyesFor(request.level);
  const berth = berthFor(request.level);

  const node = new Container();
  const trail = yarn(textures.thread, 3.2, thread[0], 26);
  const mooring = new Container();
  mooring.addChild(trail.node);
  const tether = createTether(textures);
  const comb = createComb();
  const needles = createNeedles(textures);
  const dust = createDust(textures);
  /** A flash where a moth bursts. */
  const bursts = createBursts(textures.glow);
  /** The light the guardian goes off into. */
  const light = new Sprite(textures.glow);
  light.anchor.set(0.5);
  light.visible = false;
  /** A still picture of the guardian, for fading it out when nothing should move. */
  const ghost = new Sprite();
  ghost.anchor.set(0.5, PORTRAIT.middle / PORTRAIT.height);
  ghost.visible = false;
  let painting: Texture | null = null;
  node.addChild(comb.node, mooring, world.view, ghost, tether.node, needles.node, light);
  node.addChild(bursts.node, dust.node);

  const shuttle = buildShuttle(world, colors);
  const isleNode = new Container3D();
  // The isle as it is, and as it will be once mended.
  const [tied, mendedIsle] = [false, true].map((done) => {
    const model = buildLandmarkIsle(request.level, 'main', done);
    const half = new Container3D();
    half.addChild(world.mesh(model.solid, 'wood'), world.mesh(model.glow, 'glow'));
    half.visible = !done;
    isleNode.addChild(half);
    return half;
  }) as [Container3D, Container3D];
  const guardian = buildGuardian(world, env.renderer, request.level);
  const moths = createMoths(world, (spot, amount) => {
    // In the calm farewell they are simply gone, one after another.
    if (leaving >= 0 && env.settings().reduceMotion) return;
    if (!env.settings().reduceFlash) bursts.pop(spot.x, spot.y, spot.size);
    dust.puff(spot.x, spot.y, Math.min(20, 10 + amount), DYE.dust, true);
    dust.puff(spot.x, spot.y, 10, 0xe8dcc4, false, 1.2);
  });
  world.view.root.addChild(isleNode, guardian.node, moths.node, shuttle.node);

  tether.tie(request.knots);

  let frame: Frame = { w: 1, h: 1, u: 1 };
  let time = 0;
  let swarmClock = rand() * 10;
  let sinceBeat = 10;
  /** Index in the line of the last letter stitched. */
  let stitched = 0;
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
  const bow: Point2 = { x: 0, y: 0 };

  function place(dt: number, shake: Point2): void {
    const { w, h, u } = frame;
    const still = env.settings().reduceMotion;
    const drift = still ? 0 : 1;
    const k = easeInOut(nearShown);
    isleRadius = lerp(108, 142, k) * u;
    // Clear of the charms and the sum in the middle, as far as the window allows.
    const clear = Math.min(w / 2 + MIDDLE * remFor() + isleRadius * 0.75, w - isleRadius * 1.05);
    isle.x = Math.max(lerp(0.68, 0.755, k) * w, clear);
    isle.y = lerp(0.33, 0.36, k) * h + Math.sin(time * 0.5) * 3 * u * drift;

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
    isleNode.rotation.set(0.3, 0.2 + Math.sin(time * 0.11) * 0.06 * drift, 0);

    placeGuardian(still, drift);
    stake.x = isle.x + berth.stake[0] * isleRadius;
    stake.y = isle.y - berth.stake[1] * isleRadius;
    // Out round the landmark, not across it.
    bow.x = stake.x - isleRadius * 0.22;
    bow.y = lerp(belly.y, stake.y, 0.12);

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

  /** The page's rem, as the stylesheet sets it. */
  const remFor = () =>
    17 * (frame.w >= 2300 && frame.h >= 1300 ? 1.45 : frame.w >= 1700 && frame.h >= 900 ? 1.18 : 1);

  function placeGuardian(still: boolean, drift: number): void {
    const { w, h, u } = frame;
    const gone = Math.max(leaving, 0);
    let span = isleRadius * 0.62;
    perch.x = isle.x + berth.perch[0] * isleRadius;
    perch.y = Math.max(span * 1.05 + 6, isle.y - berth.perch[1] * isleRadius);
    perch.y += Math.sin(time * 0.9) * 3 * u * drift;
    // The moth stays clear of the thread, charms and sum down the middle.
    perch.x = Math.max(perch.x, Math.min(w / 2 + MIDDLE * remFor() + span, w - span));

    let open = 0.62;
    let flap = Math.sin(swarmClock * 1.7) * 0.07 + flinch * 0.14;
    let shown = 0.3;
    let roll = still ? 0 : Math.sin(time * 0.4) * 0.03;
    let away = 0;
    if (leaving >= 0 && !still) {
      // Off the isle and out into open sky, clear of the words and the score.
      const lift = easeInOut((gone - 0.72) / 0.75);
      const big = Math.min(w * 0.115, h * 0.185);
      const stageX = w * 0.47;
      const stageY = h * 0.225;
      // Then off into the light.
      away = ramp(gone, 2.15, LEAVE - 0.15);
      const goal = easeInOut(away);
      perch.x = lerp(lerp(perch.x, stageX, lift), goalX(), goal);
      perch.y =
        lerp(lerp(perch.y, stageY, lift), goalY(), goal) - Math.sin(lift * Math.PI) * 26 * u;
      span = lerp(span, big, lift) * (1 - away * away * 0.93);
      // Wings drawn in, then opened to us once, a little past flat and back.
      const spread = ramp(gone, 1.15, 1.75);
      const past = 1 + 2.7 * (spread - 1) ** 3 + 1.7 * (spread - 1) ** 2;
      open = lerp(lerp(open, 0.25, ramp(gone, 0.75, 1.15)), 1, past);
      span *= 1 + 0.07 * Math.sin(Math.PI * ramp(gone, 1.15, 2.1));
      flap = Math.sin(gone * 15) * 0.5 * ramp(gone, 2.1, 2.4);
      shown = lerp(shown, 1, ramp(gone, 0.9, 1.5));
      roll = goal * 0.22;
    }

    const depth = 12.4;
    guardian.node.position.copyFrom(world.at(perch.x, perch.y, depth, frame));
    guardian.node.scale.set(span * worldPerPx(depth, h) * (1 - flinch * 0.03));
    guardian.node.rotation.set(0, 0, roll);
    guardian.node.visible = leaving < 0 || (!still && away < 1);
    guardian.pose(open, flap, shown);

    belly.x = perch.x - span * 0.1;
    belly.y = perch.y + span * 0.55;
    ghost.visible = leaving >= 0 && still && gone < 1.4;
    if (ghost.visible && painting) {
      ghost.position.set(perch.x, perch.y);
      ghost.width = PORTRAIT.width * span;
      ghost.height = PORTRAIT.height * span;
      ghost.alpha = 1 - ramp(gone, 0.3, 1.35);
    }
  }

  const goalX = () => frame.w * 0.73;
  const goalY = () => frame.h * 0.075;

  /** The farewell: isle mended, sky woven right up, and a light where the guardian went. */
  function updateLeave(dt: number, still: boolean): number {
    const resting = fellLine(mendedShown, frame);
    if (leaving < 0) return resting;
    const before = leaving;
    leaving += dt;
    const g = leaving;
    if (before < MENDS_AT && g >= MENDS_AT) {
      tied.visible = false;
      mendedIsle.visible = true;
      if (!still) dust.puff(isle.x, isle.y - isleRadius * 0.3, 26, DYE.linen, false, 1.6);
    }
    // Nothing is left to type, so the sky may show all of itself.
    const hush = ramp(g, 0.4, 1.2);
    sky.u.uCalm[2] = 0.72 * (1 - hush);
    sky.u.uCalm[3] = 1 - hush;
    const glow = still
      ? ramp(g, 0.3, 1.6) * 0.6
      : ramp(g, 1.7, 2.7) * (1 - 0.35 * ramp(g, 2.8, LEAVE));
    sky.u.uGlow[0] = goalX();
    sky.u.uGlow[1] = goalY();
    sky.u.uGlow[2] = frame.w * 0.26;
    sky.u.uGlow[3] = glow;
    light.visible = !still && g > 2.1;
    if (light.visible) {
      const arrive = ramp(g, 2.1, 2.95);
      light.position.set(lerp(perch.x, goalX(), arrive), lerp(perch.y, goalY(), arrive));
      light.tint = mix(DYE.linen, dyes.second, 0.25);
      const flare = Math.sin(Math.PI * ramp(g, 2.3, LEAVE + 0.25));
      light.scale.set(frame.u * (1.2 + flare * 3.4));
      light.alpha = arrive * (0.55 + 0.45 * flare);
    }
    if (still) {
      // No rising edge: the whole sky fades in at once.
      sky.u.uWhole = ramp(g, 0.3, 1.6);
      return resting;
    }
    return lerp(resting, -60, easeInOut((g - 0.9) / 1.5));
  }

  function startPull(size: PullSize): void {
    const shape = pullShape(size);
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
      u.uBand[3] = Math.min(ramp(t, 0, 0.35), 1 - ramp(t, 0.8, PULL_TIME));
    } else {
      // Filled from the left, beaten down, held a moment, then taken into the cloth at the fell.
      const beat = ramp(t, STRIKE - 0.08, STRIKE) ** 2;
      const pack = easeInOut((t - 0.8) / (PULL_TIME - 0.8));
      const rest = Math.max(top, fellLine(mendedShown, frame) - bandH * 0.45);
      const pressed = top + bandH * 0.14 * beat;
      const bandTop = lerp(pressed, rest, pack);
      const flash =
        t < STRIKE || env.settings().reduceFlash ? 0 : 0.7 * (1 - ramp(t, STRIKE, 0.66));
      u.uBand[0] = bandTop;
      u.uBand[1] = bandH * (1 - 0.14 * beat) * lerp(1, 0.8, pack);
      u.uBand[2] = easeOut(t / (STRIKE - 0.06)) + flash;
      // A small pull is faint; the best ones light up twice.
      u.uBand[3] = (1 - ramp(t, 1, PULL_TIME)) * (shape.tier === 0 ? 0.6 : 1);
      if (shape.tier === 3 && !env.settings().reduceFlash) {
        u.uBand[2] += 0.6 * Math.max(0, 1 - Math.abs(t - 0.8) / 0.12);
      }

      const drop = clamp((t - (STRIKE - 0.14)) / 0.14);
      comb.node.visible = drop > 0 && t < 0.82;
      // It never rises past the sum's labels: the lowest the stylesheet puts them, above the line.
      const floor = h * TEXT_LINE - (h <= 700 ? 68 : 90) + 44 * frame.u;
      comb.node.y = Math.max(bandTop, floor) - (1 - drop * drop) * 26 * s;
      comb.node.alpha = Math.min(drop * 2, 1 - ramp(t, STRIKE + 0.18, 0.82));
      if (!pull.struck && t >= STRIKE) {
        pull.struck = true;
        env.kick(shape.shake);
        const { puffs, tier } = shape;
        const colour = tier >= 2 ? DYE.weld : 0xd9ceb4;
        for (let i = 0; i < puffs; i++) {
          dust.puff(((i + rand()) / puffs) * frame.w, top + bandH, 2, colour, false, 0.8);
          // Near the best, chaff flies up off the top of the band too.
          if (tier >= 2) dust.puff(((i + rand()) / puffs) * frame.w, top, 2, colour, false, 1.4);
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
          stitched = e.index;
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
          // Its index counts groups, not letters: the letter just stitched ends this one.
          const from = env.anchor(stitched);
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
          startPull(e.size);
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
          if (leaving >= 0) break;
          leaving = 0;
          tether.release();
          moths.sweep(frame.w, 1.2);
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
      sky.dye(dyes, 1);
      sky.u.uCalm[0] = f.h * TEXT_LINE;
      sky.u.uCalm[1] = 56 * f.u + 16;
      sky.u.uCalm[2] = 0.72;
      sky.u.uCalm[3] = 1;
      comb.build(f.w, f.u);
      // Painted now, while the scene is still behind the veil, not in the middle of the farewell.
      if (env.settings().reduceMotion && !painting) {
        painting = paintGuardian(env.renderer, request.level, 96, { open: 0.62, shown: 0.3 });
        ghost.texture = painting;
      }
    },

    update(dt, now, shake) {
      time = now;
      const still = env.settings().reduceMotion;
      sinceBeat += dt;
      // Time moves when you type: a press runs the swarm, silence all but stops it.
      swarmClock += dt * (0.035 + 0.965 * Math.max(0, 1 - sinceBeat / BEAT_GLOW));
      flinch = Math.max(0, flinch - dt * 4);
      // The fell holds while a band is shown, then rises as the band is taken in.
      mendedShown = damp(mendedShown, mended, pull && pull.t < 0.8 && !still ? 0 : 3.5, dt);
      nearShown = damp(nearShown, near, 1.4, dt);
      sky.u.uFell = updateLeave(dt, still);

      place(dt, shake);
      updatePull(dt);
      tether.update(dt, time, belly, stake, bow, frame.u, dust, still);
      moths.update(dt, swarmClock, frame);
      bursts.update(dt);
      needles.update(dt, frame.u);
      dust.update(dt, sink, frame.u);
    },

    handle,

    destroy() {
      moths.clear();
      guardian.destroy();
      world.destroy();
      painting?.destroy(true);
      node.destroy({ children: true });
    },
  };
}
