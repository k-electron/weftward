/** Where things go on screen. Everything is placed in CSS px first, then lifted into 3D. */
import type { PullSize } from '../game/types.ts';
import { clamp, lerp } from './math.ts';

export interface Frame {
  w: number;
  h: number;
  /** Size unit: 1 at 1440 x 900. */
  u: number;
}

export function frameFor(w: number, h: number): Frame {
  return { w, h, u: Math.min(w / 1440, h / 900) };
}

/** The DOM typing line sits here; the canvas keeps it calm. */
export const TEXT_LINE = 0.62;

export const FOV = 30;
const HALF_TAN = Math.tan((FOV * Math.PI) / 360);

/** World units covered by one CSS px at `depth` in front of the camera. */
export function worldPerPx(depth: number, h: number): number {
  return (2 * depth * HALF_TAN) / h;
}

export interface Spot {
  x: number;
  y: number;
  /** Width of a moth here, px. */
  size: number;
  depth: number;
}

/**
 * Game moth coordinates (x lane -1..1, y height 0..1, z distance 1 far .. 0 near) to screen.
 * Moths keep to a patch of open sky: under the thread, left of the isle and well above the sum
 * and the words, however close they come.
 */
export function mothSpot(x: number, y: number, z: number, f: Frame, out: Spot): Spot {
  const far = clamp(z);
  const near = 1 - far;
  out.x = f.w * (0.43 + clamp(x, -1, 1) * lerp(0.13, 0.155, near));
  out.y = f.h * (lerp(0.245, 0.23, far) - (clamp(y) - 0.5) * lerp(0.09, 0.11, near));
  out.size = lerp(108, 56, far) * f.u;
  out.depth = lerp(9, 14, far);
  return out;
}

/** Top edge of the woven cloth during a crossing, px. It rises but stays under the words. */
export function fellLine(mended: number, f: Frame): number {
  return f.h * lerp(0.93, 0.73, clamp(mended));
}

export interface PullShape {
  /** 0 small .. 3 the best yet. */
  tier: 0 | 1 | 2 | 3;
  /** Weft rows in the band. */
  rows: number;
  /** Camera kick, px at full shake strength. */
  shake: number;
  /** How much nearer to mended the sky gets. */
  gain: number;
  /** Puffs of chaff as the comb lands. */
  puffs: number;
}

const PULLS: Record<PullSize, PullShape> = {
  small: { tier: 0, rows: 5, shake: 0, gain: 0.05, puffs: 0 },
  good: { tier: 1, rows: 9, shake: 3, gain: 0.09, puffs: 7 },
  near: { tier: 2, rows: 14, shake: 6, gain: 0.13, puffs: 14 },
  best: { tier: 3, rows: 18, shake: 9, gain: 0.17, puffs: 22 },
};

export function pullShape(size: PullSize): PullShape {
  return PULLS[size];
}
