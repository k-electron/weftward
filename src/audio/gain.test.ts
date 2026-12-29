import { describe, expect, it } from 'vitest';
import { LIMIT_KNEE, limiterCurve, sliderGain } from './gain.ts';

describe('slider gain', () => {
  it('is silent at zero, full at one and squared between', () => {
    expect(sliderGain(0)).toBe(0);
    expect(sliderGain(1)).toBe(1);
    expect(sliderGain(0.5)).toBe(0.25);
  });

  it('never goes outside 0..1, whatever a saved profile holds', () => {
    expect(sliderGain(3)).toBe(1);
    expect(sliderGain(-1)).toBe(0);
    expect(sliderGain(Number.NaN)).toBe(0);
  });
});

describe('limiter curve', () => {
  const curve = limiterCurve();
  const at = (x: number) => curve[Math.round(((x + 1) / 2) * (curve.length - 1))] as number;

  it('leaves quiet sound alone and keeps silence silent', () => {
    expect(at(0)).toBe(0);
    expect(at(LIMIT_KNEE / 2)).toBeCloseTo(LIMIT_KNEE / 2, 3);
  });

  it('keeps every peak below -1 dBFS, the same both ways up', () => {
    const top = Math.max(...curve);
    expect(20 * Math.log10(top)).toBeLessThan(-1.5);
    expect(Math.min(...curve)).toBeCloseTo(-top, 6);
  });
});
