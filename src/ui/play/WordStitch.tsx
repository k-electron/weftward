/**
 * A clean word's reward: a verdigris stitch is sewn under it, then flies up into Tension, which it
 * has just raised. It only draws: nothing waits for it, and the next key may come at once.
 */
import { useEffect, useRef } from 'preact/hooks';
import { profile } from '../../app/store.ts';
import type { CrossingView } from '../../app/view.ts';

const SEWN_MS = 170;
const FLIGHT_MS = 330;

export function WordStitch({ stitch }: { stitch: CrossingView['stitch'] }) {
  const layer = useRef<HTMLDivElement>(null);
  const id = stitch?.id;

  useEffect(() => {
    if (!stitch) return;
    // Measured after the frame is drawn, so the key press that made it pays nothing for it.
    const frame = requestAnimationFrame(() => {
      const root = layer.current;
      const letters = document.querySelectorAll('.typing-line .ch');
      const first = letters[stitch.from]?.getBoundingClientRect();
      const last = letters[stitch.to]?.getBoundingClientRect();
      if (!root || !first || !last) return;
      const thread = document.createElement('i');
      const width = last.right - first.left;
      const top = Math.max(first.bottom, last.bottom) - first.height * 0.16;
      thread.style.cssText = `left:${first.left}px;top:${top}px;width:${width}px`;
      root.append(thread);

      const tension = document.querySelector<HTMLElement>('.score-part.tension b');
      const to = tension?.getBoundingClientRect();
      const still = profile.value?.settings.reduceMotion;
      const total = SEWN_MS + FLIGHT_MS;
      const sewn = SEWN_MS / total;
      const flight = to && !still;
      const dx = flight ? to.left + to.width / 2 - (first.left + width / 2) : 0;
      const dy = flight ? to.top + to.height / 2 - top : 0;
      const sewnIn = { transform: 'translate(0, 0) scaleX(1)', opacity: 1 };
      const animation = thread.animate(
        [
          { transform: 'translate(0, 0) scaleX(0.1)', opacity: 1 },
          { ...sewnIn, offset: sewn * 0.55 },
          { ...sewnIn, offset: sewn, easing: 'ease-out' },
          // Up and clear of the letters first, so it never covers the ones still to type.
          ...(flight
            ? [
                {
                  transform: `translate(${dx * 0.12}px, ${dy * 0.8}px) scale(0.45, 1.6)`,
                  opacity: 1,
                  offset: sewn + (1 - sewn) * 0.45,
                  easing: 'ease-in',
                },
                { transform: `translate(${dx}px, ${dy}px) scale(0.3, 2)`, opacity: 1 },
              ]
            : [{ transform: 'none', opacity: 0 }]),
        ],
        total,
      );
      animation.onfinish = () => {
        thread.remove();
        if (!flight) return;
        tension?.animate([{ scale: 1.6, textShadow: '0 0 22px #93cbb7' }, { scale: 1 }], {
          duration: 280,
          easing: 'ease-out',
        });
      };
    });
    return () => cancelAnimationFrame(frame);
  }, [id]);

  return <div class="word-stitches" ref={layer} aria-hidden="true" />;
}
