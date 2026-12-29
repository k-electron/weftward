/** The beater: a long wooden comb that packs each new band of weft down into the cloth. */
import { Graphics } from 'pixi.js';
import { rng } from '../math.ts';
import { DYE, mix } from '../palette.ts';

export interface Comb {
  node: Graphics;
  /** Redrawn only when the window changes. The teeth end at y = 0. */
  build(width: number, u: number): void;
}

export function createComb(): Comb {
  const node = new Graphics();
  node.visible = false;
  return {
    node,
    build(width, u) {
      const rand = rng(17);
      const teeth = 9 * Math.max(0.8, u);
      node.clear();
      for (let x = -teeth; x < width + teeth * 2; x += teeth * 2) {
        const length = (24 + rand() * 3) * u;
        node
          .roundRect(x, -length, teeth * 0.56, length, teeth * 0.25)
          .fill(mix(DYE.oak, DYE.walnut, 0.2 + rand() * 0.25));
      }
      // The head: one long, slightly uneven batten with brass pins.
      const top = -44 * u;
      node.roundRect(-20, top, width + 40, 22 * u, 7 * u).fill(mix(DYE.oakDark, DYE.walnut, 0.25));
      node.rect(-20, top + 5 * u, width + 40, 4 * u).fill(mix(DYE.oak, DYE.walnut, 0.25));
      for (let x = 0; x < width; x += 190 * u) {
        node
          .moveTo(x + rand() * 60, top + (10 + rand() * 7) * u)
          .bezierCurveTo(
            x + 60 * u,
            top + 13 * u,
            x + 110 * u,
            top + 12 * u,
            x + 150 * u,
            top + (12 + rand() * 6) * u,
          )
          .stroke({ color: DYE.walnut, width: 1.4, alpha: 0.55 });
        node.circle(x + 26 * u, top + 13 * u, 3 * u).fill(mix(DYE.brass, DYE.walnut, 0.3));
      }
    },
  };
}
