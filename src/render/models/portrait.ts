/** A guardian, or a building just bought, drawn once into a still picture. */
import { Container3D } from '@pixi/3d';
import { type Renderer, RenderTexture, type Texture } from 'pixi.js';
import { type Frame, worldPerPx } from '../layout.ts';
import { createWorld } from '../world.ts';
import { buildGuardian } from './guardian.ts';
import { buildPiece } from './town.ts';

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

const PICTURE = 320;

/** A building on its own, filling a square. The caller owns the texture. */
export function paintPiece(renderer: Renderer, id: string): Texture {
  const width = PICTURE;
  const height = PICTURE;
  const frame: Frame = { w: width, h: height, u: 1 };
  const world = createWorld({ width, height });
  const model = buildPiece(id);
  const parts = [
    { builder: model.solid, look: 'wood' },
    { builder: model.glow, look: 'glow' },
  ] as const;
  // Where the piece is and how big, to set it in the middle.
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const { builder } of parts) {
    for (const [i, v] of builder.raw().positions.entries()) {
      low[i % 3] = Math.min(low[i % 3] as number, v);
      high[i % 3] = Math.max(high[i % 3] as number, v);
    }
  }
  const [x, y, z] = low.map((v, i) => (v + (high[i] as number)) / 2) as [number, number, number];
  const span = Math.max(...high.map((v, i) => v - (low[i] as number)));
  const inner = new Container3D();
  inner.position.set(-x, -y, -z);
  for (const { builder, look } of parts) {
    if (builder.raw().positions.length > 0) inner.addChild(world.mesh(builder, look));
  }
  const node = new Container3D();
  node.addChild(inner);
  node.position.copyFrom(world.at(width / 2, height / 2, DEPTH, frame));
  node.scale.set((width * 0.7 * worldPerPx(DEPTH, height)) / span);
  node.rotation.set(0.38, -0.5, 0);
  world.view.root.addChild(node);
  const target = RenderTexture.create({ width, height, resolution: 1.5, antialias: true });
  renderer.render({ container: world.view, target, clear: true });
  node.destroy({ children: true });
  world.destroy();
  return target;
}
