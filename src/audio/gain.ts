/** A 0..1 settings slider as linear gain. Squared so the travel sounds even; 0 is silence. */
export function sliderGain(slider: number): number {
  const s = Number.isFinite(slider) ? Math.min(1, Math.max(0, slider)) : 0;
  return s * s;
}

/** Below the knee the limiter is a straight wire; above it, it bends towards the ceiling. */
export const LIMIT_KNEE = 0.5;
export const LIMIT_CEILING = 0.82;

/**
 * Transfer curve for the master limiter (a WaveShaper). It has no lookahead, so it adds no delay,
 * and its output can never pass the ceiling: about -1.7 dBFS, leaving room for inter-sample peaks.
 */
export function limiterCurve(points = 2049): Float32Array<ArrayBuffer> {
  const room = LIMIT_CEILING - LIMIT_KNEE;
  return Float32Array.from({ length: points }, (_, i) => {
    const x = (i / (points - 1)) * 2 - 1;
    const size = Math.abs(x);
    if (size <= LIMIT_KNEE) return x;
    return Math.sign(x) * (LIMIT_KNEE + room * Math.tanh((size - LIMIT_KNEE) / room));
  });
}
