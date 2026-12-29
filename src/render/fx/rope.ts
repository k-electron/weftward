/** A length of yarn whose points are moved in place, so animating it allocates nothing. */
import { MeshRope, Point, type RopeGeometry, type Texture } from 'pixi.js';

export interface Yarn {
  readonly node: MeshRope;
  /** Lays the part from `from` to `to` (0..1) of a curve pulled towards (cx, cy). */
  lay(
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    from?: number,
    to?: number,
  ): void;
}

export function yarn(texture: Texture, width: number, tint = 0xffffff, segments = 14): Yarn {
  const points = Array.from({ length: segments + 1 }, () => new Point());
  const node = new MeshRope({ texture, points, width, textureScale: 0 });
  // MeshRope would otherwise reset the width to the texture's height on every draw.
  node.onRender = null;
  node.tint = tint;
  node.eventMode = 'none';
  return {
    node,
    lay(x0, y0, cx, cy, x1, y1, from = 0, to = 1) {
      for (let i = 0; i <= segments; i++) {
        const t = from + ((to - from) * i) / segments;
        const u = 1 - t;
        (points[i] as Point).set(
          u * u * x0 + 2 * u * t * cx + t * t * x1,
          u * u * y0 + 2 * u * t * cy + t * t * y1,
        );
      }
      (node.geometry as RopeGeometry).update();
    },
  };
}
