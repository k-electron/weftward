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
    read();
    box.addEventListener('scroll', read, { passive: true });
    const sizes = new ResizeObserver(read);
    for (const el of [box, ...box.children]) sizes.observe(el);
    return () => {
      box.removeEventListener('scroll', read);
      sizes.disconnect();
    };
  });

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
