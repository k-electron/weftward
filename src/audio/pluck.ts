/** A plucked string worked out sample by sample (Karplus-Strong). */
const RING_SECONDS = 1.6;

export function pluckSamples(
  hz: number,
  sampleRate: number,
  seconds: number,
): { data: Float32Array<ArrayBuffer>; hz: number } {
  const period = Math.max(2, Math.round(sampleRate / hz - 0.5));
  // The averaging filter adds half a sample, so this is the pitch actually made.
  const made = sampleRate / (period + 0.5);
  const data = new Float32Array(Math.ceil(seconds * sampleRate));

  // Softened noise, plucked a fifth of the way along: a fingertip, not a plectrum.
  const noise = new Float32Array(period);
  let held = 0;
  for (let i = 0; i < period; i++) {
    held += 0.5 * (Math.random() * 2 - 1 - held);
    noise[i] = held;
  }
  const at = Math.max(1, Math.floor(period / 5));
  for (let i = 0; i < period; i++) {
    data[i] = (noise[i] as number) - (noise[(i - at + period) % period] as number);
  }

  const keep = 10 ** (-3 / (RING_SECONDS * made));
  for (let i = period; i < data.length; i++) {
    const before = i > period ? (data[i - period - 1] as number) : 0;
    data[i] = keep * 0.5 * ((data[i - period] as number) + before);
  }

  let sum = 0;
  for (const s of data) sum += s;
  const mean = sum / data.length;
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    data[i] = (data[i] as number) - mean;
    peak = Math.max(peak, Math.abs(data[i] as number));
  }
  const fade = Math.floor(sampleRate * 0.08);
  for (let i = 0; i < data.length; i++) {
    const left = data.length - 1 - i;
    data[i] = ((data[i] as number) / (peak || 1)) * Math.min(1, left / fade);
  }
  return { data, hz: made };
}
