import type { ComponentChildren } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import { focusFirst, guardNav } from '../nav.ts';

/** A question over the screen. Only it can be reached; focus goes back where it came from. */
export function Dialog({
  title,
  children,
  class: extra,
}: {
  title: string;
  children: ComponentChildren;
  class?: string;
}) {
  useLayoutEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    guardNav(250);
    focusFirst();
    return () => from?.focus();
  }, []);
  return (
    <div class="veil" data-nav-scope>
      <div
        class={`panel dialog ${extra ?? ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2 class="heading">{title}</h2>
        {children}
      </div>
    </div>
  );
}
