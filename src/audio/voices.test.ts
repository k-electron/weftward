import { describe, expect, it, vi } from 'vitest';
import { createVoiceLimiter, type Voice } from './voices.ts';

const voice = (start: number, priority = 1, end = start + 10): Voice => ({
  start,
  end,
  priority,
  stop: vi.fn(),
});

describe('voice limiter', () => {
  it('never holds more than the cap, stopping the oldest', () => {
    const limiter = createVoiceLimiter(2);
    const first = voice(0);
    limiter.admit(first, 0);
    limiter.admit(voice(1), 1);
    expect(limiter.admit(voice(2), 2)).toBe(true);
    expect(limiter.size).toBe(2);
    expect(first.stop).toHaveBeenCalledWith(2);
  });

  it('gives up the least important voice before an older, important one', () => {
    const limiter = createVoiceLimiter(2);
    const typing = voice(0, 2);
    const flutter = voice(1, 0);
    limiter.admit(typing, 0);
    limiter.admit(flutter, 1);
    limiter.admit(voice(2, 2), 2);
    expect(flutter.stop).toHaveBeenCalled();
    expect(typing.stop).not.toHaveBeenCalled();
  });

  it('turns away a sound that matters less than all that are ringing', () => {
    const limiter = createVoiceLimiter(1);
    limiter.admit(voice(0, 3), 0);
    expect(limiter.admit(voice(1, 1), 1)).toBe(false);
  });

  it('forgets voices that have finished', () => {
    const limiter = createVoiceLimiter(1);
    const done = voice(0, 3, 1);
    limiter.admit(done, 0);
    expect(limiter.admit(voice(2), 2)).toBe(true);
    expect(done.stop).not.toHaveBeenCalled();
  });
});
