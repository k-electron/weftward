/** Every 2D image the canvas uses, stitched with Graphics at start-up. */
import { Graphics, type Renderer, type Texture } from 'pixi.js';

export interface Textures {
  /** A twisted yarn, stretched along ropes. White, so tint picks the dye. */
  thread: Texture;
  needle: Texture;
  /** A soft fleck of dust. */
  mote: Texture;
  knot: Texture;
  /** A soft round pool of light. */
  glow: Texture;
  destroy(): void;
}

export function bake(renderer: Renderer, g: Graphics, w: number, h: number): Texture {
  // An invisible frame pins the texture size to what was asked for.
  g.rect(0, 0, w, h).fill({ color: 0xffffff, alpha: 0.001 });
  const texture = renderer.generateTexture({ target: g, resolution: 2, antialias: true });
  g.destroy();
  return texture;
}

export function createTextures(renderer: Renderer): Textures {
  const thread = new Graphics().rect(0, 2, 48, 4).fill(0xd8d8d8);
  for (let x = 0; x < 48; x += 6) {
    thread
      .moveTo(x, 6)
      .lineTo(x + 4, 2)
      .stroke({ color: 0xffffff, width: 1.6 });
    thread
      .moveTo(x + 3, 6)
      .lineTo(x + 7, 2)
      .stroke({ color: 0x9a9a9a, width: 1 });
  }

  const needle = new Graphics()
    .poly([0, 3, 30, 1.4, 44, 3, 30, 4.6])
    .fill(0xf4efe2)
    .ellipse(7, 3, 4, 1)
    .fill(0x2a2320)
    .moveTo(14, 2.6)
    .lineTo(40, 2.8)
    .stroke({ color: 0xffffff, width: 0.8 });

  const mote = new Graphics();
  for (let i = 4; i >= 1; i--) mote.circle(8, 8, i * 1.7).fill({ color: 0xffffff, alpha: 0.18 });
  mote.poly([8, 3, 9.6, 8, 8, 13, 6.4, 8]).fill(0xffffff);

  const knot = new Graphics();
  for (const [turn, color] of [
    [0, 0xe6b549],
    [Math.PI / 2, 0xf2d586],
  ] as const) {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const at = (x: number, y: number) => [16 + x * c - y * s, 16 + x * s + y * c] as const;
    knot
      .moveTo(...at(-12, 3))
      .bezierCurveTo(...at(-8, -14), ...at(8, -14), ...at(12, 3))
      .stroke({ color: 0x3a2a18, width: 6 })
      .moveTo(...at(-12, 3))
      .bezierCurveTo(...at(-8, -14), ...at(8, -14), ...at(12, 3))
      .stroke({ color, width: 3.5 });
  }
  knot.circle(16, 16, 4.5).fill(0xf6e2a4).circle(16, 16, 4.5).stroke({ color: 0x3a2a18, width: 1 });

  const glow = new Graphics();
  for (let i = 16; i >= 1; i--) glow.circle(32, 32, i * 2).fill({ color: 0xffffff, alpha: 0.075 });

  const textures = {
    thread: bake(renderer, thread, 48, 8),
    needle: bake(renderer, needle, 44, 6),
    mote: bake(renderer, mote, 16, 16),
    knot: bake(renderer, knot, 32, 32),
    glow: bake(renderer, glow, 64, 64),
  };
  return {
    ...textures,
    destroy() {
      for (const t of Object.values(textures)) t.destroy(true);
    },
  };
}
