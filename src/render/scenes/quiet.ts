/** Dim cloth behind reading screens. */
import { Container } from 'pixi.js';
import { SkyMode } from '../sky/sky.ts';
import type { Env, Scene } from './scene.ts';

export function createQuietScene(env: Env): Scene {
  const node = new Container();
  return {
    node,
    layout() {
      env.sky.u.uMode = SkyMode.cloth;
    },
    update() {
      env.sky.u.uDim = 0.5;
    },
    destroy() {
      node.destroy();
    },
  };
}
