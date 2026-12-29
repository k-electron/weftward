/**
 * The canvas behind the game: one Pixi application for the life of the page, with scenes swapped
 * inside it. If the GPU is lost it starts again; if there is none the game plays without it.
 */
import '@pixi/3d';
import { Application, Container, Graphics, type Renderer, type Texture } from 'pixi.js';
import type { Settings } from '../app/profile.ts';
import type { StageApi, StageScene } from './api.ts';
import { frameFor } from './layout.ts';
import { damp } from './math.ts';
import { paintGuardian, paintPiece } from './models/portrait.ts';
import { DYE } from './palette.ts';
import { governor } from './quality.ts';
import { createCrossingScene } from './scenes/crossing.ts';
import { createHomerowScene } from './scenes/homerow.ts';
import { createQuietScene } from './scenes/quiet.ts';
import type { Env, Scene } from './scenes/scene.ts';
import { createTitleScene } from './scenes/title.ts';
import { createSky } from './sky/sky.ts';
import { createTextures } from './textures.ts';

/** Seconds without anything from the game before the canvas slows to save power. */
const IDLE_S = 8;

type Backend = 'webgpu' | 'webgl';

/** `?test&still`: browser tests on software rendering draw two frames a second, to stay quick. */
function stillForTests(): boolean {
  const query = new URLSearchParams(location.search);
  return query.has('test') && query.has('still');
}
type Anchor = (index: number) => { x: number; y: number } | null;

interface Wanted {
  settings: Settings;
  scene: StageScene;
  anchor: Anchor;
  focus: number | null;
  shipyard: { preview: string | null } | null;
}

interface Mounted {
  backend: Backend;
  /** Whether edges are smoothed (MSAA), which is fixed for the life of the canvas. */
  smooth: boolean;
  app: Application;
  show(): void;
  handle: NonNullable<Scene['handle']>;
  focus(level: number | null): void;
  shipyard(): void;
  portrait(level: number): Promise<string>;
  picture(piece: string): Promise<string>;
  configure(): void;
  destroy(): void;
}

/** A picture for the interface, on a transparent ground. */
async function pictureOf(renderer: Renderer, picture: Texture): Promise<string> {
  try {
    return await renderer.extract.base64({ target: picture });
  } finally {
    picture.destroy(true);
  }
}

function buildScene(env: Env, request: StageScene): Scene {
  switch (request.name) {
    case 'crossing':
      return createCrossingScene(env, request);
    case 'homerow':
      return createHomerowScene(env, request);
    case 'title':
      return createTitleScene(env);
    case 'quiet':
      return createQuietScene(env);
  }
}

const smoothEdges = (settings: Settings) => settings.quality !== 'low';

async function startApp(
  host: HTMLElement,
  order: Backend[],
  resolution: number,
  antialias: boolean,
): Promise<Application | null> {
  for (let i = 0; i < order.length; i++) {
    const app = new Application();
    try {
      await app.init({
        preference: order.slice(i),
        resizeTo: host.clientWidth > 0 && host.clientHeight > 0 ? host : window,
        background: DYE.indigo,
        antialias,
        // The canvas is only for looking at.
        eventFeatures: { move: false, globalMove: false, click: false, wheel: false },
        autoDensity: true,
        resolution,
        powerPreference: 'high-performance',
      });
      return app;
    } catch {
      // A half-started application cannot always be destroyed; leave it to the collector.
    }
  }
  return null;
}

async function mount(
  host: HTMLElement,
  wanted: Wanted,
  order: Backend[],
  lost: (backend: Backend) => void,
): Promise<Mounted | null> {
  let quality = governor(wanted.settings.quality, window.devicePixelRatio);
  const smooth = smoothEdges(wanted.settings);
  const started = await startApp(host, order, quality.resolution(), smooth);
  if (!started) return null;
  const app: Application = started;
  const backend: Backend = app.renderer.name === 'webgpu' ? 'webgpu' : 'webgl';
  app.canvas.style.display = 'block';
  host.appendChild(app.canvas);

  const sky = createSky(app.renderer);
  const textures = createTextures(app.renderer);
  const layer = new Container();
  const veil = new Graphics();
  app.stage.addChild(sky.node, layer, veil);
  app.stage.eventMode = 'none';

  const still = stillForTests();
  if (still) app.ticker.minFPS = 1;
  const shake = { x: 0, y: 0 };
  let trauma = 0;
  let amplitude = 0;
  let time = 0;
  let activeAt = 0;
  let scene: Scene | null = null;

  const framing = { finale: 0 };

  const env: Env = {
    renderer: app.renderer,
    sky,
    textures,
    framing,
    settings: () => wanted.settings,
    anchor: (index) => wanted.anchor(index),
    kick(px) {
      if (wanted.settings.reduceMotion) return;
      amplitude = px * wanted.settings.shake * 1.6;
      trauma = 1;
    },
  };

  function relayout(): void {
    const { width, height } = app.screen;
    sky.resize(width, height);
    veil.clear().rect(0, 0, width, height).fill(DYE.indigo);
    if (!scene) return;
    scene.layout(frameFor(width, height));
    // Place everything before the next visible frame.
    scene.update(0, time, shake);
    sky.flush();
  }

  const redraw = () =>
    app.renderer.resize(app.screen.width, app.screen.height, quality.resolution());

  /** How often to draw: less on 'low', when nothing is happening, and behind reading screens. */
  function pace(): void {
    let fps = wanted.settings.quality === 'low' || time - activeAt > IDLE_S ? 30 : 0;
    if (wanted.scene.name === 'quiet' && !veil.visible) fps = 5;
    if (still) fps = 2;
    if (app.ticker.maxFPS !== fps) app.ticker.maxFPS = fps;
  }

  function wake(): void {
    activeAt = time;
    pace();
  }

  function show(): void {
    const changed = scene !== null;
    const { name } = wanted.scene;
    if (name === 'crossing' || name === 'title') framing.finale = 0;
    scene?.destroy();
    scene = null;
    sky.reset();
    scene = buildScene(env, wanted.scene);
    layer.addChild(scene.node);
    sky.u.uLight = wanted.settings.reduceFlash ? 0 : 1;
    scene.focus?.(wanted.focus);
    scene.shipyard?.(wanted.shipyard);
    relayout();
    veil.alpha = still ? 0 : changed ? 1 : 0.6;
    veil.visible = veil.alpha > 0;
    quality.rest();
    wake();
    // At two frames a second a screenshot would otherwise catch the scene before this one.
    if (still) app.render();
  }

  app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS, 50) / 1000;
    time += dt;
    // Only frames drawn as fast as the screen allows say anything about the machine.
    if (app.ticker.maxFPS === 0 && quality.sample(ticker.elapsedMS)) redraw();
    trauma = damp(trauma, 0, 9, dt);
    const power = trauma * trauma * amplitude;
    shake.x = Math.sin(time * 61) * power;
    shake.y = Math.cos(time * 47) * power;
    layer.position.set(shake.x, shake.y);
    sky.shake(shake.x, shake.y);
    sky.u.uTime = wanted.settings.reduceMotion || wanted.settings.quality === 'low' ? 0 : time;
    scene?.update(dt, time, shake);
    sky.flush();
    veil.alpha = Math.max(0, veil.alpha - dt * 3);
    veil.visible = veil.alpha > 0;
    pace();
  });

  app.renderer.on('resize', relayout);

  const visibility = () => (document.hidden ? app.ticker.stop() : app.ticker.start());
  document.addEventListener('visibilitychange', visibility);

  let alive = true;
  const onContextLost = (event: Event) => {
    event.preventDefault();
    if (alive) lost(backend);
  };
  if (backend === 'webgl') {
    app.canvas.addEventListener('webglcontextlost', onContextLost);
  } else {
    const gpu = (
      app.renderer as unknown as { gpu?: { device?: { lost: Promise<{ reason: string }> } } }
    ).gpu;
    gpu?.device?.lost.then((info) => {
      if (alive && info.reason !== 'destroyed') lost(backend);
    });
  }

  show();

  return {
    backend,
    smooth,
    app,
    show,
    handle(events) {
      wake();
      scene?.handle?.(events);
    },
    focus(level) {
      wake();
      scene?.focus?.(level);
    },
    shipyard() {
      wake();
      scene?.shipyard?.(wanted.shipyard);
    },
    portrait: (level) =>
      pictureOf(app.renderer, paintGuardian(app.renderer, level, 72, { open: 0.9, shown: 1 })),
    picture: (piece) => pictureOf(app.renderer, paintPiece(app.renderer, piece)),
    configure() {
      quality = governor(wanted.settings.quality, window.devicePixelRatio);
      sky.u.uLight = wanted.settings.reduceFlash ? 0 : 1;
      redraw();
      wake();
    },
    destroy() {
      alive = false;
      document.removeEventListener('visibilitychange', visibility);
      app.canvas.removeEventListener('webglcontextlost', onContextLost);
      try {
        app.ticker.stop();
        scene?.destroy();
        scene = null;
        sky.destroy();
        textures.destroy();
        app.destroy({ removeView: true }, { children: true });
      } catch {
        // A lost device can fail to free what it no longer holds.
        app.canvas.remove();
      }
    },
  };
}

/** `gone` is called once if the picture is lost and will not come back. */
export async function createStage(
  host: HTMLElement,
  settings: Settings,
  gone: () => void = () => {},
): Promise<StageApi> {
  const wanted: Wanted = {
    settings,
    scene: { name: 'quiet' },
    anchor: () => null,
    focus: null,
    shipyard: null,
  };
  const portraits = new Map<number, Promise<string | null>>();
  let current: Mounted | null = null;
  let destroyed = false;
  let restarts = 0;
  let shown = false;

  async function start(order: Backend[]): Promise<void> {
    try {
      current = await mount(host, wanted, order, restart);
    } catch (error) {
      console.warn('The canvas could not start; playing without it.', error);
      current = null;
    }
    if (destroyed) current?.destroy();
    else if (current) {
      shown = true;
      refit();
    } else if (shown) gone();
  }

  /** Smoothing is chosen when the canvas is made, so changing it means a new canvas. */
  function refit(): void {
    if (!current || current.smooth === smoothEdges(wanted.settings)) return;
    const { backend } = current;
    current.destroy();
    current = null;
    void start(backend === 'webgpu' ? ['webgpu', 'webgl'] : ['webgl']);
  }

  function restart(failed: Backend): void {
    current?.destroy();
    current = null;
    if (destroyed) return;
    // Twice is bad luck; after that, say so and leave the page alone.
    if (++restarts > 2) {
      gone();
      return;
    }
    setTimeout(() => void start(failed === 'webgpu' ? ['webgl', 'webgpu'] : ['webgl']), 600);
  }

  await start(['webgpu', 'webgl']);

  return {
    get backend() {
      return current?.backend ?? 'none';
    },
    setScene(scene) {
      wanted.scene = scene;
      if (scene.name !== 'homerow') wanted.shipyard = null;
      current?.show();
    },
    handle: (events) => current?.handle(events),
    setAnchors(at) {
      wanted.anchor = at;
    },
    configure(next) {
      wanted.settings = next;
      current?.configure();
      refit();
    },
    focusIsle(level) {
      wanted.focus = level;
      current?.focus(level);
    },
    shipyard(look) {
      wanted.shipyard = look;
      current?.shipyard();
    },
    portrait(level) {
      let picture = portraits.get(level);
      if (!picture) {
        if (!current) return Promise.resolve(null);
        picture = current.portrait(level).catch(() => {
          portraits.delete(level);
          return null;
        });
        portraits.set(level, picture);
      }
      return picture;
    },
    picture(piece) {
      return current?.picture(piece).catch(() => null) ?? Promise.resolve(null);
    },
    destroy() {
      destroyed = true;
      current?.destroy();
      current = null;
    },
  };
}
