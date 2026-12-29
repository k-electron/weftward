/**
 * Homerow: the home isle with everything built on it, the Weftward at her mooring, and the ten
 * isles hanging on threads. Passed ones are home, lit, with woven sky behind; the rest are adrift.
 * The interface covers the left third, so the subject sits right of centre.
 */
import { Container3D, type Mesh3D } from '@pixi/3d';
import { Container, Graphics, Text } from 'pixi.js';
import type { StageScene } from '../api.ts';
import { wornColors } from '../finishes.ts';
import { yarn } from '../fx/rope.ts';
import { type Frame, worldPerPx } from '../layout.ts';
import { damp, rng } from '../math.ts';
import { buildIsle } from '../models/isle.ts';
import { buildShuttle } from '../models/shuttle.ts';
import { buildTown } from '../models/town.ts';
import { DYE } from '../palette.ts';
import { SkyMode } from '../sky/sky.ts';
import { createWorld } from '../world.ts';
import type { Env, Scene } from './scene.ts';

const FAR_DEPTH = 16;
const HOME_DEPTH = 10;

/** Screen spots of isles 1..10, as shares of the window: a path winding left to right. */
const CHART: [number, number][] = [
  [0.415, 0.33],
  [0.47, 0.19],
  [0.535, 0.31],
  [0.59, 0.165],
  [0.655, 0.285],
  [0.71, 0.14],
  [0.775, 0.27],
  [0.83, 0.155],
  [0.895, 0.3],
  [0.95, 0.18],
];

function star(g: Graphics, x: number, y: number, r: number, won: boolean, alpha: number): void {
  const points: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const k = i % 2 ? r * 0.45 : r;
    points.push(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  if (won) {
    g.poly(points).fill(DYE.weld).poly(points).stroke({ color: 0x6b4a1c, width: 1.2 });
    g.moveTo(x - r * 0.25, y + r * 0.2)
      .lineTo(x, y - r * 0.45)
      .stroke({ color: 0xfbe8b0, width: 1.2 });
    return;
  }
  // Not yet won: a few loose stitches round the shape.
  for (let i = 0; i < 10; i++) {
    const ax = points[i * 2] as number;
    const ay = points[i * 2 + 1] as number;
    const bx = points[((i + 1) % 10) * 2] as number;
    const by = points[((i + 1) % 10) * 2 + 1] as number;
    g.moveTo(ax + (bx - ax) * 0.18, ay + (by - ay) * 0.18).lineTo(
      ax + (bx - ax) * 0.78,
      ay + (by - ay) * 0.78,
    );
  }
  g.stroke({ color: DYE.linen, width: 1, alpha });
}

export function createHomerowScene(
  env: Env,
  request: Extract<StageScene, { name: 'homerow' }>,
): Scene {
  const { sky, textures } = env;
  const world = createWorld();
  const colors = wornColors(request.worn);
  const rand = rng(31);
  const passed = new Set(request.passed);

  const node = new Container();
  const threads = new Container();
  const marks = new Container();
  node.addChild(threads, world.view, marks);

  const home = new Container3D();
  const town = buildTown(request.town);
  // Its rock is shallower than a travelling isle's, so the town sits low in the window.
  const rock = world.mesh(buildIsle(3, 'home'), 'wood');
  rock.scale.y = 0.55;
  home.addChild(rock, world.mesh(town.solid, 'wood'), world.mesh(town.glow, 'glow'));
  const shuttle = buildShuttle(world, colors);
  world.view.root.addChild(home, shuttle.node);

  const mooring = yarn(textures.thread, 2.4, DYE.linen, 16);
  threads.addChild(mooring.node);

  const cottage = buildTown([]);
  const isles = CHART.map((spot, index) => {
    const level = index + 1;
    const isHome = passed.has(level);
    const body = new Container3D();
    const mesh: Mesh3D = world.mesh(buildIsle(level * 13 + 1, 'far'), 'wood');
    body.addChild(mesh);
    if (isHome) {
      // A lit house or two says someone is in.
      const houses = new Container3D();
      houses.addChild(world.mesh(cottage.solid, 'wood'), world.mesh(cottage.glow, 'glow'));
      houses.scale.set(0.95);
      houses.position.set(0, 0.03, -0.05);
      body.addChild(houses);
    }
    world.view.root.addChild(body);
    const thread = yarn(textures.thread, isHome ? 2 : 1.4, isHome ? DYE.weld : DYE.linen, 10);
    thread.node.alpha = isHome ? 0.55 : 0.3;
    threads.addChild(thread.node);
    const won = Math.max(0, Math.min(3, request.stars[level] ?? 0));
    const stars = new Graphics();
    const faint = level <= request.level ? 0.7 : 0.42;
    for (let i = 0; i < 3; i++) star(stars, (i - 1) * 17, i === 1 ? -5 : 0, 7.5, i < won, faint);
    const number = new Text({
      text: String(level),
      style: {
        fontFamily: 'Atkinson Hyperlegible Next, system-ui, sans-serif',
        fontSize: 15,
        fill: DYE.linen,
      },
      resolution: 2,
    });
    number.anchor.set(0.5);
    number.alpha = isHome || level === request.level ? 0.9 : 0.65;
    marks.addChild(stars, number);
    return {
      level,
      spot,
      isHome,
      body,
      thread,
      stars,
      number,
      phase: rand() * 6.28,
      lift: 0,
      x: 0,
      y: 0,
    };
  });

  const halo = new Graphics();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    halo
      .moveTo(Math.cos(a) * 50, Math.sin(a) * 50)
      .lineTo(Math.cos(a + 0.16) * 50, Math.sin(a + 0.16) * 50);
  }
  halo.stroke({ color: DYE.weld, width: 2.4, cap: 'round' });
  marks.addChildAt(halo, 0);

  let frame: Frame = { w: 1, h: 1, u: 1 };
  let focused: number | null = null;
  const pan = { x: 0, y: 0 };
  let glow = 0;

  return {
    node,

    layout(f) {
      frame = f;
      sky.u.uMode = SkyMode.isles;
      sky.u.uFell = f.h * 0.945;
    },

    focus(level) {
      focused = level;
    },

    update(dt, time, shake) {
      const { w, h, u } = frame;
      const still = env.settings().reduceMotion;
      const drift = still ? 0 : 1;
      const current = isles[(focused ?? request.level) - 1];
      const aim = focused !== null ? isles[focused - 1] : undefined;
      // The view leans a little towards whatever is being looked at.
      const wantX = aim ? (w * 0.66 - aim.spot[0] * w) * 0.07 : 0;
      const wantY = aim ? (h * 0.34 - aim.spot[1] * h) * 0.09 : 0;
      pan.x = still ? wantX : damp(pan.x, wantX, 4, dt);
      pan.y = still ? wantY : damp(pan.y, wantY, 4, dt);
      const px = worldPerPx(HOME_DEPTH, h);
      world.view.camera.position.set(-shake.x * px, shake.y * px, 0);

      const radius = Math.min(w * 0.265, h * 0.45);
      const hx = w * 0.668 + pan.x * 0.5;
      const hy = h * 0.69 + pan.y * 0.5 + Math.sin(time * 0.45) * 4 * u * drift;
      home.position.copyFrom(world.at(hx, hy, HOME_DEPTH, frame));
      home.scale.set(radius * worldPerPx(HOME_DEPTH, h));
      home.rotation.set(0.36, Math.sin(time * 0.12) * 0.035 * drift - 0.02, 0);

      const sx = hx - radius * 1.2;
      const sy = hy + radius * 0.13 + Math.sin(time * 1.1) * 5 * u * drift;
      shuttle.node.position.copyFrom(world.at(sx, sy, HOME_DEPTH - 2, frame));
      shuttle.node.scale.set(radius * 0.19 * worldPerPx(HOME_DEPTH - 2, h));
      shuttle.node.rotation.set(0.16, 0.36, 0.02 + Math.sin(time * 0.9) * 0.02 * drift);
      shuttle.sail.scale.z = 1 + Math.sin(time * 1.4) * 0.14 * drift;
      shuttle.pennant.rotation.y = Math.sin(time * 2.7) * 0.3 * drift;
      mooring.lay(
        sx + radius * 0.19,
        sy,
        sx + radius * 0.24,
        sy + radius * 0.2,
        hx - radius * 1.17,
        hy + radius * 0.01,
      );

      for (const [i, isle] of isles.entries()) {
        const on = isle.level === focused;
        isle.lift = damp(isle.lift, on ? 1 : 0, 6, still ? 1 : dt);
        const loose = isle.isHome ? 0.25 : 1;
        const bob = Math.sin(time * (0.5 + 0.05 * i) + isle.phase) * 7 * u * loose * drift;
        const sway = Math.sin(time * 0.31 + isle.phase * 2) * 5 * u * loose * drift;
        isle.x = isle.spot[0] * w + sway + pan.x;
        isle.y = isle.spot[1] * h + bob + pan.y;
        const r = (isle.isHome ? 37 : 31) * u * (1 + isle.lift * 0.35);
        isle.body.position.copyFrom(world.at(isle.x, isle.y, FAR_DEPTH, frame));
        isle.body.scale.set(r * worldPerPx(FAR_DEPTH, h));
        isle.body.rotation.set(
          0.3,
          isle.phase,
          isle.isHome ? 0 : Math.sin(time * 0.4 + isle.phase) * 0.12,
        );
        isle.thread.lay(
          isle.x + (isle.x - w * 0.68) * 0.05,
          -10,
          isle.x - sway,
          isle.y * 0.5,
          isle.x,
          isle.y - r * 0.1,
        );
        isle.stars.position.set(isle.x, isle.y - r - 17 * u);
        isle.stars.scale.set((0.55 + u * 0.45) * (1 + isle.lift * 0.2));
        isle.number.position.set(isle.x, isle.y + r * 1.45 + 11 * u);

        const patch = i * 4;
        sky.u.uPatch[patch] = isle.spot[0] * w + pan.x;
        sky.u.uPatch[patch + 1] = isle.spot[1] * h + pan.y;
        sky.u.uPatch[patch + 2] = 92 * u;
        sky.u.uPatch[patch + 3] = isle.isHome ? 1 : 0;
      }

      halo.visible = current !== undefined;
      if (current) {
        halo.position.set(current.x, current.y + 4 * u);
        halo.scale.set((0.55 + u * 0.45) * (focused !== null ? 1.2 : 1));
        halo.rotation = still ? 0 : time * 0.25;
        halo.alpha = focused !== null ? 1 : 0.6;
      }
      glow = damp(glow, focused !== null ? 1 : 0.55, 4, still ? 1 : dt);
      if (current) {
        sky.u.uGlow[0] = current.x;
        sky.u.uGlow[1] = current.y;
        sky.u.uGlow[2] = 150 * u;
        sky.u.uGlow[3] = glow;
      }
    },

    destroy() {
      world.destroy();
      node.destroy({ children: true });
    },
  };
}
