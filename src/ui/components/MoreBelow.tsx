import { useEffect, useRef, useState } from 'preact/hooks';

/**
 * Put straight after a scrolling box: F, J and Space can't scroll, so this does it for them.
 * It has its own space, so it never sits over the words, and it hides while everything fits.
 */
export function MoreBelow() {
  const button = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<'fits' | 'more' | 'end'>('fits');

  useEffect(() => {
    const box = button.current?.previousElementSibling;
    if (!box) return;
    const read = () => {
      if (box.scrollHeight <= box.clientHeight + 4) setState('fits');
      else setState(box.scrollTop + box.clientHeight >= box.scrollHeight - 4 ? 'end' : 'more');
    };
    box.addEventListener('scroll', read, { passive: true });
    const sizes = new ResizeObserver(read);
    const watch = () => {
      for (const el of [box, ...box.children]) sizes.observe(el);
      read();
    };
    // Another tab swaps what is in the box without drawing this button again.
    const swaps = new MutationObserver(watch);
    swaps.observe(box, { childList: true, subtree: true });
    watch();
    return () => {
      box.removeEventListener('scroll', read);
      sizes.disconnect();
      swaps.disconnect();
    };
  }, []);

  const press = () => {
    const box = button.current?.previousElementSibling;
    if (!box) return;
    if (state === 'end') box.scrollTop = 0;
    else box.scrollTop += box.clientHeight * 0.7;
  };

  return (
    <button
      type="button"
      ref={button}
      class="btn btn-small more-below"
      data-nav
      hidden={state === 'fits'}
      onClick={press}
    >
      {state === 'end' ? 'Back to the top ↑' : 'More below ↓'}
    </button>
  );
}
