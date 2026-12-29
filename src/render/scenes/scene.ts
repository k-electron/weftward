/** What the stage asks of a scene, and what it lends one. */
import type { Container, Renderer } from 'pixi.js';
import type { Settings } from '../../app/profile.ts';
import type { GameEvent } from '../../game/types.ts';
import type { Frame } from '../layout.ts';
import type { Sky } from '../sky/sky.ts';
import type { Textures } from '../textures.ts';

export interface Env {
  renderer: Renderer;
  sky: Sky;
  textures: Textures;
  settings(): Readonly<Settings>;
  /**
   * How far Homerow is framed for the finale, 1 all the way .. 0 as usual. It outlives the scene,
   * so the view can ease back after the screens in between.
   */
  framing: { finale: number };
  anchor(index: number): { x: number; y: number } | null;
  /** Shake the canvas, px at full strength. The stage applies the player's setting. */
  kick(px: number): void;
}

export interface Scene {
  readonly node: Container;
  layout(f: Frame): void;
  /** `shake` is this frame's offset in px, for cameras; 2D is moved by the stage. */
  update(dt: number, time: number, shake: { x: number; y: number }): void;
  handle?(events: readonly GameEvent[]): void;
  focus?(level: number | null): void;
  shipyard?(look: { preview: string | null } | null): void;
  destroy(): void;
}
