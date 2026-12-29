import type { ComponentChildren } from 'preact';
import { audio, back } from '../../app/store.ts';
import { KeyHint } from './KeyHint.tsx';
import { MoreBelow } from './MoreBelow.tsx';

interface Props {
  title: string;
  /** Beside the title: tabs, search, a purse. */
  tools?: ComponentChildren;
  children: ComponentChildren;
  class?: string;
}

/** A reading screen: a title bar, one scrolling body and the key hint. */
export function ReadingPage({ title, tools, children, class: extra }: Props) {
  return (
    <main class={`reading ${extra ?? ''}`}>
      <header class="reading-head">
        <button
          type="button"
          class="btn btn-back"
          data-nav
          data-nav-back
          onClick={() => {
            audio.value?.ui('back');
            back();
          }}
        >
          <span aria-hidden="true">‹</span> Back
        </button>
        <h1 class="reading-title">{title}</h1>
        {tools}
      </header>
      <div class="reading-body scroll">
        {children}
        <MoreBelow />
      </div>
      <KeyHint />
    </main>
  );
}
