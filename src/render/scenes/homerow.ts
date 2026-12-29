/**
 * Homerow: the home isle with everything built on it, the Weftward at her mooring, and the ten
 * isles hanging on threads. Each isle that is home has its own patch of sky woven in its dyes, so
 * with all ten the sky is whole; the rest are adrift over bare warp. The interface covers the left
 * third, so the subject sits right of centre, except in the finale, when there is no interface.
 *
 * Also here: the finale when Phase 1 is done, and the shipyard's close look at the Weftward.
 */
import { Container3D, Vector3 } from '@pixi/3d';
import { Container, Graphics, Point, Sprite, Text } from 'pixi.js';
import { FINISHES } from '../../game/shop.ts';
import type { StageScene } from '../api.ts';
import { dyesFor } from '../dyes.ts';
import { wornColors } from '../finishes.ts';
import { createLights } from '../fx/lights.ts';
import { yarn } from '../fx/rope.ts';
import { type Frame, worldPerPx } from '../layout.ts';
import { damp, easeInOut, lerp, ramp, rng } from '../math.ts';
import { buildIsle } from '../models/isle.ts';
import { buildLandmarkIsle } from '../models/landmarks.ts';
import { buildShuttle, type Shuttle } from '../models/shuttle.ts';
import { buildTown } from '../models/town.ts';
import { DYE } from '../palette.ts';
import { SkyMode } from '../sky/sky.ts';
import { createWorld } from '../world.ts';
import type { Env, Scene } from './scene.ts';

const FAR_DEPTH = 16;
const HOME_DEPTH = 10;
/** How long the view takes to move back over after the finale, s. */
const SETTLE_S = 1.4;
/** The shipyard's panel covers this much of the window's left, px. */
const PANEL = 548;

/** Screen spots of isles 1..10, as shares of the window: a path winding left to right. */
const CHART: [number, number][] = [
  [0.415, 0.36],
  [0.47, 0.17],
  [0.535, 0.36],
  [0.595, 0.17],
  [0.655, 0.36],
  [0.715, 0.17],
  [0.775, 0.36],
  [0.835, 0.17],
  [0.895, 0.36],
  [0.955, 0.17],
];

/** The middle of each isle's patch of sky, which together cover the window. */
const PATCH: [number, number][] = [
  [0.34, 0.5],
  [0.4, 0.1],
  [0.52, 0.47],
  [0.57, 0.09],
  [0.645, 0.47],
  [0.71, 0.08],
  [0.775, 0.45],
  [0.835, 0.09],
  [0.915, 0.47],
  [0.965, 0.1],
];

/** The same two, spread over the whole window for the finale. */
const WIDE_CHART: [number, number][] = CHART.map((_, i) => [
  0.055 + i * 0.099,
  i % 2 ? 0.16 : 0.34,
]);
const WIDE_PATCH: [number, number][] = PATCH.map((_, i) => [0.05 + i * 0.1, i % 2 ? 0.08 : 0.48]);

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

export interface HomerowScene extends Scene {
  shipyard(look: { preview: string | null } | null): void;
}

export function createHomerowScene(
  env: Env,
  request: Extract<StageScene, { name: 'homerow' }>,
): HomerowScene {
  const { sky, textures } = env;
  const world = createWorld();
  const rand = rng(31);
  const passed = new Set(request.passed);
  const finale = request.finale === true;
  /** 1 while framed for the finale, easing to 0 once it is over. */
  let wide = finale ? 1 : easeInOut(env.framing.finale);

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
  world.view.root.addChild(home);

  const mooring = yarn(textures.thread, 2.4, DYE.linen, 16);
  const wakes = [
    yarn(textures.thread, 5, DYE.linen, 30),
    yarn(textures.thread, 3.4, DYE.linen, 30),
  ];
  threads.addChild(mooring.node, ...wakes.map((w) => w.node));

  // One shuttle for each set of dyes looked at; only the current one shows.
  const shuttles = new Map<string, Shuttle>();
  let shuttle: Shuttle;
  function dress(preview: string | null): void {
    const finish = FINISHES.find((f) => f.id === preview);
    const worn = finish ? { ...request.worn, [finish.slot]: finish.id } : request.worn;
    const key = `${worn.sail} ${worn.hull} ${worn.thread}`;
    const colors = wornColors(worn);
    let next = shuttles.get(key);
    if (!next) {
      next = buildShuttle(world, colors);
      shuttles.set(key, next);
      world.view.root.addChild(next.node);
    }
    for (const other of shuttles.values()) other.node.visible = other === next;
    shuttle = next;
    for (const [i, wake] of wakes.entries()) {
      wake.node.tint = colors.thread[i % colors.thread.length] as number;
    }
  }
  dress(null);

  const shadow = (parent: Container) => {
    const sprite = new Sprite(textures.glow);
    sprite.anchor.set(0.5);
    sprite.tint = DYE.indigoDeep;
    parent.addChild(sprite);
    return sprite;
  };

  const isles = CHART.map((spot, index) => {
    const level = index + 1;
    const isHome = passed.has(level);
    const dyes = dyesFor(level);
    // A pool of dusk behind each, so its shape reads against any dye.
    const behind = shadow(threads);
    const body = new Container3D();
    const model = buildLandmarkIsle(level, 'far', isHome);
    body.addChild(world.mesh(model.solid, 'wood'), world.mesh(model.glow, 'glow'));
    world.view.root.addChild(body);
    const thread = yarn(textures.thread, isHome ? 2 : 1.4, isHome ? DYE.weld : DYE.linen, 10);
    thread.node.alpha = isHome ? 0.55 : 0.3;
    threads.addChild(thread.node);
    const backing = shadow(marks);
    const won = Math.max(0, Math.min(3, request.stars[level] ?? 0));
    const stars = new Graphics();
    const faint = level <= request.level ? 0.7 : 0.42;
    for (let i = 0; i < 3; i++) star(stars, (i - 1) * 17, i === 1 ? -4 : 0, 7.5, i < won, faint);
    const number = new Text({
      text: String(level),
      style: {
        fontFamily: 'Atkinson Hyperlegible Next, system-ui, sans-serif',
        fontSize: 15,
        fontWeight: '700',
        fill: DYE.linen,
      },
      resolution: 2,
    });
    number.anchor.set(0.5);
    number.alpha = isHome || level === request.level ? 1 : 0.75;
    marks.addChild(stars, number);
    return {
      level,
      spot,
      dyes,
      isHome,
      body,
      behind,
      backing,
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
      .moveTo(Math.cos(a) * 60, Math.sin(a) * 60)
      .lineTo(Math.cos(a + 0.16) * 60, Math.sin(a + 0.16) * 60);
  }
  halo.stroke({ color: DYE.weld, width: 2.4, cap: 'round' });
  marks.addChildAt(halo, 0);

  const lights = wide > 0 ? createLights(textures, town.lamps.length) : null;
  if (lights) node.addChild(lights.node);
  const windows = town.lamps.map(() => new Point());
  const point = new Vector3();

  let frame: Frame = { w: 1, h: 1, u: 1 };
  let focused: number | null = null;
  const pan = { x: 0, y: 0 };
  let glow = 0;
  let age = 0;
  let drawn = performance.now();
  let shipyard = false;
  /** 0 at the mooring .. 1 close up in the shipyard. */
  let ship = 0;
  let placed = false;
  let gilded = -1;

  /** How woven and how lit each patch is, and the gold of its joins. */
  function patches(still: boolean): void {
    const { w, h } = frame;
    let gilt = wide;
    let rich = wide;
    if (finale) {
      rich = still ? ramp(age, 0.4, 2.4) : ramp(age, 5.4, 7);
      gilt = still ? 1 : ramp(age, 5.4, 6.6);
      // With nothing moving, the whole quilt fades in; after that it is simply woven.
      if (still) sky.u.uWhole = age < 2.4 ? ramp(age, 0.4, 2.4) : 0;
    }
    sky.u.uRich = rich;
    if (Math.abs(gilt - gilded) > 0.01 || (gilt !== gilded && (gilt === 0 || gilt === 1))) {
      gilded = gilt;
      for (const [i, isle] of isles.entries()) sky.patchDye(i, isle.dyes, gilt);
    }
    for (const [i, isle] of isles.entries()) {
      let woven = isle.isHome || request.whole ? 1 : 0;
      let light = 0.16 * wide;
      if (finale && still) woven = age < 2.4 ? 0 : 1;
      else if (finale) {
        const start = 0.4 + i * 0.46;
        woven = ramp(age, start, start + 0.75);
        const flash = 0.5 * Math.sin(Math.PI * ramp(age, start + 0.35, start + 1.3));
        // Then the whole sky brightens and stays so.
        light = Math.max(flash, 0.16 * ramp(age, 5.4, 7));
      }
      const [x, y] = PATCH[i] as [number, number];
      const [wx, wy] = WIDE_PATCH[i] as [number, number];
      sky.u.uPatch[i * 4] = lerp(x, wx, wide) * w + pan.x;
      sky.u.uPatch[i * 4 + 1] = lerp(y, wy, wide) * h + pan.y;
      sky.u.uPatch[i * 4 + 2] = light;
      sky.u.uPatch[i * 4 + 3] = woven;
    }
  }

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

    shipyard(look) {
      shipyard = look !== null;
      // Asked before the first frame, she is simply there.
      if (!placed) ship = shipyard ? 1 : 0;
      dress(look?.preview ?? null);
    },

    update(dt, time, shake) {
      const { w, h, u } = frame;
      const still = env.settings().reduceMotion;
      const drift = still ? 0 : 1;
      // By the clock, not by `dt`: the page opens on the clock, and a slow machine must have woven
      // the sky by then. No one frame counts for long, so a hidden tab skips nothing.
      const now = performance.now();
      age += Math.min(now - drawn, 1000) / 1000;
      drawn = now;
      placed ||= dt > 0;
      const want = shipyard ? 1 : 0;
      ship = still ? want : damp(ship, want, 7, dt);
      if (Math.abs(ship - want) < 0.002) ship = want;
      const away = easeInOut(ship);
      if (finale) env.framing.finale = 1;
      else {
        env.framing.finale = still ? 0 : Math.max(0, env.framing.finale - dt / SETTLE_S);
        wide = easeInOut(env.framing.finale);
      }
      const looking = shipyard || finale ? null : focused;
      const current = isles[(looking ?? request.level) - 1];
      const aim = looking !== null ? isles[looking - 1] : undefined;
      // The view leans a little towards whatever is being looked at.
      const wantX = aim ? (w * 0.66 - aim.spot[0] * w) * 0.07 : 0;
      const wantY = aim ? (h * 0.34 - aim.spot[1] * h) * 0.09 : 0;
      pan.x = still ? wantX : damp(pan.x, wantX, 4, dt);
      pan.y = still ? wantY : damp(pan.y, wantY, 4, dt);
      const px = worldPerPx(HOME_DEPTH, h);
      world.view.camera.position.set(-shake.x * px, shake.y * px, 0);

      // Everything but the boat steps out of the way of the shipyard.
      const radius = Math.min(w * 0.265, h * 0.45);
      const hx = w * lerp(0.668, 0.5, wide) + pan.x * 0.5;
      const hy = h * 0.69 + pan.y * 0.5 + Math.sin(time * 0.45) * 4 * u * drift;
      home.position.copyFrom(world.at(hx, hy + away * h * 0.85, HOME_DEPTH, frame));
      home.scale.set(radius * worldPerPx(HOME_DEPTH, h));
      home.rotation.set(0.36, Math.sin(time * 0.12) * 0.035 * drift - 0.02, 0);
      home.visible = away < 1;

      const mx = hx - radius * 1.2;
      const my = hy + radius * 0.13 + Math.sin(time * 1.1) * 5 * u * drift;
      // In the shipyard: as large as the space right of the panel allows.
      const left = Math.min(PANEL, w * 0.41);
      const big = Math.min((w - left - 30) / 2.7, h * 0.34);
      const bx = left + (w - left) * 0.5;
      const by = h * 0.5 + big * 0.45 + Math.sin(time * 0.9) * 6 * u * drift;
      const depth = HOME_DEPTH - 2;
      const sx = lerp(mx, bx, away);
      const sy = lerp(my, by, away);
      shuttle.node.position.copyFrom(world.at(sx, sy, depth, frame));
      shuttle.node.scale.set(lerp(radius * 0.19, big, away) * worldPerPx(depth, h));
      shuttle.node.rotation.set(
        lerp(0.16, 0.1, away),
        lerp(0.36, 0.5 + Math.sin(time * 0.35) * 0.4 * drift, away),
        0.02 + Math.sin(time * 0.9) * 0.02 * drift,
      );
      shuttle.sail.scale.z = 1 + Math.sin(time * 1.4) * 0.14 * drift;
      shuttle.pennant.rotation.y = Math.sin(time * 2.7) * 0.3 * drift;
      mooring.node.alpha = 1 - away;
      mooring.lay(
        sx + radius * 0.19,
        sy,
        sx + radius * 0.24,
        sy + radius * 0.2,
        hx - radius * 1.17,
        hy + radius * 0.01,
      );
      // Her thread streams out behind her, so its dye can be seen too.
      for (const [i, wake] of wakes.entries()) {
        wake.node.visible = away > 0.01;
        wake.node.alpha = away;
        const wave = Math.sin(time * 0.8 - i * 1.3) * 22 * u * drift;
        wake.lay(
          sx - big * 1.05,
          sy - big * 0.05,
          sx - big * (0.5 - i * 0.4),
          sy + big * (0.62 + i * 0.16) + wave,
          w + 30,
          sy + big * (0.1 + i * 0.3) - wave,
        );
      }

      const fade = 1 - ramp(away, 0, 0.5);
      marks.alpha = fade;
      threads.alpha = 1;
      for (const [i, isle] of isles.entries()) {
        const on = isle.level === looking;
        isle.lift = damp(isle.lift, on ? 1 : 0, 6, still ? 1 : dt);
        const loose = isle.isHome ? 0.25 : 1;
        const bob = Math.sin(time * (0.5 + 0.05 * i) + isle.phase) * 7 * u * loose * drift;
        const sway = Math.sin(time * 0.31 + isle.phase * 2) * 5 * u * loose * drift;
        const [wx, wy] = WIDE_CHART[i] as [number, number];
        isle.x = lerp(isle.spot[0], wx, wide) * w + sway + pan.x;
        isle.y = lerp(isle.spot[1], wy, wide) * h + bob + pan.y - away * h * 0.8;
        // In the finale each swells as its patch is woven.
        const swell =
          finale && !still ? Math.sin(Math.PI * ramp(age, 0.4 + i * 0.46, 1.6 + i * 0.46)) : 0;
        const r = (isle.isHome ? 43 : 38) * u * (1 + isle.lift * 0.25 + swell * 0.25);
        isle.body.visible = away < 1;
        isle.body.position.copyFrom(world.at(isle.x, isle.y, FAR_DEPTH, frame));
        isle.body.scale.set(r * worldPerPx(FAR_DEPTH, h));
        isle.body.rotation.set(
          0.24,
          Math.sin(time * 0.23 + isle.phase) * 0.22 * drift,
          isle.isHome ? 0 : Math.sin(time * 0.4 + isle.phase) * 0.1,
        );
        isle.behind.position.set(isle.x, isle.y - r * 0.2);
        isle.behind.width = r * 4.2;
        isle.behind.height = r * 3.8;
        isle.behind.alpha = 0.85 * fade;
        isle.thread.node.alpha = (isle.isHome ? 0.55 : 0.3) * fade;
        isle.thread.lay(
          isle.x + (isle.x - w * lerp(0.68, 0.5, wide)) * 0.05,
          -10,
          isle.x - sway,
          isle.y * 0.5,
          isle.x,
          isle.y - r * 0.1,
        );
        const under = isle.y + r * 1.42 + 8 * u;
        isle.stars.position.set(isle.x, under);
        isle.stars.scale.set((0.55 + u * 0.45) * (1 + isle.lift * 0.2));
        isle.number.position.set(isle.x, under + 10 + 9 * u);
        isle.backing.position.set(isle.x, under + 8 * u);
        isle.backing.width = 92 * (0.55 + u * 0.45);
        isle.backing.height = 70 * (0.55 + u * 0.45);
        isle.backing.alpha = 0.9;
      }
      patches(still);

      halo.visible = current !== undefined && !shipyard && !finale;
      if (current) {
        halo.position.set(current.x, current.y + 2 * u);
        halo.scale.set((0.55 + u * 0.45) * (looking !== null ? 1.15 : 1));
        halo.rotation = still ? 0 : time * 0.25;
        halo.alpha = (looking !== null ? 1 : 0.6) * (1 - wide);
      }
      glow = damp(glow, looking !== null ? 1 : 0.55, 4, still ? 1 : dt);
      if (shipyard) {
        // A lamp behind the boat.
        sky.u.uGlow[0] = bx;
        sky.u.uGlow[1] = h * 0.5;
        sky.u.uGlow[2] = big * 2;
        sky.u.uGlow[3] = 0.85 * away;
      } else if (current) {
        sky.u.uGlow[0] = current.x;
        sky.u.uGlow[1] = current.y;
        sky.u.uGlow[2] = 150 * u;
        sky.u.uGlow[3] = glow * (1 - wide);
      }

      if (lights) {
        const world3d = home.getGlobalTransform();
        for (const [i, lamp] of town.lamps.entries()) {
          point.set(lamp[0], lamp[1], lamp[2]).applyMatrix4(world3d);
          world.view.worldToScreen(point, windows[i] as Point);
        }
        // After the finale they are shown as it left them, fading as the view moves over.
        lights.update(finale ? age : 60, time, frame, finale && !still, windows);
        lights.node.alpha = fade * wide;
      }
    },

    destroy() {
      world.destroy();
      node.destroy({ children: true });
    },
  };
}
