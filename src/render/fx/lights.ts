/** The finale's small lights: the ten guardians passing over, and the town's windows aglow. */
import { Container, Graphics, Sprite } from 'pixi.js';
import { dyesFor } from '../dyes.ts';
import { type Frame, TEXT_LINE } from '../layout.ts';
import { easeInOut, lerp, ramp } from '../math.ts';
import { DYE, mix } from '../palette.ts';
import type { Textures } from '../textures.ts';

const COUNT = 10;
const TRAIL = 4;

export interface Lights {
  node: Container;
  /**
   * `t` is seconds into the finale. `flying` sends the guardians along their paths; otherwise they
   * simply fade in where they end up. `lamps` are the screen places of the town's windows.
   */
  update(
    t: number,
    time: number,
    f: Frame,
    flying: boolean,
    lamps: readonly { x: number; y: number }[],
  ): void;
}

export function createLights(textures: Textures, windows: number): Lights {
  const node = new Container();
  const pool = (tint: number) => {
    const sprite = new Sprite(textures.glow);
    sprite.anchor.set(0.5);
    sprite.tint = tint;
    sprite.visible = false;
    node.addChild(sprite);
    return sprite;
  };

  const lamps = Array.from({ length: windows }, () => pool(0xffc56a));

  const moths = Array.from({ length: COUNT }, (_, i) => {
    const color = mix(dyesFor(i + 1).main, 0xffffff, 0.45);
    const trail = Array.from({ length: TRAIL }, () => pool(color));
    const halo = pool(color);
    const body = new Graphics();
    for (const side of [-1, 1]) {
      body
        .poly([0, -1, side * 13, -10, side * 15, -2, side * 3, 1])
        .fill(color)
        .poly([0, 1, side * 10, 3, side * 6, 10, side * 1, 4])
        .fill(mix(color, DYE.linen, 0.35));
    }
    body.ellipse(0, 1, 2, 7).fill(DYE.linen);
    body.visible = false;
    node.addChild(body);
    return { halo, body, trail };
  });

  /** Where guardian `i` is after `s` 0..1 of its flight. */
  function place(i: number, s: number, f: Frame, out: { x: number; y: number }): void {
    const k = i / (COUNT - 1);
    // A crown across the top of the sky, clear of the panel on the left.
    const endX = f.w * lerp(0.4, 0.975, k);
    const endY = f.h * (0.075 - Math.sin(k * Math.PI) * 0.045);
    const fromX = f.w * (0.22 + k * 0.1);
    const fromY = f.h * 1.08;
    const midX = f.w * lerp(0.5, 1.08, k);
    const midY = f.h * (TEXT_LINE - 0.16);
    const e = easeInOut(s);
    const u = 1 - e;
    out.x = u * u * fromX + 2 * u * e * midX + e * e * endX;
    out.y = u * u * fromY + 2 * u * e * midY + e * e * endY;
  }

  const at = { x: 0, y: 0 };

  return {
    node,
    update(t, time, f, flying, spots) {
      const { u } = f;
      for (const [i, sprite] of lamps.entries()) {
        const spot = spots[i];
        const lit = flying ? ramp(t, 5.4 + (i % 7) * 0.2, 6.4 + (i % 7) * 0.2) : ramp(t, 1, 2.4);
        sprite.visible = spot !== undefined && lit > 0;
        if (!spot) continue;
        sprite.position.set(spot.x, spot.y);
        sprite.scale.set(u * (0.82 + 0.1 * Math.sin(time * 1.7 + i)));
        sprite.alpha = lit * 0.85;
      }
      for (const [i, m] of moths.entries()) {
        const start = 4.6 + i * 0.12;
        const s = flying ? ramp(t, start, start + 2.2) : 1;
        const shown = flying ? ramp(t, start, start + 0.3) : ramp(t, 1, 2.4);
        const rest = ramp(s, 0.96, 1);
        place(i, s, f, at);
        at.y += Math.sin(time * 1.1 + i * 2.1) * 4 * u * rest;
        m.halo.visible = m.body.visible = shown > 0;
        m.halo.position.set(at.x, at.y);
        m.halo.scale.set(u * (1.15 + 0.12 * Math.sin(time * 2.3 + i)));
        m.halo.alpha = shown * 0.75;
        m.body.position.set(at.x, at.y);
        m.body.scale.set(
          u * 0.95 * (1 - 0.35 * Math.abs(Math.sin(time * 6 + i)) * (1 - rest)),
          u * 0.95,
        );
        m.body.alpha = shown;
        for (const [j, sprite] of m.trail.entries()) {
          sprite.visible = flying && shown > 0 && rest < 1;
          if (!sprite.visible) continue;
          place(i, Math.max(0, s - (j + 1) * 0.028), f, at);
          sprite.position.set(at.x, at.y);
          sprite.scale.set(u * (0.75 - j * 0.14));
          sprite.alpha = shown * (0.5 - j * 0.1) * (1 - rest);
        }
      }
    },
  };
}
