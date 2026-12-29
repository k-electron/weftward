import { describe, expect, it, vi } from 'vitest';
import { makeSaver } from './saver.ts';

describe('makeSaver', () => {
  it('writes only the newest document when changes arrive during a write', async () => {
    const written: number[] = [];
    let release = () => {};
    const saver = makeSaver<number>(
      async (n) => {
        written.push(n);
        if (n === 1) await new Promise<void>((done) => (release = done));
      },
      () => {},
    );
    saver.save(1);
    await Promise.resolve();
    saver.save(2);
    saver.save(3);
    release();
    await saver.flush();
    expect(written).toEqual([1, 3]);
  });

  it('keeps saving after a failed write', async () => {
    const onError = vi.fn();
    const written: number[] = [];
    const saver = makeSaver<number>(async (n) => {
      if (n === 1) throw new Error('quota');
      written.push(n);
    }, onError);
    saver.save(1);
    await saver.flush();
    saver.save(2);
    await saver.flush();
    expect(onError).toHaveBeenCalledOnce();
    expect(written).toEqual([2]);
  });
});
