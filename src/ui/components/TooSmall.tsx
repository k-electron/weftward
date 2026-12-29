/** Covers a window too small to lay the game out in. Whatever is under it waits. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { session } from '../../app/crossing.ts';

const tooSmall = () => innerWidth < 640 || innerHeight < 360;

export function TooSmall() {
  const [small, setSmall] = useState(tooSmall);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const measure = () => setSmall(tooSmall());
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    if (!small) return;
    const from = document.activeElement as HTMLElement | null;
    session.peek()?.pause();
    box.current?.focus();
    // No key may reach what can't be seen. Zooming out still works: it holds Ctrl.
    const swallow = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      e.stopImmediatePropagation();
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
    };
    addEventListener('keydown', swallow, true);
    return () => {
      removeEventListener('keydown', swallow, true);
      if (from?.isConnected && from !== document.body) from.focus();
      else
        document
          .querySelector<HTMLElement>('.overlay [data-nav-first], .overlay[tabindex]')
          ?.focus();
    };
  }, [small]);

  if (!small) return null;
  return (
    <div ref={box} class="too-small" role="alertdialog" aria-labelledby="too-small" tabIndex={-1}>
      <h1 id="too-small" class="heading">
        Please make the window bigger
      </h1>
      <p>
        Or zoom out: hold <kbd>Ctrl</kbd> and press <kbd>-</kbd>. Nothing is lost.
      </p>
    </div>
  );
}
