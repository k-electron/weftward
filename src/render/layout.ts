/** Where things go on screen. Everything is placed in CSS px first, then lifted into 3D. */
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
 * Moths stay above the typing line however close they come.
 */
export function mothSpot(x: number, y: number, z: number, f: Frame, out: Spot): Spot {
  const far = clamp(z);
  const near = 1 - far;
  out.x = f.w * (lerp(0.42, 0.66, far) + clamp(x, -1, 1) * lerp(0.17, 0.36, near));
  out.y = f.h * (lerp(0.32, 0.25, far) - (clamp(y) - 0.5) * lerp(0.13, 0.26, near));
  out.size = lerp(62, 24, far) * f.u;
  out.depth = lerp(9, 14, far);
  return out;
}

/** Top edge of the woven cloth during a crossing, px. It rises but stays under the words. */
export function fellLine(mended: number, f: Frame): number {
  return f.h * lerp(0.93, 0.73, clamp(mended));
}

export interface PullShape {
  tier: 1 | 2 | 3;
  /** Weft rows in the band. */
  rows: number;
  /** Camera kick, px at full shake strength. */
  shake: number;
  /** How much nearer to mended the sky gets. */
  gain: number;
}

const PULLS: PullShape[] = [
  { tier: 1, rows: 8, shake: 3, gain: 0.07 },
  { tier: 2, rows: 12, shake: 5, gain: 0.11 },
  { tier: 3, rows: 16, shake: 7, gain: 0.16 },
];

export function pullShape(weave: number): PullShape {
  return PULLS[weave >= 120 ? 2 : weave >= 40 ? 1 : 0] as PullShape;
}
