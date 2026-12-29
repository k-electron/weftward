/**
 * The canvas behind the game: one Pixi application for the life of the page, with scenes swapped
 * inside it. If the GPU is lost it starts again; if there is none the game plays without it.
 */
import '@pixi/3d';
import { Application, Container, Graphics } from 'pixi.js';
import type { Settings } from '../app/profile.ts';
import type { StageApi, StageScene } from './api.ts';
import { frameFor } from './layout.ts';
import { damp } from './math.ts';
import { DYE } from './palette.ts';
import { governor } from './quality.ts';
import { createCrossingScene } from './scenes/crossing.ts';
import { createHomerowScene } from './scenes/homerow.ts';
import { createQuietScene } from './scenes/quiet.ts';
import type { Env, Scene } from './scenes/scene.ts';
import { createTitleScene } from './scenes/title.ts';
import { createSky } from './sky/sky.ts';
import { createTextures } from './textures.ts';

type Backend = 'webgpu' | 'webgl';
type Anchor = (index: number) => { x: number; y: number } | null;

interface Wanted {
  settings: Settings;
  scene: StageScene;
  anchor: Anchor;
  focus: number | null;
}

interface Mounted {
  backend: Backend;
  app: Application;
  show(): void;
  handle: NonNullable<Scene['handle']>;
  focus(level: number | null): void;
  configure(): void;
  destroy(): void;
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

async function startApp(
  host: HTMLElement,
  order: Backend[],
  resolution: number,
): Promise<Application | null> {
  for (let i = 0; i < order.length; i++) {
    const app = new Application();
    try {
      await app.init({
        preference: order.slice(i),
        resizeTo: host.clientWidth > 0 && host.clientHeight > 0 ? host : window,
        background: DYE.indigo,
        antialias: true,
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
  let quality = governor(wanted.settings.quality);
  const started = await startApp(host, order, quality.resolution(window.devicePixelRatio));
  if (!started) return null;
  const app: Application = started;
  const backend: Backend = app.renderer.name === 'webgpu' ? 'webgpu' : 'webgl';
  app.canvas.style.display = 'block';
  host.appendChild(app.canvas);

  const sky = createSky();
  const textures = createTextures(app.renderer);
  const layer = new Container();
  const veil = new Graphics();
  app.stage.addChild(sky.mesh, layer, veil);
  app.stage.eventMode = 'none';

  const shake = { x: 0, y: 0 };
  let trauma = 0;
  let amplitude = 0;
  let time = 0;
  let scene: Scene | null = null;

  const env: Env = {
    renderer: app.renderer,
    sky,
    textures,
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
    scene?.layout(frameFor(width, height));
  }

  function show(): void {
    const changed = scene !== null;
    scene?.destroy();
    scene = null;
    sky.reset();
    scene = buildScene(env, wanted.scene);
    layer.addChild(scene.node);
    sky.u.uLight = wanted.settings.reduceFlash ? 0 : 1;
    relayout();
    scene.focus?.(wanted.focus);
    veil.alpha = changed ? 1 : 0.6;
    app.ticker.maxFPS = wanted.scene.name === 'quiet' ? 20 : 0;
    // Place everything before the first visible frame.
    scene.update(0, time, shake);
  }

  app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS, 50) / 1000;
    time += dt;
    if (wanted.scene.name !== 'quiet' && quality.sample(ticker.elapsedMS)) {
      app.renderer.resize(
        app.screen.width,
        app.screen.height,
        quality.resolution(window.devicePixelRatio),
      );
    }
    trauma = damp(trauma, 0, 9, dt);
    const power = trauma * trauma * amplitude;
    shake.x = Math.sin(time * 61) * power;
    shake.y = Math.cos(time * 47) * power;
    layer.position.set(shake.x, shake.y);
    sky.u.uShake[0] = shake.x;
    sky.u.uShake[1] = shake.y;
    sky.u.uTime = wanted.settings.reduceMotion ? 0 : time;
    scene?.update(dt, time, shake);
    sky.flush();
    veil.alpha = Math.max(0, veil.alpha - dt * 3);
    veil.visible = veil.alpha > 0;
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
    app,
    show,
    handle: (events) => scene?.handle?.(events),
    focus: (level) => scene?.focus?.(level),
    configure() {
      quality = governor(wanted.settings.quality);
      sky.u.uLight = wanted.settings.reduceFlash ? 0 : 1;
      app.renderer.resize(
        app.screen.width,
        app.screen.height,
        quality.resolution(window.devicePixelRatio),
      );
      relayout();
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

export async function createStage(host: HTMLElement, settings: Settings): Promise<StageApi> {
  const wanted: Wanted = { settings, scene: { name: 'quiet' }, anchor: () => null, focus: null };
  let current: Mounted | null = null;
  let destroyed = false;
  let restarts = 0;

  async function start(order: Backend[]): Promise<void> {
    try {
      current = await mount(host, wanted, order, restart);
    } catch (error) {
      console.warn('The canvas could not start; playing without it.', error);
      current = null;
    }
    if (destroyed) current?.destroy();
  }

  function restart(failed: Backend): void {
    current?.destroy();
    current = null;
    // Twice is bad luck; after that, leave the page alone.
    if (destroyed || ++restarts > 2) return;
    setTimeout(() => void start(failed === 'webgpu' ? ['webgl', 'webgpu'] : ['webgl']), 600);
  }

  await start(['webgpu', 'webgl']);

  return {
    get backend() {
      return current?.backend ?? 'none';
    },
    setScene(scene) {
      wanted.scene = scene;
      current?.show();
    },
    handle: (events) => current?.handle(events),
    setAnchors(at) {
      wanted.anchor = at;
    },
    configure(next) {
      wanted.settings = next;
      current?.configure();
    },
    focusIsle(level) {
      wanted.focus = level;
      current?.focus(level);
    },
    destroy() {
      destroyed = true;
      current?.destroy();
      current = null;
    },
  };
}
