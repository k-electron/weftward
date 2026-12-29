import { useEffect, useState } from 'preact/hooks';

/** Rolls a number up to `target` once. Jumps straight there when motion is turned down. */
export function useCountUp(target: number, still: boolean, ms = 800): number {
  const [shown, setShown] = useState(still ? target : 0);
  useEffect(() => {
    if (still) {
      setShown(target);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      // A frame's time can be from just before `start`, which would count below zero.
      const part = Math.min(1, Math.max(0, (now - start) / ms));
      setShown(Math.round(target * (1 - (1 - part) ** 3)));
      if (part < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, still, ms]);
  return shown;
}
