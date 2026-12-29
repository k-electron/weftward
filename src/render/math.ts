/** Small pure maths used all over the canvas. */

export function clamp(v: number, lo = 0, hi = 1): number {
  return Math.min(Math.max(v, lo), hi);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Frame-rate independent approach: the same feel at 30 and 144 fps. */
export function damp(from: number, to: number, rate: number, dt: number): number {
  return lerp(from, to, 1 - Math.exp(-rate * dt));
}

/** 0 before `a`, 1 after `b`, smooth between. */
export function ramp(v: number, a: number, b: number): number {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export function easeOut(t: number): number {
  return 1 - (1 - clamp(t)) ** 3;
}

export function easeInOut(t: number): number {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
}

/** Seeded random in [0, 1). Same seed, same sky. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
