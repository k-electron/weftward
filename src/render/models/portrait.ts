/** A guardian drawn once into a still picture, seen from the front. */
import { type Renderer, RenderTexture, type Texture } from 'pixi.js';
import { type Frame, worldPerPx } from '../layout.ts';
import { createWorld } from '../world.ts';
import { buildGuardian } from './guardian.ts';

const DEPTH = 10;
/** The picture's size and where the moth's middle sits in it, in the moth's own units. */
export const PORTRAIT = { width: 3.3, height: 2.14, middle: 1.1 };

export interface Pose {
  open: number;
  /** 0 dusky .. 1 full colour. */
  shown: number;
}

/** `scale` is px per unit of the moth. The caller owns the texture. */
export function paintGuardian(
  renderer: Renderer,
  level: number,
  scale: number,
  pose: Pose,
): Texture {
  const width = Math.ceil(PORTRAIT.width * scale);
  const height = Math.ceil(PORTRAIT.height * scale);
  const frame: Frame = { w: width, h: height, u: 1 };
  const world = createWorld({ width, height });
  const guardian = buildGuardian(world, renderer, level);
  guardian.node.position.copyFrom(world.at(width / 2, PORTRAIT.middle * scale, DEPTH, frame));
  guardian.node.scale.set(scale * worldPerPx(DEPTH, height));
  guardian.pose(pose.open, 0, pose.shown);
  world.view.root.addChild(guardian.node);
  const target = RenderTexture.create({ width, height, resolution: 2, antialias: true });
  renderer.render({ container: world.view, target, clear: true });
  guardian.destroy();
  world.destroy();
  return target;
}
