/** Needles that leave the typed letter and fly to their moth, trailing thread. */
import { Container, Sprite } from 'pixi.js';
import { clamp } from '../math.ts';
import type { Textures } from '../textures.ts';
import { type Yarn, yarn } from './rope.ts';

const POOL = 24;
const FLIGHT = 0.26;
const FADE = 0.34;

export interface Point2 {
  x: number;
  y: number;
}

interface Needle {
  head: Sprite;
  trail: Yarn;
  /** Seconds since launch, or -1 when free. */
  t: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  lift: number;
  /** Followed while in flight, so a drifting moth is still hit. */
  target: Point2 | null;
  /** A miss: it droops and falls. */
  droop: boolean;
}

export interface Needles {
  node: Container;
  fly(from: Point2, to: Point2, color: number, lift?: number): void;
  droop(from: Point2): void;
  update(dt: number, u: number): void;
  clear(): void;
}

export function createNeedles(textures: Textures): Needles {
  const node = new Container();
  const pool: Needle[] = Array.from({ length: POOL }, () => {
    const trail = yarn(textures.thread, 2.6);
    const head = new Sprite(textures.needle);
    head.anchor.set(0.85, 0.5);
    trail.node.visible = head.visible = false;
    node.addChild(trail.node, head);
    return { head, trail, t: -1, x0: 0, y0: 0, x1: 0, y1: 0, lift: 0, target: null, droop: false };
  });
  let next = 0;

  function take(): Needle {
    const n = pool[next] as Needle;
    next = (next + 1) % POOL;
    n.t = 0;
    n.head.visible = n.trail.node.visible = true;
    n.head.alpha = n.trail.node.alpha = 1;
    return n;
  }

  return {
    node,

    fly(from, to, color, lift = 90) {
      const n = take();
      n.droop = false;
      n.x0 = from.x;
      n.y0 = from.y;
      n.x1 = to.x;
      n.y1 = to.y;
      n.target = to;
      n.lift = lift;
      n.trail.node.tint = color;
    },

    droop(from) {
      const n = take();
      n.droop = true;
      n.x0 = from.x;
      n.y0 = from.y;
      n.target = null;
      n.trail.node.tint = 0x9a8f80;
    },

    update(dt, u) {
      for (const n of pool) {
        if (n.t < 0) continue;
        n.t += dt;
        if (n.droop) {
          // Lifts a little, loses heart and drops.
          const t = n.t;
          const x = n.x0 + 26 * u * t * 2;
          const y = n.y0 - 26 * u + (-70 * t + 340 * t * t) * u;
          n.head.position.set(x, y);
          n.head.rotation = -0.9 + Math.min(2.5, t * 6);
          n.head.scale.set(0.8 * u + 0.2);
          n.trail.lay(n.x0, n.y0 - 24 * u, (n.x0 + x) / 2, y - 10 * u, x, y);
          n.head.alpha = n.trail.node.alpha = 0.8 * (1 - clamp((t - 0.25) / 0.3));
          if (t > 0.55) n.t = -1;
        } else {
          if (n.target) {
            n.x1 = n.target.x;
            n.y1 = n.target.y;
          }
          const k = clamp(n.t / FLIGHT);
          const eased = k * (0.55 + 0.45 * k);
          const cx = (n.x0 + n.x1) / 2 + (n.x1 - n.x0) * 0.08;
          const cy = Math.min(n.y0, n.y1) - n.lift * u;
          const v = 1 - eased;
          const x = v * v * n.x0 + 2 * v * eased * cx + eased * eased * n.x1;
          const y = v * v * n.y0 + 2 * v * eased * cy + eased * eased * n.y1;
          const dx = 2 * v * (cx - n.x0) + 2 * eased * (n.x1 - cx);
          const dy = 2 * v * (cy - n.y0) + 2 * eased * (n.y1 - cy);
          n.head.position.set(x, y);
          n.head.rotation = Math.atan2(dy, dx);
          n.head.scale.set(0.95 * u + 0.15);
          const gone = clamp((n.t - FLIGHT) / FADE);
          n.head.alpha = 1 - clamp(gone * 2.5);
          n.trail.node.alpha = (1 - gone) * 0.9;
          n.trail.lay(n.x0, n.y0, cx, cy, n.x1, n.y1, gone * 0.9, eased);
          if (gone >= 1) n.t = -1;
        }
        if (n.t < 0) n.head.visible = n.trail.node.visible = false;
      }
    },

    clear() {
      for (const n of pool) {
        n.t = -1;
        n.head.visible = n.trail.node.visible = false;
      }
    },
  };
}
