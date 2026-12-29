/** The Weftward weaving slowly across a torn sky, leaving the left and middle for the title. */
import { Container3D } from '@pixi/3d';
import { Container } from 'pixi.js';
import { yarn } from '../fx/rope.ts';
import { type Frame, type Spot, worldPerPx } from '../layout.ts';
import { clamp, lerp, rng } from '../math.ts';
import { buildLandmarkIsle } from '../models/landmarks.ts';
import { createMoths } from '../models/moths.ts';
import { buildShuttle } from '../models/shuttle.ts';
import { DYE } from '../palette.ts';
import { SkyMode } from '../sky/sky.ts';
import { createWorld } from '../world.ts';
import type { Env, Scene } from './scene.ts';

const WEFT = [DYE.linen, DYE.woad, DYE.weld, 0x6f97b5, DYE.madder, DYE.verdigris];

/** A few small moths far off to the right, clear of the title. */
function titleMoth(x: number, y: number, z: number, f: Frame, out: Spot): Spot {
  const far = clamp(z);
  const near = 1 - far;
  out.x = f.w * (lerp(0.42, 0.66, far) + clamp(x, -1, 1) * lerp(0.17, 0.36, near));
  out.y = f.h * (lerp(0.32, 0.25, far) - (clamp(y) - 0.5) * lerp(0.13, 0.26, near));
  out.size = lerp(62, 24, far) * f.u;
  out.depth = lerp(9, 14, far);
  return out;
}

export function createTitleScene(env: Env): Scene {
  const { sky, textures } = env;
  const world = createWorld();
  const rand = rng(12);

  const node = new Container();
  const wake = new Container();
  node.addChild(wake, world.view);

  const shuttle = buildShuttle(world, {
    sail: [DYE.linen, 0xd8ccb0],
    hull: [0x5a4636, DYE.oak],
    thread: [DYE.weld, DYE.linen],
  });
  const isles = [
    { level: 8, x: 0.83, y: 0.23, r: 62 },
    { level: 3, x: 0.935, y: 0.45, r: 32 },
    { level: 4, x: 0.085, y: 0.14, r: 24 },
  ].map(({ level, ...spot }) => {
    const model = buildLandmarkIsle(level, 'far');
    const body = new Container3D();
    body.addChild(world.mesh(model.solid, 'wood'), world.mesh(model.glow, 'glow'));
    return { ...spot, body };
  });
  const moths = createMoths(world, () => {}, titleMoth);
  moths.spawn(
    Array.from({ length: 7 }, (_, i) => ({
      id: i,
      kind: i === 3 ? ('duster' as const) : ('nibbler' as const),
      hp: 1,
      maxHp: 1,
      dust: 0,
      x: 0.35 + rand() * 0.65,
      y: 0.2 + rand() * 0.8,
      z: 0.45 + rand() * 0.55,
    })),
  );
  world.view.root.addChild(shuttle.node, moths.node, ...isles.map((i) => i.body));

  const threads = WEFT.map((color, i) => {
    const thread = yarn(textures.thread, i % 2 ? 3.4 : 5, color, 40);
    thread.node.alpha = 0.95;
    wake.addChild(thread.node);
    return thread;
  });

  let frame: Frame = { w: 1, h: 1, u: 1 };

  return {
    node,

    layout(f) {
      frame = f;
      sky.u.uMode = SkyMode.torn;
      sky.u.uTear[0] = f.w * 0.38;
      sky.u.uTear[1] = f.h * 0.42;
      sky.u.uTear[2] = f.w * 0.4;
      sky.u.uTear[3] = f.h * 0.46;
    },

    update(dt, time) {
      const { w, h, u } = frame;
      const still = env.settings().reduceMotion;
      const t = still ? 0 : time;
      // Out and back across the lower right, one slow pass of the shuttle every minute and a half.
      const x = w * (0.71 - Math.sin(t * 0.07) * 0.09);
      const y = h * 0.7 + Math.sin(t * 0.8) * 7 * u;
      shuttle.node.position.copyFrom(world.at(x, y, 9, frame));
      shuttle.node.scale.set(178 * u * worldPerPx(9, h));
      shuttle.node.rotation.set(0.17, Math.PI - 0.46, 0.05 + Math.sin(t * 0.8 + 1) * 0.025);
      shuttle.sail.scale.z = 1 + Math.sin(t * 1.3) * 0.16;
      shuttle.pennant.rotation.y = Math.sin(t * 2.8) * 0.3;
      shuttle.spool.rotation.x = t * 0.9;

      for (const [i, thread] of threads.entries()) {
        const spread = (i - threads.length / 2) * 12 * u;
        const wave = Math.sin(t * 0.8 - i * 0.7) * 26 * u;
        thread.lay(
          x + 150 * u,
          y - 14 * u + spread * 0.3,
          x + (w - x) * 0.55,
          y + 40 * u + spread + wave,
          w + 30,
          y - 10 * u + spread * 3.4,
        );
      }
      for (const [i, isle] of isles.entries()) {
        const bob = Math.sin(t * 0.4 + i * 2) * 6 * u;
        isle.body.position.copyFrom(world.at(isle.x * w, isle.y * h + bob, 17, frame));
        isle.body.scale.set(isle.r * u * worldPerPx(17, h));
        isle.body.rotation.set(
          0.26,
          Math.sin(t * 0.06 + i * 2) * 0.4,
          Math.sin(t * 0.3 + i) * 0.08,
        );
      }
      moths.update(dt, t * 0.16, frame);
    },

    destroy() {
      moths.clear();
      world.destroy();
      node.destroy({ children: true });
    },
  };
}
